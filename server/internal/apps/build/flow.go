package build

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	buildstudio "github.com/chimii-ai/chimii/server/internal/build"
	"github.com/chimii-ai/chimii/server/internal/platform/ai"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

type Decision struct {
	Outcome  string                      `json:"outcome"`
	Message  string                      `json:"message,omitempty"`
	Recipe   *buildstudio.AssemblyRecipe `json:"recipe,omitempty"`
	Question *PlanningQuestion           `json:"question,omitempty"`
}
type PlanningQuestion struct {
	Prompt        string                       `json:"prompt"`
	Choices       []buildstudio.QuestionChoice `json:"choices"`
	AllowFreeText bool                         `json:"allow_free_text"`
}

type Flow struct {
	AI           *ai.Engine
	Queries      *db.Queries
	Availability func(context.Context, pgtype.UUID) (buildstudio.InventorySnapshot, buildstudio.PartCatalog, error)
	Plan         func(context.Context, string, map[string]string, *buildstudio.AssemblyRecipe, int32, buildstudio.InventorySnapshot, buildstudio.PartCatalog, ...[]map[string]string) (Decision, error)
	Review       func(context.Context, buildstudio.AssemblyRecipe, buildstudio.InventorySnapshot, buildstudio.PartCatalog, func(buildstudio.AssemblyRecipe) error) (buildstudio.CompileResult, error)
}

