package hanzi

import (
	"context"

	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

func Cleanup(ctx context.Context, q *db.Queries, workspace, parent pgtype.UUID) error {
	if err := q.DetachHanziCodes(ctx, db.DetachHanziCodesParams{WorkspaceID: workspace, ParentID: parent}); err != nil {
		return err
	}
	return q.ClearHanziScope(ctx, db.ClearHanziScopeParams{WorkspaceID: workspace, ParentID: parent})
}
