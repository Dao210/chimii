package circuit

import (
	"context"

	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

func Cleanup(ctx context.Context, q *db.Queries, workspace, parent pgtype.UUID) error {
	return q.ClearCircuitScope(ctx, db.ClearCircuitScopeParams{WorkspaceID: workspace, ParentID: parent})
}
