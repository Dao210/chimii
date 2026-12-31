-- name: LockAIActorCapacity :exec
-- Serialize the active-build count and insert for one parent/child actor. This
-- keeps the two-active-build limit exact under concurrent/retried requests
-- without blocking a sibling profile or another family.
SELECT pg_advisory_xact_lock(hashtextextended(@actor_key::text, 0));

-- name: CreateAISession :one
WITH new_session AS (SELECT gen_random_uuid() AS id)
INSERT INTO ai_session (
    id, conversation_id, workflow, app_id, request_hash,
    workspace_id, creator_user_id, child_profile_id, client_request_id, prompt, status, question, answers,
    inventory_snapshot, recipe, phase
) SELECT id, COALESCE(sqlc.narg(conversation_id)::uuid, id) AS conversation_id,
    @workflow::text AS workflow, @app_id::text AS app_id, @request_hash::text AS request_hash,
    @workspace_id::uuid AS workspace_id, @creator_user_id::uuid AS creator_user_id,
    sqlc.narg(child_profile_id)::uuid AS child_profile_id, @client_request_id::uuid AS client_request_id,
    @prompt::text AS prompt, @status::text AS status, sqlc.narg(question)::jsonb AS question,
    COALESCE(sqlc.narg(answers)::jsonb, '{}'::jsonb) AS answers, @inventory_snapshot::jsonb AS inventory_snapshot,
    sqlc.narg(recipe)::jsonb AS recipe, CASE WHEN @direct_compile::boolean THEN 'compiling' ELSE 'planning' END AS phase
FROM new_session
ON CONFLICT (
    workspace_id,
    creator_user_id,
    client_request_id,
    (COALESCE(child_profile_id, '00000000-0000-0000-0000-000000000000'::uuid))
)
DO NOTHING
RETURNING ai_session.*;

-- name: GetAISessionByClientRequest :one
SELECT * FROM ai_session
WHERE workspace_id = @workspace_id
  AND creator_user_id = @creator_user_id
  AND client_request_id = @client_request_id
  AND (
    (sqlc.narg(child_profile_id)::uuid IS NULL AND child_profile_id IS NULL)
    OR child_profile_id = sqlc.narg(child_profile_id)
  );

-- name: CountActiveAISessions :one
SELECT COUNT(*) FROM ai_session
WHERE workspace_id = @workspace_id
  AND creator_user_id = @creator_user_id
  AND (
    (sqlc.narg(child_profile_id)::uuid IS NULL AND child_profile_id IS NULL)
    OR child_profile_id = sqlc.narg(child_profile_id)
  )
  AND status IN ('clarifying', 'queued', 'generating')
  AND expires_at > now();

-- name: GetAISessionInWorkspace :one
SELECT * FROM ai_session
WHERE id = @id
  AND workspace_id = @workspace_id
  AND creator_user_id = @creator_user_id
  AND (sqlc.narg(child_profile_id)::uuid IS NULL OR child_profile_id = sqlc.narg(child_profile_id));

-- name: GetAISessionForWorker :one
SELECT * FROM ai_session WHERE id = @id;

-- name: SubmitAISessionAnswers :one
UPDATE ai_session
SET answers = answers || @answers::jsonb,
    revision = revision + 1,
    phase = 'planning',
    status = 'queued',
    question = NULL,
    error = NULL,
    updated_at = now()
WHERE id = @id
  AND workspace_id = @workspace_id
  AND creator_user_id = @creator_user_id
  AND (sqlc.narg(child_profile_id)::uuid IS NULL OR child_profile_id = sqlc.narg(child_profile_id))
  AND expires_at > now()
  AND status = 'clarifying'
  AND revision = @revision
RETURNING *;

-- name: MarkAISessionGenerating :one
UPDATE ai_session s
SET status = 'generating', updated_at = now()
WHERE s.id = @id AND s.revision = @revision AND s.status IN ('queued', 'generating')
  AND EXISTS (SELECT 1 FROM ai_job j WHERE j.session_id = s.id AND j.status = 'running' AND j.lease_token = @lease_token AND j.leased_until > clock_timestamp())
