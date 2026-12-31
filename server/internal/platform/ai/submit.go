package ai

import (
	"context"
	"errors"

	"github.com/chimii-ai/chimii/server/internal/util"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
)

// Submit persists a turn, the user message and the job in the caller's
// transaction. The caller locks the member and checks actor capacity first.
func (e *Engine) Submit(ctx context.Context, q *db.Queries, p db.CreateAISessionParams) (db.AISession, error) {
	if e.flows[Key{p.AppID, p.Workflow}] == nil {
		return db.AISession{}, errors.New("unknown AI workflow")
	}
	p.Status = "queued"
	if len(p.InventorySnapshot) == 0 {
		p.InventorySnapshot = []byte(`{}`)
	}
	s, err := q.CreateAISession(ctx, p)
	if err != nil {
		return s, err
	}
	if err = AppendUserMessage(ctx, q, s, p.Prompt, "request:"+util.UUIDToString(p.ClientRequestID), p.RequestHash); err != nil {
		return s, err
	}
	_, err = q.EnqueueAIJob(ctx, db.EnqueueAIJobParams{WorkspaceID: s.WorkspaceID, SessionID: s.ID})
	return s, err
}
func AppendUserMessage(ctx context.Context, q *db.Queries, s db.AISession, content, event, hash string) error {
	_, err := q.AppendAIMessage(ctx, db.AppendAIMessageParams{ConversationID: s.ConversationID, SessionID: s.ID, Role: "user", Kind: "message", Content: content, EventKey: event, RequestHash: hash, Metadata: JSON(map[string]any{"revision": s.Revision})})
	return err
}
