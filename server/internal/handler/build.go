package handler

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	circuitapp "github.com/chimii-ai/chimii/server/internal/apps/circuit"
	buildstudio "github.com/chimii-ai/chimii/server/internal/build"
	"github.com/chimii-ai/chimii/server/internal/platform/access"
	"github.com/chimii-ai/chimii/server/internal/platform/ai"
	"github.com/chimii-ai/chimii/server/internal/platform/registry"
	workspaceguard "github.com/chimii-ai/chimii/server/internal/platform/workspace"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const (
	maxBuildPromptRunes     = 280
	maxActiveBuildsPerActor = 2
)

type createBuildSessionRequest struct {
	Prompt              string                  `json:"prompt"`
	ClientRequestID     string                  `json:"client_request_id"`
	Design              *buildstudio.DesignSpec `json:"design,omitempty"`
	SourceKind          string                  `json:"source_kind,omitempty"`
	SourceCreationID    string                  `json:"source_creation_id,omitempty"`
	ExpectedContentHash string                  `json:"expected_content_hash,omitempty"`
	Kind                string                  `json:"kind,omitempty"`
	Circuit             *circuitapp.Plan        `json:"circuit,omitempty"`
	ExpectedSessionID   string                  `json:"expected_session_id,omitempty"`
	ExpectedRevision    int32                   `json:"expected_revision,omitempty"`
	QuestionID          string                  `json:"question_id,omitempty"`
}

type submitBuildAnswersRequest struct {
	Answers  map[string]string `json:"answers"`
	Revision int32             `json:"revision,omitempty"`
}

type buildSessionResponse struct {
	Expired           bool                            `json:"expired"`
	ID                string                          `json:"id"`
	ConversationID    string                          `json:"conversation_id"`
	Kind              string                          `json:"kind"`
	CircuitCreationID string                          `json:"circuit_creation_id,omitempty"`
	Circuit           *circuitapp.Plan                `json:"circuit,omitempty"`
	Revision          int32                           `json:"revision"`
	Phase             string                          `json:"phase"`
	Summary           string                          `json:"summary,omitempty"`
	Message           string                          `json:"message,omitempty"`
	Prompt            string                          `json:"prompt"`
	Status            string                          `json:"status"`
	Question          *buildstudio.ClarifyingQuestion `json:"question,omitempty"`
	Answers           map[string]string               `json:"answers"`
	CreationID        string                          `json:"creation_id,omitempty"`
	Error             string                          `json:"error,omitempty"`
	CreatedAt         string                          `json:"created_at"`
	UpdatedAt         string                          `json:"updated_at"`
}

type buildCreationResponse struct {
	ID         string                       `json:"id"`
	SessionID  string                       `json:"session_id"`
	Title      string                       `json:"title"`
	Prompt     string                       `json:"prompt"`
	Archetype  string                       `json:"archetype"`
	Recipe     buildstudio.AssemblyRecipe   `json:"recipe"`
	BuildPlan  buildstudio.BuildPlan        `json:"build_plan"`
	Validation buildstudio.ValidationReport `json:"validation"`
	CreatedAt  string                       `json:"created_at"`
}

