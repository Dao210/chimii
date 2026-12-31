package ai

import (
	"context"
	"encoding/json"

	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

type Question struct {
	ID            string   `json:"id"`
	Prompt        string   `json:"prompt"`
	Options       []string `json:"options"`
	Choices       []Choice `json:"choices,omitempty"`
	AllowFreeText bool     `json:"allow_free_text"`
}
type Choice struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

func (e *Engine) Reply(ctx context.Context, job db.AIJob, s db.AISession, message string, unsupported bool) error {
	return e.Finish(ctx, job, func(q *db.Queries) error {
		var value map[string]any
		_ = json.Unmarshal(s.Recipe, &value)
		if value == nil {
			value = map[string]any{}
		}
		value["summary"] = message
		recipe := JSON(value)
		if unsupported {
			if _, err := q.SaveAISessionMessage(ctx, db.SaveAISessionMessageParams{ID: s.ID, Revision: s.Revision, Recipe: recipe}); err != nil {
				return err
			}
			return q.FailAISession(ctx, db.FailAISessionParams{ID: s.ID, Error: pgtype.Text{String: "BUILD_UNSUPPORTED", Valid: true}})
		}
		_, err := q.CompleteAIConversationReply(ctx, db.CompleteAIConversationReplyParams{ID: s.ID, Recipe: recipe})
		return err
	})
}
func JSON(value any) []byte {
	raw, err := json.Marshal(value)
	if err != nil {
		panic(err)
	}
	return raw
}