RETURNING s.*;

-- name: SaveAISessionRecipe :one
UPDATE ai_session s
SET recipe = @recipe, phase = 'compiling', updated_at = now()
WHERE s.id = @id AND s.revision = @revision AND s.status = 'generating'
  AND EXISTS (SELECT 1 FROM ai_job j WHERE j.session_id = s.id AND j.status = 'running' AND j.lease_token = @lease_token AND j.leased_until > clock_timestamp())
RETURNING s.*;

-- name: PauseAISession :one
UPDATE ai_session
SET status = 'clarifying', question = @question, recipe = @recipe, phase = 'planning', updated_at = now()
WHERE id = @id AND revision = @revision AND status = 'generating'
RETURNING *;

-- name: CompleteAISession :one
UPDATE ai_session
SET status = 'completed', result_id = @result_id, error = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: FailAISession :exec
UPDATE ai_session
SET status = 'failed', error = @error, updated_at = now()
WHERE id = @id;

-- name: EnqueueAIJob :one
INSERT INTO ai_job (workspace_id, session_id)
VALUES (@workspace_id, @session_id)
ON CONFLICT (session_id) DO UPDATE
SET status = 'queued', attempts = 0, available_at = now(), leased_until = NULL, lease_token = NULL, last_error = NULL, updated_at = now()
WHERE ai_job.status IN ('completed', 'failed')
RETURNING *;

-- name: ClaimAIJob :one
WITH candidate AS (
    SELECT id
    FROM ai_job
    WHERE available_at <= now()
      AND (
        status = 'queued'
        OR (status = 'running' AND leased_until < now())
      )
    ORDER BY available_at, created_at
    FOR UPDATE SKIP LOCKED
    LIMIT 1
)
UPDATE ai_job AS job
SET status = 'running',
    attempts = job.attempts + 1,
    lease_token = gen_random_uuid(),
    leased_until = now() + interval '570 seconds',
    updated_at = now()
FROM candidate
WHERE job.id = candidate.id
RETURNING job.*;

-- name: CompleteAIJob :one
UPDATE ai_job
SET status = 'completed', leased_until = NULL, updated_at = now()
WHERE id = @id AND lease_token = @lease_token AND status = 'running' AND leased_until > clock_timestamp()
RETURNING *;

-- name: FailAIJob :one
UPDATE ai_job
SET status = 'failed', leased_until = NULL, last_error = @last_error, updated_at = now()
WHERE id = @id AND lease_token = @lease_token AND status = 'running' AND leased_until > clock_timestamp()
RETURNING *;

-- name: RetryAIJob :one
UPDATE ai_job
SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'queued' END,
    available_at = CASE WHEN attempts >= 3 THEN available_at ELSE @available_at END,
    leased_until = NULL,
    last_error = @last_error,
    updated_at = now()
WHERE id = @id AND lease_token = @lease_token AND status = 'running' AND leased_until > clock_timestamp()
RETURNING *;

-- name: LockAISessionForAnswer :one
SELECT * FROM ai_session
WHERE id = @id AND workspace_id = @workspace_id AND creator_user_id = @creator_user_id
 AND ((sqlc.narg(child_profile_id)::uuid IS NULL AND child_profile_id IS NULL) OR child_profile_id = sqlc.narg(child_profile_id))
FOR UPDATE;

-- name: SaveAISessionMessage :one
UPDATE ai_session SET recipe = @recipe, updated_at = now()
WHERE id = @id AND revision = @revision AND status = 'generating'
RETURNING *;

-- name: LockAISessionForWorker :one
SELECT * FROM ai_session WHERE id = @id FOR UPDATE;

-- name: CancelAIJob :exec
UPDATE ai_job SET status = 'completed', lease_token = NULL, leased_until = NULL, updated_at = now()
WHERE session_id = @session_id AND status IN ('queued', 'running');

-- name: LockAIJobLease :one
SELECT id FROM ai_job
WHERE id = @id AND lease_token = @lease_token AND status = 'running' AND leased_until > clock_timestamp()
FOR UPDATE;
