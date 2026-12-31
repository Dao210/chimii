-- name: ClearHanziScope :exec
DELETE FROM hanzi_state WHERE hanzi_state.workspace_id = @workspace_id AND (hanzi_state.parent_user_id = sqlc.narg(parent_id) OR sqlc.narg(parent_id)::uuid IS NULL);
