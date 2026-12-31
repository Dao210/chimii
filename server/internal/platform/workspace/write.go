package workspace

import (
	"context"

	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

// LockWrite orders workspace then member locks to serialize against removal.
func LockWrite(ctx context.Context, queries *db.Queries, workspaceID, userID pgtype.UUID) error {
	if _, err := queries.LockWorkspaceForScopedWrite(ctx, workspaceID); err != nil {
		return err
	}
	_, err := queries.LockWorkspaceMemberForScopedWrite(ctx, db.LockWorkspaceMemberForScopedWriteParams{
		WorkspaceID: workspaceID,
		UserID:      userID,
	})
	return err
}
