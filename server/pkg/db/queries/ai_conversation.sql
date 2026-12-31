-- name: LatestAIConversationSession :one
SELECT * FROM ai_session WHERE conversation_id = @conversation_id
ORDER BY created_at DESC, id DESC LIMIT 1;

-- name: AppendAIMessage :one
INSERT INTO ai_message (conversation_id, session_id, role, kind, content, event_key, request_hash, metadata)
VALUES (@conversation_id, @session_id, @role, @kind, @content, @event_key, @request_hash, @metadata)
ON CONFLICT (conversation_id, event_key) DO UPDATE SET event_key = ai_message.event_key
RETURNING *;

-- name: GetAIMessageByEvent :one
SELECT * FROM ai_message WHERE conversation_id = @conversation_id AND event_key = @event_key;

-- name: ListAIMessages :many
SELECT * FROM ai_message WHERE conversation_id = @conversation_id
AND (@before_sequence::bigint = 0 OR sequence < @before_sequence)
ORDER BY sequence DESC LIMIT @page_size;

-- name: SetAISessionWorkflow :one
UPDATE ai_session SET workflow = @workflow, app_id = @app_id, recipe = @recipe, updated_at = now() WHERE id = @id RETURNING *;

-- name: CompleteAIConversationReply :one
UPDATE ai_session SET status = 'completed', recipe = @recipe, result_id = sqlc.narg(result_id), error = NULL, updated_at = now()
WHERE id = @id RETURNING *;

-- name: LatestAIConversationResult :one
SELECT * FROM ai_session WHERE conversation_id = @conversation_id AND result_id IS NOT NULL
ORDER BY created_at DESC, id DESC LIMIT 1;