func (h *Handler) CreateBuildSession(w http.ResponseWriter, r *http.Request) {
	var req createBuildSessionRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 48<<10)).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if req.Kind == "" {
		req.Kind = "brick"
	}
	if req.Kind != "auto" && req.Kind != "brick" && req.Kind != "circuit" {
		writeError(w, 400, "invalid creation kind")
		return
	}
	if req.Design != nil && req.Kind != "brick" {
		writeError(w, 400, "design requires brick mode")
		return
	}

	if req.Circuit != nil {
		p := req.Circuit
		req.Circuit = &circuitapp.Plan{KitID: p.KitID, CatalogVersion: p.CatalogVersion, InventoryRevision: p.InventoryRevision, ProjectID: p.ProjectID, Locale: p.Locale}
	}
	req.Prompt = strings.TrimSpace(req.Prompt)
	if req.Prompt == "" {
		writeError(w, http.StatusBadRequest, "prompt is required")
		return
	}
	if len([]rune(req.Prompt)) > maxBuildPromptRunes {
		writeError(w, http.StatusBadRequest, "prompt is too long")
		return
	}
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	workspaceID, userID, childProfileID := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	clientRequestID, err := util.ParseUUID(req.ClientRequestID)
	if err != nil {
		writeError(w, http.StatusBadRequest, "client_request_id must be a UUID")
		return
	}
	if req.SourceCreationID != "" {
		if req.SourceKind == "" && req.Kind != "auto" {
			req.SourceKind = req.Kind
		}
		if req.SourceKind != "brick" && req.SourceKind != "circuit" {
			writeError(w, 400, "source kind must be explicit")
			return
		}
		if req.Kind != "auto" && req.Kind != req.SourceKind {
			writeError(w, 400, "source kind does not match creation kind")
			return
		}
	}
	hash := buildRequestHash(req)

	tx, err := h.TxStarter.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start build")
		return
	}
	defer tx.Rollback(r.Context())
	qtx := h.Queries.WithTx(tx)
	if err := workspaceguard.LockWrite(r.Context(), qtx, workspaceID, userID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "workspace membership not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to start build")
		return
	}
	actorKey := "build:" + uuidToString(workspaceID) + ":" + uuidToString(userID) + ":parent"
	if childProfileID.Valid {
		actorKey = "build:" + uuidToString(workspaceID) + ":" + uuidToString(userID) + ":child:" + uuidToString(childProfileID)
	}
	if err := qtx.LockAIActorCapacity(r.Context(), actorKey); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to check build capacity")
		return
	}
	conversationID, latest, proceed := h.continueBuildRequest(w, r, qtx, req, workspaceID, userID, childProfileID, hash)
	if !proceed {
		return
	}
	if latest != nil && latest.Status == "clarifying" && latest.ExpiresAt.Time.After(time.Now()) {
		h.answerBuildConversation(w, r, qtx, tx, req, *latest, hash)
		return
	}
	if req.QuestionID != "" {
		writeError(w, 409, "question is no longer current")
		return
	}
	requestScope := db.GetAISessionByClientRequestParams{
		WorkspaceID: workspaceID, CreatorUserID: userID, ClientRequestID: clientRequestID, ChildProfileID: childProfileID,
	}
	if existing, lookupErr := qtx.GetAISessionByClientRequest(r.Context(), requestScope); lookupErr == nil {
		sameConversation := existing.ConversationID == existing.ID
		if conversationID.Valid {
			sameConversation = existing.ConversationID == conversationID
		}
		if existing.RequestHash != hash || !sameConversation {
			writeError(w, 409, "request ID already used for different content")
			return
		}
		writeJSON(w, http.StatusAccepted, toBuildSessionResponse(existing))
		return
	} else if !errors.Is(lookupErr, pgx.ErrNoRows) {
		writeError(w, http.StatusInternalServerError, "failed to check build request")
		return
	}
	activeCount, err := qtx.CountActiveAISessions(r.Context(), db.CountActiveAISessionsParams{
		WorkspaceID: workspaceID, CreatorUserID: userID, ChildProfileID: childProfileID,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to check build capacity")
		return
	}
	if activeCount >= maxActiveBuildsPerActor {
		writeJSON(w, http.StatusTooManyRequests, map[string]any{
			"error": "finish an active build before starting another", "code": "BUILD_ACTIVE_LIMIT",
		})
		return
	}
	if req.Design == nil && (h.LLM == nil || !h.LLM.Enabled()) && !(req.Kind == "circuit" && req.Circuit != nil && req.Circuit.ProjectID != "") {
		writeJSON(w, 503, map[string]any{"error": "AI is unavailable; choose a reference circuit project", "code": "build_unavailable"})
		return
	}
	var circuitRecipe []byte
	if req.Kind == "circuit" || req.Kind == "auto" {
		plan := req.Circuit
		if plan == nil {
			plan = &circuitapp.Plan{}
		}
		plan.SourceCreationID, plan.ExpectedContentHash, plan.SourceKind = req.SourceCreationID, req.ExpectedContentHash, req.SourceKind
		if req.SourceCreationID != "" && req.SourceKind == "circuit" {
			if !h.validateCircuitBuildSource(w, r, qtx, workspaceID, userID, childProfileID, plan) {
				return
			}
		}
		circuitRecipe = ai.JSON(plan)
	}
	var recipe *buildstudio.AssemblyRecipe
	if req.SourceKind == "brick" && req.SourceCreationID != "" {
		sourceID, valid := parseUUIDOrBadRequest(w, req.SourceCreationID, "source_creation_id")
		if !valid {
			return
		}
		source, loadErr := qtx.GetBuildCreationInWorkspace(r.Context(), db.GetBuildCreationInWorkspaceParams{ID: sourceID, WorkspaceID: workspaceID, CreatorUserID: userID, ChildProfileID: childProfileID})
		if errors.Is(loadErr, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "source creation not found")
			return
		}
		if loadErr != nil {
			writeError(w, http.StatusInternalServerError, "failed to load source creation")
			return
		}
		previous, decodeErr := toBuildCreationResponse(source)
		if decodeErr != nil {
			writeError(w, http.StatusInternalServerError, "invalid source creation")
			return
		}
		if req.ExpectedContentHash == "" || req.ExpectedContentHash != previous.BuildPlan.ContentHash {
			writeError(w, http.StatusConflict, "source design does not match expected content")
			return
		}
		recipe = &previous.Recipe
		if recipe.Metadata == nil {
			recipe.Metadata = map[string]string{}
		}
		recipe.Metadata["parent_creation_id"], recipe.Metadata["parent_hash"] = uuidToString(source.ID), previous.BuildPlan.ContentHash
	}
	if req.Design != nil {
		if _, designErr := buildstudio.RasterizeDesign(*req.Design); designErr != nil {
			writeError(w, http.StatusBadRequest, "invalid shape design")
			return
		}
		if recipe == nil {
			recipe = &buildstudio.AssemblyRecipe{Title: string([]rune(req.Prompt)[:min(24, len([]rune(req.Prompt)))]), Subject: "custom", Archetype: "custom", Metadata: map[string]string{}, Palette: []int{}, Features: []string{}, Requirements: []string{}}
		}
		recipe.Version, recipe.Design, recipe.Modules = 3, req.Design, []buildstudio.ModuleInstance{}
		recipe.Constraints.RequiredModules = []string{}
		recipe.Constraints.ExactColors = true
		recipe.Prompt = req.Prompt
		recipe.Summary = string([]rune(req.Prompt)[:min(240, len([]rune(req.Prompt)))])
		recipe.Metadata["module_library_version"] = buildstudio.ModuleLibraryVersion
		recipe.Metadata["shape_generator_version"] = buildstudio.ShapeGeneratorVersion
	}
	recipeJSON := circuitRecipe
	if recipe != nil && req.Kind != "auto" {
		recipeJSON = ai.JSON(recipe)
	}

	app, _ := registry.ByWorkflow(req.Kind)
	session, err := h.AI.Submit(r.Context(), qtx, db.CreateAISessionParams{
		WorkspaceID: workspaceID, CreatorUserID: userID, ChildProfileID: childProfileID,
		ClientRequestID: clientRequestID, Prompt: req.Prompt, ConversationID: conversationID, Workflow: req.Kind, AppID: app.ID, RequestHash: hash,
		Recipe: recipeJSON, DirectCompile: req.Design != nil,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start build")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start build")
		return
	}
	h.AI.Notify()
	writeJSON(w, http.StatusAccepted, toBuildSessionResponse(session))
}

