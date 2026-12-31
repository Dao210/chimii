-- name: ClearAIScope :exec
WITH sessions AS (
 SELECT bs.id FROM ai_session bs WHERE bs.workspace_id = @workspace_id AND (bs.creator_user_id = sqlc.narg(parent_id) OR sqlc.narg(parent_id)::uuid IS NULL)
), jobs AS (
 DELETE FROM ai_job WHERE ai_job.workspace_id = @workspace_id AND (sqlc.narg(parent_id)::uuid IS NULL OR session_id IN (SELECT sessions.id FROM sessions))
), messages AS (
 DELETE FROM ai_message WHERE session_id IN (SELECT sessions.id FROM sessions)
)
DELETE FROM ai_session WHERE ai_session.id IN (SELECT sessions.id FROM sessions) AND ai_session.workspace_id = @workspace_id;
