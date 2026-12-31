package handler

import (
	"context"

	db "github.com/chimii-ai/chimii/server/pkg/db/generated"
	"github.com/jackc/pgx/v5/pgtype"
)

func (h *Handler) revokeAndRemoveMember(ctx context.Context, workspaceID, userID, memberID pgtype.UUID) error {
	tx, err := h.TxStarter.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	qtx := h.Queries.WithTx(tx)
	if _, err := qtx.LockWorkspaceMemberForRevocation(ctx, db.LockWorkspaceMemberForRevocationParams{
		ID:          memberID,
		WorkspaceID: workspaceID,
		UserID:      userID,
	}); err != nil {
		return err
	}

	// Build Studio and child-mode tables deliberately carry no foreign keys.
	// The member row lock above conflicts with every scoped writer, so this
	// cleanup cannot miss a concurrent creation that is still committing.
	if err := qtx.DeleteBuildAndChildDataForParentInWorkspace(ctx, db.DeleteBuildAndChildDataForParentInWorkspaceParams{
		WorkspaceID:  workspaceID,
		ParentUserID: userID,
	}); err != nil {
		return err
	}
	if err := qtx.DeleteMember(ctx, memberID); err != nil {
		return err
	}

	return tx.Commit(ctx)
}