func (h *Handler) SubmitBuildAnswers(w http.ResponseWriter, r *http.Request) {
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	wsUUID, userID, childProfileID := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	sessionID, err := util.ParseUUID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid build session")
		return
	}
	var req submitBuildAnswersRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10)).Decode(&req); err != nil || len(req.Answers) == 0 {
		writeError(w, http.StatusBadRequest, "an answer is required")
		return
	}
	for key, value := range req.Answers {
		value = strings.TrimSpace(value)
		if key == "" || value == "" || len([]rune(value)) > 120 {
			writeError(w, http.StatusBadRequest, "invalid answer")
			return
		}
		req.Answers[key] = value
	}
	tx, err := h.TxStarter.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save answer")
		return
	}
	defer tx.Rollback(r.Context())
	qtx := h.Queries.WithTx(tx)
	if err := workspaceguard.LockWrite(r.Context(), qtx, wsUUID, userID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "workspace membership not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to save answer")
		return
	}

	current, err := qtx.LockAISessionForAnswer(r.Context(), db.LockAISessionForAnswerParams{ID: sessionID, WorkspaceID: wsUUID, CreatorUserID: userID, ChildProfileID: childProfileID})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "build session not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load build session")
		return
	}
	normalized, duplicate, err := validateBuildAnswer(current, req)
	if err != nil {
		writeError(w, http.StatusConflict, "answer does not match the current question")
		return
	}
	if duplicate {
		writeJSON(w, http.StatusOK, toBuildSessionResponse(current))
		return
	}
	answers, _ := json.Marshal(normalized)
	session, err := qtx.SubmitAISessionAnswers(r.Context(), db.SubmitAISessionAnswersParams{
		Answers: answers, Revision: current.Revision, ID: sessionID, WorkspaceID: wsUUID, CreatorUserID: userID, ChildProfileID: childProfileID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusConflict, "build session is not waiting for an answer")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save answer")
		return
	}
	if _, err := qtx.EnqueueAIJob(r.Context(), db.EnqueueAIJobParams{WorkspaceID: wsUUID, SessionID: session.ID}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to queue build")
		return
	}
	if err := ai.AppendUserMessage(r.Context(), qtx, session, req.Answers[toBuildSessionResponse(current).Question.ID], fmt.Sprintf("answer:%s:%d", uuidToString(session.ID), current.Revision), buildRequestHash(req)); err != nil {
		writeError(w, 500, "could not save message")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save answer")
		return
	}
	h.AI.Notify()
	writeJSON(w, http.StatusOK, toBuildSessionResponse(session))
}

