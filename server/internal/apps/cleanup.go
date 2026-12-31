package apps

import (
	"context"
	"errors"
	"fmt"

	"github.com/chimii-ai/chimii/server/internal/platform/registry"
	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

// The caller must hold the workspace or revocation lock on the same transaction.
func clear(ctx context.Context, q *db.Queries, workspace, parent pgtype.UUID) error {
	for _, id := range registry.IDs("") {
		clean := cleaners[id]
		if clean == nil {
			return fmt.Errorf("missing cleanup for %s", id)
		}
		if err := clean(ctx, q, workspace, parent); err != nil {
			return fmt.Errorf("clear %s: %w", id, err)
		}
	}
	return q.ClearAIScope(ctx, db.ClearAIScopeParams{WorkspaceID: workspace, ParentID: parent})
}
func DeleteWorkspace(ctx context.Context, q *db.Queries, workspace pgtype.UUID) error {
	if err := clear(ctx, q, workspace, pgtype.UUID{}); err != nil {
		return err
	}
	return q.DeleteWorkspace(ctx, workspace)
}
func RemoveParent(ctx context.Context, q *db.Queries, workspace, parent pgtype.UUID) error {
	if !parent.Valid {
		return errors.New("refusing removal without parent")
	}
	if err := clear(ctx, q, workspace, parent); err != nil {
		return err
	}
	return q.DeleteChildDataForParent(ctx, db.DeleteChildDataForParentParams{WorkspaceID: workspace, ParentUserID: parent})
}