func (h Flow) Run(ctx, runCtx context.Context, t ai.Turn) error {
	job, session, answers, history := t.Job, t.Session, t.Answers, t.History
	// Availability is read for this execution, not frozen at request creation.
	// No inventory row lock, reservation or consumption is part of generation.
	inventory, catalog, err := h.Availability(runCtx, session.WorkspaceID)
	if err != nil {
		return h.AI.Retry(ctx, job, err)
	}
	var recipe *buildstudio.AssemblyRecipe
	if len(session.Recipe) > 0 {
		if err = json.Unmarshal(session.Recipe, &recipe); err != nil {
			return h.AI.Fail(ctx, job, buildstudio.BuildErrorRequirements, err)
		}
	}
	planned := session.Phase != "compiling" || recipe == nil
	if planned {
		// A clarification draft deliberately has no executable design. Restore
		// the immutable source as planning context when continuing an edit.
		if recipe != nil && recipe.Design == nil && recipe.Scene == nil && recipe.Metadata["parent_creation_id"] != "" {
			parentID, parseErr := util.ParseUUID(recipe.Metadata["parent_creation_id"])
			if parseErr != nil {
				return h.AI.Fail(ctx, job, buildstudio.BuildErrorRequirements, parseErr)
			}
			parent, loadErr := h.Queries.GetBuildCreationInWorkspace(runCtx, db.GetBuildCreationInWorkspaceParams{ID: parentID, WorkspaceID: session.WorkspaceID, CreatorUserID: session.CreatorUserID, ChildProfileID: session.ChildProfileID})
			if loadErr != nil {
				return h.AI.Fail(ctx, job, buildstudio.BuildErrorRequirements, loadErr)
			}
			var base buildstudio.AssemblyRecipe
			if decodeErr := json.Unmarshal(parent.Recipe, &base); decodeErr != nil {
				return h.AI.Fail(ctx, job, buildstudio.BuildErrorRequirements, decodeErr)
			}
			recipe.Design = base.Design
			recipe.Scene = base.Scene
		}
		planStarted := time.Now()
		decision, planErr := h.Plan(runCtx, session.Prompt, answers, recipe, session.Revision, inventory, catalog, history)
		slog.Info("build worker: planning", "session_id", util.UUIDToString(session.ID), "revision", session.Revision, "attempt", job.Attempts, "elapsed_ms", time.Since(planStarted).Milliseconds(), "outcome", decision.Outcome, "timed_out", errors.Is(planErr, context.DeadlineExceeded))
		if planErr != nil {
			if code, ok := buildstudio.BuildErrorCode(planErr); ok {
				return h.AI.Fail(ctx, job, code, planErr)
			}
			return h.AI.Retry(ctx, job, planErr)
		}
		switch decision.Outcome {
		case "clarify":
			return h.pause(ctx, job, session, decision)
		case "reply":
			return h.AI.Reply(ctx, job, session, decision.Message, false)
		case "unsupported":
			draft := buildstudio.AssemblyRecipe{Version: 2, Summary: decision.Message}
			return h.AI.Finish(ctx, job, func(q *db.Queries) error {
				if _, err := q.SaveAISessionMessage(ctx, db.SaveAISessionMessageParams{ID: session.ID, Revision: session.Revision, Recipe: ai.JSON(draft)}); err != nil {
					return err
				}
				return q.FailAISession(ctx, db.FailAISessionParams{ID: session.ID, Error: pgtype.Text{String: buildstudio.BuildErrorUnsupported, Valid: true}})
			})
		case "ready":
			recipe = decision.Recipe
		default:
			return h.AI.Fail(ctx, job, buildstudio.BuildErrorRequirements, errors.New("invalid decision"))
		}
		recipe.Metadata["module_library_version"] = buildstudio.ModuleLibraryVersion
		if recipe.Design != nil {
			recipe.Metadata["shape_generator_version"] = buildstudio.ShapeGeneratorVersion
		}
		if recipe.Scene != nil {
			recipe.Metadata["scene_generator_version"] = buildstudio.SceneGeneratorVersion
		}
		if err = h.AI.WithLease(runCtx, job, func(q *db.Queries) error {
			_, saveErr := q.SaveAISessionRecipe(runCtx, db.SaveAISessionRecipeParams{ID: session.ID, Revision: session.Revision, LeaseToken: job.LeaseToken, Recipe: ai.JSON(recipe)})
			return saveErr
		}); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			return h.AI.Retry(ctx, job, err)
		}
	}
	if recipe.Metadata["module_library_version"] != buildstudio.ModuleLibraryVersion {
		return h.AI.Fail(ctx, job, buildstudio.BuildErrorUnsupported, errors.New("saved module version is unavailable"))
	}
	if recipe.Design != nil && recipe.Metadata["shape_generator_version"] != buildstudio.ShapeGeneratorVersion {
		return h.AI.Fail(ctx, job, buildstudio.BuildErrorUnsupported, errors.New("saved shape generator version is unavailable"))
	}
	if recipe.Scene != nil && recipe.Metadata["scene_generator_version"] != buildstudio.SceneGeneratorVersion {
		return h.AI.Fail(ctx, job, buildstudio.BuildErrorUnsupported, errors.New("saved construction generator version is unavailable"))
	}
	if planned {
		// Parts may have been edited during the model call. Compilation always
		// uses a fresh availability read, with no transaction held across planning.
		inventory, catalog, err = h.Availability(runCtx, session.WorkspaceID)
		if err != nil {
			return h.AI.Retry(ctx, job, err)
		}
	}
	compileStarted := time.Now()
	var result buildstudio.CompileResult
	if recipe.Scene != nil {
		result, err = h.Review(runCtx, *recipe, inventory, catalog, func(next buildstudio.AssemblyRecipe) error {
			return h.AI.WithLease(runCtx, job, func(q *db.Queries) error {
				_, saveErr := q.SaveAISessionRecipe(runCtx, db.SaveAISessionRecipeParams{ID: session.ID, Revision: session.Revision, LeaseToken: job.LeaseToken, Recipe: ai.JSON(next)})
				return saveErr
			})
		})
		if err == nil {
			recipe = &result.Recipe
		}
	} else if recipe.Design != nil {
		result, err = buildstudio.CompileDesign(runCtx, *recipe, inventory, inventory.CatalogVersion, catalog, time.Now())
	} else {
		result, err = buildstudio.CompileWithCatalog(*recipe, inventory, inventory.CatalogVersion, catalog, time.Now())
	}
	slog.Info("build worker: compile", "session_id", util.UUIDToString(session.ID), "elapsed_ms", time.Since(compileStarted).Milliseconds())
	if s := result.Solver; s != nil {
		slog.Info("build worker: shape search", "session_id", util.UUIDToString(session.ID),
			"status", s.Status, "stop_reason", s.StopReason, "nodes", s.Visited,
			"repair_nodes", s.RepairNodes, "repair_attempts", s.RepairAttempts, "repairs", s.Repairs, "attempts", s.Attempts, "pruned", s.Pruned)
	}
	if err != nil {
		if code, ok := buildstudio.BuildErrorCode(err); ok {
			return h.AI.Fail(ctx, job, code, err)
		}
		return h.AI.Retry(ctx, job, err)
	}
	return h.AI.Finish(ctx, job, func(q *db.Queries) error {
		creation, err := q.CreateBuildCreation(ctx, db.CreateBuildCreationParams{
			WorkspaceID: session.WorkspaceID, CreatorUserID: session.CreatorUserID, ChildProfileID: session.ChildProfileID, SessionID: session.ID,
			Title: recipe.Title, Prompt: session.Prompt, Archetype: recipe.Archetype, Recipe: ai.JSON(result.Recipe), BuildPlan: ai.JSON(result.Plan), Validation: ai.JSON(result.Plan.Validation), LdrawMpd: result.MPD, InventorySnapshot: []byte(`{}`),
		})
		if err != nil {
			return err
		}
		_, err = q.CompleteAISession(ctx, db.CompleteAISessionParams{ID: session.ID, ResultID: creation.ID})
		return err
	})
}

func (h Flow) pause(ctx context.Context, job db.AIJob, session db.AISession, d Decision) error {
	question := buildstudio.ClarifyingQuestion{ID: fmt.Sprintf("q%d", session.Revision), Prompt: d.Question.Prompt, Choices: d.Question.Choices, Options: []string{}, AllowFreeText: true}
	for _, choice := range question.Choices {
		question.Options = append(question.Options, choice.Label)
	}
	return h.AI.Finish(ctx, job, func(q *db.Queries) error {
		_, err := q.PauseAISession(ctx, db.PauseAISessionParams{ID: session.ID, Revision: session.Revision, Question: ai.JSON(question), Recipe: ai.JSON(d.Recipe)})
		return err
	})
}
