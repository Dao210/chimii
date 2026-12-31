-- name: GetHanziState :one
SELECT * FROM hanzi_state
WHERE workspace_id = @workspace_id AND parent_user_id = @parent_user_id AND scope = @scope;

-- name: SaveHanziState :one
INSERT INTO hanzi_state (workspace_id, parent_user_id, scope, data, revision)
SELECT @workspace_id, @parent_user_id, @scope, @data, 1
WHERE @expected_revision::bigint = 0
   OR EXISTS (SELECT 1 FROM hanzi_state WHERE workspace_id = @workspace_id AND parent_user_id = @parent_user_id AND scope = @scope)
ON CONFLICT (workspace_id, parent_user_id, scope) DO UPDATE
SET data = EXCLUDED.data, revision = hanzi_state.revision + 1, updated_at = now()
WHERE hanzi_state.revision = @expected_revision
RETURNING *;
