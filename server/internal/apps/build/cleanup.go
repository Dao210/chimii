package build

import (
	"context"

	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

func Cleanup(ctx context.Context, q *db.Queries, workspace, parent pgtype.UUID) error {
	return q.ClearBuildScope(ctx, db.ClearBuildScopeParams{WorkspaceID: workspace, ParentID: parent})
}