func (h *Handler) GetBuildSession(w http.ResponseWriter, r *http.Request) {
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	wsUUID, userID, childProfileID := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	id, err := util.ParseUUID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid build session")
		return
	}
	session, err := h.Queries.GetAISessionInWorkspace(r.Context(), db.GetAISessionInWorkspaceParams{
		ID: id, WorkspaceID: wsUUID, CreatorUserID: userID, ChildProfileID: childProfileID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "build session not found")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load build session")
		return
	}
	writeJSON(w, http.StatusOK, toBuildSessionResponse(session))
}

func (h *Handler) ListBuildCreations(w http.ResponseWriter, r *http.Request) {
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	wsUUID, userID, childProfileID := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	if r.URL.Query().Get("view") == "summary" {
		h.ListBuildCreationSummaries(w, r)
		return
	}
	pageSize := int32(60)
	if value, parseErr := strconv.Atoi(r.URL.Query().Get("limit")); parseErr == nil && value > 0 && value <= 100 {
		pageSize = int32(value)
	}
	rows, err := h.Queries.ListBuildCreations(r.Context(), db.ListBuildCreationsParams{
		WorkspaceID: wsUUID, CreatorUserID: userID, ChildProfileID: childProfileID, PageSize: pageSize, PageOffset: 0,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load creations")
		return
	}
	items := make([]buildCreationResponse, 0, len(rows))
	for _, row := range rows {
		item, err := toBuildCreationResponse(row)
		if err == nil {
			items = append(items, item)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"creations": items})
}

func (h *Handler) GetBuildCreation(w http.ResponseWriter, r *http.Request) {
	row, ok := h.loadBuildCreation(w, r)
	if !ok {
		return
	}
	response, err := toBuildCreationResponse(row)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "creation data is invalid")
		return
	}
	writeJSON(w, http.StatusOK, response)
}

