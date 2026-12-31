package circuit

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"strings"
	"time"

	"github.com/chimii-ai/chimii/server/internal/circuit"
	"github.com/chimii-ai/chimii/server/internal/platform/access"
	"github.com/chimii-ai/chimii/server/internal/platform/ai"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/chimii-ai/chimii/server/pkg/llm"
	"github.com/jackc/pgx/v5"
)

type Plan struct {
	Composition         *circuit.CompositionSpec `json:"composition,omitempty"`
	PreviousComposition *circuit.CompositionSpec `json:"previous_composition,omitempty"`
	SourceKind          string                   `json:"source_kind,omitempty"`
	AwaitingMaterials   bool                     `json:"awaiting_materials,omitempty"`
	KitID               string                   `json:"kit_id"`
	CatalogVersion      string                   `json:"catalog_version"`
	InventoryRevision   int32                    `json:"inventory_revision"`
	ProjectID           string                   `json:"project_id,omitempty"`
	Locale              string                   `json:"locale,omitempty"`
	SourceCreationID    string                   `json:"source_creation_id,omitempty"`
	ExpectedContentHash string                   `json:"expected_content_hash,omitempty"`
	PreviousProjectID   string                   `json:"previous_project_id,omitempty"`
	Title               string                   `json:"title,omitempty"`
	Summary             string                   `json:"summary,omitempty"`
}

type Request struct {
	ClientRequestID   string         `json:"client_request_id"`
	KitID             string         `json:"kit_id"`
	CatalogVersion    string         `json:"catalog_version"`
	ProjectID         string         `json:"project_id"`
	Prompt            string         `json:"prompt"`
	Locale            string         `json:"locale"`
	Inventory         map[string]int `json:"inventory"`
	InventoryRevision *int32         `json:"inventory_revision,omitempty"`
}

func InventoryMatches(v db.CircuitInventory, req Request) bool {
	var quantities map[string]int
	return req.InventoryRevision != nil && *req.InventoryRevision > 0 && v.Revision == *req.InventoryRevision && v.CatalogVersion == req.CatalogVersion && json.Unmarshal(v.Quantities, &quantities) == nil && maps.Equal(quantities, req.Inventory)
}

func Compile(c circuit.Catalog, req Request, title, planner string) (circuit.Document, error) {
	doc, err := circuit.Compile(c, req.ProjectID, req.Prompt, title, planner, req.Inventory)
	if err != nil {
		return doc, err
	}
	if req.InventoryRevision != nil {
		doc.InventoryRevision = req.InventoryRevision
		return circuit.SealDocument(doc)
	}
	return doc, nil
}

var ErrInventoryChanged = errors.New("CIRCUIT_INVENTORY_CHANGED")

func Save(ctx context.Context, q *db.Queries, req Request, params db.CreateCircuitCreationParams) (db.CircuitCreation, error) {
	if req.InventoryRevision != nil {
		v, err := q.LockCircuitInventory(ctx, db.LockCircuitInventoryParams{WorkspaceID: params.WorkspaceID, ParentUserID: params.CreatorUserID, KitID: req.KitID})
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return db.CircuitCreation{}, err
		}
		if err != nil || !InventoryMatches(v, req) {
			return db.CircuitCreation{}, ErrInventoryChanged
		}
	}
	return q.CreateCircuitCreation(ctx, params)
}
func Question(engine *ai.Engine, ctx context.Context, job db.AIJob, s db.AISession, p Plan, text string) error {
	question := ai.Question{ID: fmt.Sprintf("q%d", s.Revision), Prompt: text, Choices: []ai.Choice{}, Options: []string{}, AllowFreeText: true}
	if p.AwaitingMaterials {
		question.Choices = []ai.Choice{{ID: "materials_ready", Label: Localized(p.Locale, "The parts box is ready", "元件盒准备好了")}}
		question.Options = []string{question.Choices[0].Label}
	}
	return engine.Finish(ctx, job, func(q *db.Queries) error {
		_, err := q.PauseAISession(ctx, db.PauseAISessionParams{ID: s.ID, Revision: s.Revision, Question: ai.JSON(question), Recipe: ai.JSON(p)})
		return err
	})
}

type Flow struct {
	AI            *ai.Engine
	Queries       *db.Queries
	LLM           *llm.Client
	IntentTimeout time.Duration
	MaxQuestions  int
}

