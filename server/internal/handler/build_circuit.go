package handler

import (
	"context"
	"encoding/json"
	"net/http"

	circuitapp "github.com/chimii-ai/chimii/server/internal/apps/circuit"
	"github.com/chimii-ai/chimii/server/internal/circuit"
	"github.com/chimii-ai/chimii/server/internal/platform/access"
	"github.com/chimii-ai/chimii/server/internal/platform/ai"
	"github.com/chimii-ai/chimii/server/internal/platform/registry"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (h *Handler) validateCircuitBuildSource(w http.ResponseWriter, r *http.Request, q *db.Queries, ws, user, child pgtype.UUID, p *circuitapp.Plan) bool {
	id, ok := parseUUIDOrBadRequest(w, p.SourceCreationID, "source_creation_id")
	if !ok {
		return false
	}
	row, err := q.GetCircuitCreation(r.Context(), db.GetCircuitCreationParams{ID: id, WorkspaceID: ws, CreatorUserID: user, ActorKey: access.ActorKey(child)})
	if err != nil {
		writeError(w, 404, "source creation not found")
		return false
	}
	var doc circuit.Document
	if json.Unmarshal(row.Document, &doc) != nil {
		writeError(w, 500, "invalid source creation")
		return false
	}
	if p.ExpectedContentHash == "" || p.ExpectedContentHash != doc.ContentHash {
		writeError(w, 409, "source content changed")
		return false
	}
	if p.KitID == "" {
		p.KitID = doc.KitID
		p.CatalogVersion = doc.CatalogVersion
	}
	if p.KitID == doc.KitID {
		p.PreviousProjectID = doc.Project.ID
		p.PreviousComposition = doc.Composition
	}
	return true
}

func (h *Handler) answerBuildConversation(w http.ResponseWriter, r *http.Request, q *db.Queries, tx pgx.Tx, req createBuildSessionRequest, s db.AISession, hash string) {
	// Lock the active run after the root, matching worker session fencing.
	current, err := q.LockAISessionForAnswer(r.Context(), db.LockAISessionForAnswerParams{ID: s.ID, WorkspaceID: s.WorkspaceID, CreatorUserID: s.CreatorUserID, ChildProfileID: s.ChildProfileID})
	if err != nil {
		writeError(w, 409, "conversation changed")
		return
	}
	answers, duplicate, err := validateBuildAnswer(current, submitBuildAnswersRequest{Revision: req.ExpectedRevision, Answers: map[string]string{req.QuestionID: req.Prompt}})
	if err != nil || duplicate {
		writeError(w, 409, "answer does not match the current question")
		return
	}
	if s.Workflow != "auto" && req.Kind != s.Workflow {
		writeError(w, 409, "cancel the current question before changing creation type")
		return
	}
	if s.Workflow == "circuit" || s.Workflow == "auto" {
		var plan circuitapp.Plan
		if json.Unmarshal(current.Recipe, &plan) != nil {
			writeError(w, 500, "invalid circuit plan")
			return
		}
		if plan.AwaitingMaterials && req.Prompt != "materials_ready" && (req.Circuit == nil || req.Circuit.ProjectID == "") {
			plan.ProjectID = ""
			plan.Composition = nil
			plan.Title = ""
		}
		plan.AwaitingMaterials = false
		if req.Circuit != nil {
			if req.Circuit.KitID != plan.KitID {
				plan.PreviousProjectID = ""
				plan.PreviousComposition = nil
				plan.Composition = nil
			}
			plan.KitID, plan.CatalogVersion, plan.InventoryRevision, plan.Locale = req.Circuit.KitID, req.Circuit.CatalogVersion, req.Circuit.InventoryRevision, req.Circuit.Locale
			if req.Circuit.ProjectID != "" {
				if plan.ProjectID != req.Circuit.ProjectID {
					plan.Title = ""
				}
				plan.ProjectID = req.Circuit.ProjectID
				plan.Composition = nil
			}
		}
		if s.Workflow == "auto" && req.Kind != "auto" {
			s.Workflow = req.Kind
		}
		var recipe []byte
		if s.Workflow != "brick" {
			recipe = ai.JSON(plan)
		} else {
			sourceSession := s
			sourceSession.Recipe = ai.JSON(plan)
			recipe, err = routedBuildRecipe(r.Context(), q, sourceSession, "brick")
			if err != nil {
				writeError(w, 409, "could not restore source design")
				return
			}
		}
		app, _ := registry.ByWorkflow(s.Workflow)
		if _, err = q.SetAISessionWorkflow(r.Context(), db.SetAISessionWorkflowParams{ID: s.ID, Workflow: s.Workflow, AppID: app.ID, Recipe: recipe}); err != nil {
			writeError(w, 500, "could not save context")
			return
		}
	}
	updated, err := q.SubmitAISessionAnswers(r.Context(), db.SubmitAISessionAnswersParams{ID: s.ID, WorkspaceID: s.WorkspaceID, CreatorUserID: s.CreatorUserID, ChildProfileID: s.ChildProfileID, Revision: current.Revision, Answers: ai.JSON(answers)})
	if err == nil {
		err = ai.AppendUserMessage(r.Context(), q, updated, req.Prompt, "request:"+req.ClientRequestID, hash)
	}
	if err == nil {
		_, err = q.EnqueueAIJob(r.Context(), db.EnqueueAIJobParams{WorkspaceID: s.WorkspaceID, SessionID: s.ID})
	}
	if err == nil {
		err = tx.Commit(r.Context())
	}
	if err != nil {
		writeError(w, 500, "could not save answer")
		return
	}
	h.AI.Notify()
	writeJSON(w, 202, toBuildSessionResponse(updated))
}

func (h *Handler) processCircuit(ctx, work context.Context, t ai.Turn) error {
	flow := circuitapp.Flow{AI: h.AI, Queries: h.Queries, LLM: h.LLM, IntentTimeout: buildIntentTimeout, MaxQuestions: maxBuildClarifications}
	return flow.Run(ctx, work, t)
}
