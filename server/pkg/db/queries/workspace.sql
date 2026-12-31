-- name: ListWorkspaces :many
SELECT w.id, w.name, w.slug, w.description, w.settings,
       w.created_at, w.updated_at, w.context, w.avatar_url, w.app_config
FROM member m
JOIN workspace w ON w.id = m.workspace_id
WHERE m.user_id = $1
ORDER BY w.created_at ASC;
-- name: GetWorkspace :one
SELECT * FROM workspace
WHERE id = $1;
-- name: GetWorkspaceBySlug :one
SELECT * FROM workspace
WHERE slug = $1;
-- name: CreateWorkspace :one
INSERT INTO workspace (name, slug, description, context, app_config)
VALUES ($1, $2, $3, $4, '{"pinned_apps":["hanzi"],"default_app":"hanzi"}'::jsonb)
RETURNING *;
-- name: UpdateWorkspace :one
UPDATE workspace SET
    name = COALESCE(sqlc.narg('name'), name),
    description = COALESCE(sqlc.narg('description'), description),
    context = COALESCE(sqlc.narg('context'), context),
    app_config = COALESCE(sqlc.narg('app_config'), app_config),
    settings = COALESCE(sqlc.narg('settings'), settings),
    avatar_url = COALESCE(sqlc.narg('avatar_url'), avatar_url),
    updated_at = now()
WHERE id = $1
RETURNING *;
-- name: LockWorkspaceApps :one
SELECT app_config FROM workspace WHERE id = $1 FOR UPDATE;

-- name: LockWorkspaceForDelete :one
SELECT id FROM workspace WHERE id = $1 FOR UPDATE;
-- name: LockWorkspaceForScopedWrite :one
SELECT id FROM workspace WHERE id = $1 FOR KEY SHARE;

-- name: DeleteWorkspace :exec
WITH cleared_client_usage_workspace AS (
    UPDATE client_usage_daily SET workspace_id = NULL WHERE workspace_id = $1
),
cleared_child_sessions AS (
    DELETE FROM child_session WHERE workspace_id = $1
),
cleared_child_profiles AS (
    DELETE FROM child_profile WHERE workspace_id = $1
)
DELETE FROM workspace WHERE workspace.id = $1;
