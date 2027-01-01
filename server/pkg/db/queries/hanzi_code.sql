-- name: HasHanziAccess :one
SELECT EXISTS (
    SELECT 1 FROM hanzi_code
    WHERE workspace_id = @workspace_id AND parent_user_id = @parent_user_id
      AND profile_id = @profile_id AND redeemed_at IS NOT NULL
)::boolean AS active;

-- name: RedeemHanziCode :execrows
UPDATE hanzi_code
SET workspace_id = @workspace_id, parent_user_id = @parent_user_id,
    profile_id = @profile_id, redeemed_at = now()
WHERE code_hash = @code_hash AND redeemed_at IS NULL;

-- name: DetachHanziCodes :exec
UPDATE hanzi_code
SET workspace_id = NULL, parent_user_id = NULL, profile_id = NULL
WHERE hanzi_code.workspace_id = @workspace_id
  AND (hanzi_code.parent_user_id = sqlc.narg(parent_id) OR sqlc.narg(parent_id)::uuid IS NULL);

-- name: LockHanziLearner :one
SELECT id FROM child_profile
WHERE workspace_id = @workspace_id AND parent_user_id = @parent_user_id
  AND id = @profile_id AND enabled
FOR UPDATE;