func (h Flow) Run(_ context.Context, ctx context.Context, t ai.Turn) error {
	job, s, answers, history := t.Job, t.Session, t.Answers, t.History
	var p Plan
	if json.Unmarshal(s.Recipe, &p) != nil {
		return h.AI.Fail(ctx, job, "BUILD_REQUIREMENTS_UNMET", errors.New("invalid circuit plan"))
	}
	c, known := circuit.FindCatalog(p.KitID)
	if !known {
		return Question(h.AI, ctx, job, s, p, Localized(p.Locale, "Choose your electronic kit below, then tell me when it is ready.", "请先在下方选择你的电子套装，再告诉我准备好了。"))
	}
	if p.CatalogVersion != c.Version {
		return h.AI.Fail(ctx, job, "CIRCUIT_CATALOG_CHANGED", errors.New("catalogue changed"))
	}
	if p.ProjectID == "" && p.Composition == nil {
		if h.LLM == nil || !h.LLM.Enabled() {
			return h.AI.Reply(ctx, job, s, Localized(p.Locale, "Choose a reference project while AI is unavailable.", "AI 暂不可用，请选择一个参考项目。"), true)
		}
		planCtx, cancel := context.WithTimeout(ctx, h.IntentTimeout)
		d, err := circuit.PlanConversation(planCtx, h.LLM, c, map[string]any{"idea": s.Prompt, "answers": answers, "history": history, "previous_project_id": p.PreviousProjectID, "previous_composition": p.PreviousComposition, "questions_remaining": max(0, h.MaxQuestions-int(s.Revision)+1)})
		cancel()
		if err != nil {
			return h.AI.Retry(ctx, job, err)
		}
		switch d.Outcome {
		case "clarify":
			if int(s.Revision) > h.MaxQuestions {
				return h.AI.Reply(ctx, job, s, Localized(p.Locale, "Choose a reference project to continue.", "请先选择一个参考项目，再继续创作。"), true)
			}
			return Question(h.AI, ctx, job, s, p, d.Question)
		case "unsupported":
			return h.AI.Reply(ctx, job, s, d.Message, true)
		case "reply":
			project, _ := c.Project(d.ProjectID)
			if d.Composition != nil {
				project, _ = circuit.ComposeProject(c, *d.Composition)
			}
			return h.AI.Reply(ctx, job, s, Localized(p.Locale, project.Explanation.EN, project.Explanation.ZH), false)
		case "ready":
			p.ProjectID, p.Title, p.Composition = d.ProjectID, d.Title, d.Composition
		}
	}
	project, known := c.Project(p.ProjectID)
	if p.Composition != nil {
		var err error
		project, err = circuit.ComposeProject(c, *p.Composition)
		known = err == nil
	}
	if !known {
		return h.AI.Fail(ctx, job, "BUILD_UNSUPPORTED", errors.New("unknown project"))
	}
	if p.Title == "" {
		p.Title = Localized(p.Locale, project.Title.EN, project.Title.ZH)
	}
	inventory, err := h.Queries.GetCircuitInventory(ctx, db.GetCircuitInventoryParams{WorkspaceID: s.WorkspaceID, ParentUserID: s.CreatorUserID, KitID: p.KitID})
	if errors.Is(err, pgx.ErrNoRows) || p.InventoryRevision <= 0 {
		p.AwaitingMaterials = true
		return Question(h.AI, ctx, job, s, p, Localized(p.Locale, "Ask a parent to confirm the component box below, then tell me when it is ready.", "请家长在下方核对并保存元件盒，再告诉我准备好了。"))
	}
	if err != nil {
		return h.AI.Retry(ctx, job, err)
	}
	req := Request{KitID: p.KitID, CatalogVersion: p.CatalogVersion, InventoryRevision: &p.InventoryRevision, ProjectID: p.ProjectID, Prompt: s.Prompt, Locale: p.Locale}
	if json.Unmarshal(inventory.Quantities, &req.Inventory) != nil || !InventoryMatches(inventory, req) {
		return h.AI.Fail(ctx, job, "CIRCUIT_INVENTORY_CHANGED", ErrInventoryChanged)
	}
	var doc circuit.Document
	if p.Composition != nil {
		doc, err = circuit.CompileComposition(c, *p.Composition, req.Prompt, p.Title, req.Inventory)
		if err == nil {
			doc.InventoryRevision = req.InventoryRevision
			doc, err = circuit.SealDocument(doc)
		}
	} else {
		doc, err = Compile(c, req, p.Title, "conversation-v1")
	}
	if err != nil {
		return h.AI.Fail(ctx, job, "CIRCUIT_VALIDATION_FAILED", err)
	}
	p.Summary = Localized(p.Locale, project.Description.EN, project.Description.ZH)
	err = h.AI.Finish(ctx, job, func(q *db.Queries) error {
		creation, err := Save(ctx, q, req, db.CreateCircuitCreationParams{WorkspaceID: s.WorkspaceID, CreatorUserID: s.CreatorUserID, ChildProfileID: s.ChildProfileID, ActorKey: access.ActorKey(s.ChildProfileID), ClientRequestID: s.ID, RequestHash: s.RequestHash, Document: ai.JSON(doc)})
		if err != nil {
			return err
		}
		_, err = q.CompleteAIConversationReply(ctx, db.CompleteAIConversationReplyParams{ID: s.ID, Recipe: ai.JSON(p), ResultID: creation.ID})
		return err
	})
	if errors.Is(err, ErrInventoryChanged) {
		return h.AI.Fail(ctx, job, "CIRCUIT_INVENTORY_CHANGED", err)
	}
	return err
}
func Localized(locale, en, zh string) string {
	if strings.HasPrefix(locale, "zh") {
		return zh
	}
	return en
}
