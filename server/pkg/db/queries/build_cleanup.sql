-- name: ClearBuildScope :exec
-- Workspace inventory belongs to the family and survives individual departures.
WITH items AS (
 DELETE FROM brick_inventory_item WHERE inventory_id IN
 (SELECT id FROM brick_inventory WHERE brick_inventory.workspace_id = @workspace_id AND sqlc.narg(parent_id)::uuid IS NULL)
), inventories AS (
 DELETE FROM brick_inventory WHERE brick_inventory.workspace_id = @workspace_id AND sqlc.narg(parent_id)::uuid IS NULL
)
DELETE FROM build_creation WHERE build_creation.workspace_id = @workspace_id AND (build_creation.creator_user_id = sqlc.narg(parent_id) OR sqlc.narg(parent_id)::uuid IS NULL);