func (h *Handler) ExportBuildCreationMPD(w http.ResponseWriter, r *http.Request) {
	row, ok := h.loadBuildCreation(w, r)
	if !ok {
		return
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="chimii-creation.mpd"`)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(row.LdrawMpd))
}

func (h *Handler) loadBuildCreation(w http.ResponseWriter, r *http.Request) (db.BuildCreation, bool) {
	actor, ok := access.Current(w, r)
	wsUUID, userID, childProfileID := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	if !ok {
		return db.BuildCreation{}, false
	}
	id, err := util.ParseUUID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid creation")
		return db.BuildCreation{}, false
	}
	row, err := h.Queries.GetBuildCreationInWorkspace(r.Context(), db.GetBuildCreationInWorkspaceParams{
		ID: id, WorkspaceID: wsUUID, CreatorUserID: userID, ChildProfileID: childProfileID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "creation not found")
		return db.BuildCreation{}, false
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load creation")
		return db.BuildCreation{}, false
	}
	return row, true
}

func toBuildSessionResponse(row db.AISession) buildSessionResponse {
	response := buildSessionResponse{Expired: row.ExpiresAt.Valid && !row.ExpiresAt.Time.After(time.Now()), ConversationID: uuidToString(row.ConversationID), Kind: row.Workflow, Revision: row.Revision, Phase: row.Phase, ID: uuidToString(row.ID), Prompt: row.Prompt, Status: row.Status, Answers: map[string]string{}}
	if row.Workflow == "circuit" {
		response.CircuitCreationID = uuidToString(row.ResultID)
	} else if row.Workflow == "brick" {
		response.CreationID = uuidToString(row.ResultID)
	}
	if row.CreatedAt.Valid {
		response.CreatedAt = row.CreatedAt.Time.UTC().Format("2006-01-02T15:04:05Z07:00")
	}
	if row.UpdatedAt.Valid {
		response.UpdatedAt = row.UpdatedAt.Time.UTC().Format("2006-01-02T15:04:05Z07:00")
	}
	if row.Error.Valid {
		// The database retains an operator-facing cause for diagnosis. Child
		// responses expose only a stable product code and never raw LLM/upstream
		// text, URLs, credentials, or stack details.
		switch row.Error.String {
		case buildPlannerTimeoutCode, "CIRCUIT_INVENTORY_CHANGED", "CIRCUIT_VALIDATION_FAILED", "CIRCUIT_CATALOG_CHANGED", buildstudio.BuildErrorSearchLimit, buildstudio.BuildErrorInsufficientInventory, buildstudio.BuildErrorCountUnsupported, buildstudio.BuildErrorStructureInvalid, buildstudio.BuildErrorUnsupported, buildstudio.BuildErrorRequirements, "BUILD_CANCELLED":
			response.Error = row.Error.String
		default:
			response.Error = "BUILD_GENERATION_FAILED"
		}
	}

	if (row.Workflow == "auto" || row.Workflow == "circuit") && len(row.Recipe) > 0 {
		var plan circuitapp.Plan
		if json.Unmarshal(row.Recipe, &plan) == nil {
			response.Circuit = &plan
		}
	}
	if len(row.Recipe) > 0 {
		var recipe struct {
			Summary string `json:"summary"`
		}
		if json.Unmarshal(row.Recipe, &recipe) == nil {
			response.Summary = recipe.Summary
			if response.Error == buildstudio.BuildErrorUnsupported {
				response.Message = recipe.Summary
			}
		}
	}
	if len(row.Question) > 0 {
		var q buildstudio.ClarifyingQuestion
		if json.Unmarshal(row.Question, &q) == nil {
			response.Question = &q
		}
	}
	if len(row.Answers) > 0 {
		_ = json.Unmarshal(row.Answers, &response.Answers)
	}
	return response
}

func toBuildCreationResponse(row db.BuildCreation) (buildCreationResponse, error) {
	response := buildCreationResponse{ID: uuidToString(row.ID), SessionID: uuidToString(row.SessionID), Title: row.Title, Prompt: row.Prompt, Archetype: row.Archetype}
	if row.CreatedAt.Valid {
		response.CreatedAt = row.CreatedAt.Time.UTC().Format("2006-01-02T15:04:05Z07:00")
	}
	if err := json.Unmarshal(row.Recipe, &response.Recipe); err != nil {
		return response, err
	}
	if err := json.Unmarshal(row.BuildPlan, &response.BuildPlan); err != nil {
		return response, err
	}
	if err := json.Unmarshal(row.Validation, &response.Validation); err != nil {
		return response, err
	}
	// Creations written before the response contract was normalized contain
	// JSON null for successful validation issues and unlimited inventory items.
	// Canonicalize them at the API boundary so historical rows are immediately
	// readable without a destructive data migration.
	if response.Validation.Issues == nil {
		response.Validation.Issues = []buildstudio.ValidationIssue{}
	}
	if response.Validation.UsedParts == nil {
		response.Validation.UsedParts = map[string]int{}
	}
	if response.BuildPlan.Validation.Issues == nil {
		response.BuildPlan.Validation.Issues = []buildstudio.ValidationIssue{}
	}
	if response.BuildPlan.Validation.UsedParts == nil {
		response.BuildPlan.Validation.UsedParts = map[string]int{}
	}
	if response.BuildPlan.Inventory != nil && response.BuildPlan.Inventory.Items == nil {
		response.BuildPlan.Inventory.Items = []buildstudio.InventoryItem{}
	}
	return response, nil
}

func (h *Handler) CancelBuildSession(w http.ResponseWriter, r *http.Request) {
	actor, ok := access.Current(w, r)
	if !ok {
		return
	}
	ws, user, child := actor.WorkspaceID, actor.UserID, actor.ChildProfileID
	id, err := util.ParseUUID(chi.URLParam(r, "id"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid build session")
		return
	}
	var req struct {
		Revision int32 `json:"revision"`
	}
	if err = json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&req); err != nil || req.Revision < 1 {
		writeError(w, http.StatusBadRequest, "revision is required")
		return
	}
	tx, err := h.TxStarter.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to cancel build")
		return
	}
	defer tx.Rollback(r.Context())
	q := h.Queries.WithTx(tx)
	if err = workspaceguard.LockWrite(r.Context(), q, ws, user); err != nil {
		writeError(w, 404, "workspace membership not found")
		return
	}
	session, err := q.LockAISessionForAnswer(r.Context(), db.LockAISessionForAnswerParams{ID: id, WorkspaceID: ws, CreatorUserID: user, ChildProfileID: child})
	if err != nil {
		writeError(w, http.StatusNotFound, "build session not found")
		return
	}
	if session.Revision != req.Revision {
		writeError(w, http.StatusConflict, "build session changed")
		return
	}
	if session.Status == "completed" || session.Status == "failed" {
		writeJSON(w, http.StatusOK, toBuildSessionResponse(session))
		return
	}
	if err = q.CancelAIJob(r.Context(), id); err == nil {
		err = q.FailAISession(r.Context(), db.FailAISessionParams{ID: id, Error: pgtype.Text{String: "BUILD_CANCELLED", Valid: true}})
	}
	if err == nil {
		err = appendBuildOutcome(r.Context(), q, id)
	}
	if err == nil {
		err = tx.Commit(r.Context())
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to cancel build")
		return
	}
	session.Status = "failed"
	session.Error = pgtype.Text{String: "BUILD_CANCELLED", Valid: true}
	writeJSON(w, http.StatusOK, toBuildSessionResponse(session))
}
