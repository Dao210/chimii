-- name: GetUserByPhone :one
SELECT * FROM "user" WHERE phone = $1;

-- name: CreatePhoneUser :one
INSERT INTO "user" (name, email, phone)
VALUES ($1, $2, $3)
RETURNING *;

-- name: ReserveSMSCode :one
-- A pending reservation has no usable digest. The unique index serializes
-- concurrent senders without holding a transaction across the provider call.
INSERT INTO sms_login_code (target_hash)
VALUES ($1)
ON CONFLICT (target_hash) DO UPDATE SET
    challenge_id = EXCLUDED.challenge_id, sent_at = now(),
    code_hash = '', attempts = 0, used = FALSE
WHERE sms_login_code.sent_at <= now() - interval '60 seconds'
RETURNING challenge_id;

-- name: ActivateSMSCode :execrows
UPDATE sms_login_code SET code_hash = $3
WHERE target_hash = $1 AND challenge_id = $2;

-- name: CancelSMSCode :exec
DELETE FROM sms_login_code WHERE target_hash = $1 AND challenge_id = $2;

-- name: VerifySMSCode :one
-- Check and consume in a single row update, including the last allowed try.
UPDATE sms_login_code SET
    attempts = attempts + 1, used = (code_hash = $2)
WHERE target_hash = $1 AND code_hash <> '' AND NOT used AND attempts < 5
  AND sent_at > now() - interval '5 minutes'
RETURNING used;

-- name: DeleteExpiredSMSCodes :exec
DELETE FROM sms_login_code WHERE sent_at < now() - interval '1 hour';
