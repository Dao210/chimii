package handler

import (
	"context"

	buildapp "github.com/chimii-ai/chimii/server/internal/apps/build"
	buildstudio "github.com/chimii-ai/chimii/server/internal/build"
	"github.com/chimii-ai/chimii/server/internal/platform/ai"
	"github.com/jackc/pgx/v5/pgtype"
)

func (h *Handler) processBuild(ctx, work context.Context, t ai.Turn) error {
	flow := buildapp.Flow{AI: h.AI, Queries: h.Queries, Availability: h.readAvailability, Plan: h.planBuildRecipe, Review: h.compileAndReviewScene}
	return flow.Run(ctx, work, t)
}

// A short read-only transaction keeps the availability rows consistent without
// taking the inventory writer lock or persisting a per-session stock snapshot.
func (h *Handler) readAvailability(ctx context.Context, workspaceID pgtype.UUID) (buildstudio.InventorySnapshot, buildstudio.PartCatalog, error) {
	tx, err := h.TxStarter.Begin(ctx)
	if err != nil {
		return buildstudio.InventorySnapshot{}, nil, err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"); err != nil {
		return buildstudio.InventorySnapshot{}, nil, err
	}
	q := h.Queries.WithTx(tx)
	availability, err := loadBrickInventorySnapshot(ctx, q, workspaceID)
	if err != nil {
		return availability, nil, err
	}
	catalog, err := loadBuildCatalogParts(ctx, q, availability.CatalogVersion)
	if err != nil {
		return availability, nil, err
	}
	return availability, catalog, tx.Commit(ctx)
}
