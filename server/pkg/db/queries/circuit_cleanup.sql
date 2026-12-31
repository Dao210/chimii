-- name: ClearCircuitScope :exec
WITH inventories AS (
 DELETE FROM circuit_inventory WHERE circuit_inventory.workspace_id = @workspace_id AND (circuit_inventory.parent_user_id = sqlc.narg(parent_id) OR sqlc.narg(parent_id)::uuid IS NULL)
), trials AS (
 DELETE FROM circuit_trial WHERE circuit_trial.workspace_id = @workspace_id AND (circuit_trial.parent_user_id = sqlc.narg(parent_id) OR sqlc.narg(parent_id)::uuid IS NULL)
)
DELETE FROM circuit_creation WHERE circuit_creation.workspace_id = @workspace_id AND (circuit_creation.creator_user_id = sqlc.narg(parent_id) OR sqlc.narg(parent_id)::uuid IS NULL);
