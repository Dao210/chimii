package handler

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/chimii-ai/chimii/server/internal/platform/ai"
	"github.com/chimii-ai/chimii/server/internal/platform/workspace"
	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/chimii-ai/chimii/server/pkg/llm"
	"github.com/google/uuid"
)

// This fourth workflow exists only in the test. The first process exits after
// persisting the answer. Its successor must neither repeat the call nor lose it.
func TestMathExtensionResumesWithNoOtherWorkflowInstalled(t *testing.T) {
	h, pool, seed := buildTestDB(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, "UPDATE ai_job SET status='completed'"); err != nil {
		t.Fatal(err)
	}
	calls := 0
	model := llm.New(llm.Config{BaseURL: "https://math-test.invalid", HTTPClient: &http.Client{Transport: buildTestTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		body, _ := json.Marshal(map[string]any{"id": "test", "type": "message", "role": "assistant", "content": []map[string]string{{"type": "text", "text": "two"}}})
		return &http.Response{StatusCode: 200, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(string(body))), Request: r}, nil
	})}})
	var runtime *ai.Engine
	flow := func(ctx, work context.Context, turn ai.Turn) error {
		s, j := turn.Session, turn.Job
		if len(turn.History) != 1 || turn.History[0]["content"] != "1+1" {
			t.Fatal("missing learning context")
		}
		if s.Phase == "planning" {
			raw, err := model.GenerateText(work, "", "Explain a sum", s.Prompt)
			if err != nil {
				return err
			}
			return runtime.WithLease(ctx, j, func(q *db.Queries) error {
				_, err := q.SaveAISessionRecipe(ctx, db.SaveAISessionRecipeParams{ID: s.ID, Revision: s.Revision, Recipe: ai.JSON(map[string]string{"answer": raw}), LeaseToken: j.LeaseToken})
				return err
			})
		}
		if s.Phase != "compiling" || len(s.Recipe) == 0 {
			t.Fatal("lost checkpoint")
		}
		var checkpoint map[string]string
		if err := json.Unmarshal(s.Recipe, &checkpoint); err != nil {
			return err
		}
		return runtime.Reply(ctx, j, s, checkpoint["answer"], false)
	}
	key := ai.Key{App: "math", Workflow: "explain"}
	start := func() *ai.Engine { return ai.New(h.Queries, pool, appendBuildOutcome, map[ai.Key]ai.Flow{key: flow}) }
	runtime = start()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	q := db.New(tx)
	if err = workspace.LockWrite(ctx, q, seed.WorkspaceID, seed.CreatorUserID); err != nil {
		t.Fatal(err)
	}
	session, err := runtime.Submit(ctx, q, db.CreateAISessionParams{
		AppID: key.App, Workflow: key.Workflow, WorkspaceID: seed.WorkspaceID, CreatorUserID: seed.CreatorUserID,
		ClientRequestID: util.MustParseUUID(uuid.NewString()), Prompt: "1+1",
	})
	if err != nil {
		t.Fatal(err)
	}
	if err = tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	run := func(want bool) {
		t.Helper()
		if got, err := runtime.ProcessNext(ctx); err != nil || got != want {
			t.Fatalf("processed=%v error=%v", got, err)
		}
	}
	run(true)
	if _, err = pool.Exec(ctx, "UPDATE ai_job SET leased_until=$1 WHERE session_id=$2", time.Now().Add(-time.Minute), session.ID); err != nil {
		t.Fatal(err)
	}
	runtime = start()
	run(true)
	run(false)
	saved, err := h.Queries.GetAISessionForWorker(ctx, session.ID)
	if err != nil || saved.Status != "completed" || saved.AppID != "math" || calls != 1 {
		t.Fatal(err, saved.Status, calls)
	}
	msgs, err := h.Queries.ListAIMessages(ctx, db.ListAIMessagesParams{ConversationID: session.ConversationID, PageSize: 10})
	if err != nil || len(msgs) != 2 || msgs[0].Content != "two" {
		t.Fatal("missing saved reply", err)
	}
}
