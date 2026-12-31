ALTER TABLE "user" ADD COLUMN phone TEXT;

-- Store one challenge per phone. Neither the phone nor the code is stored
-- in clear text for an unverified number.
CREATE TABLE sms_login_code (
    target_hash TEXT NOT NULL,
    challenge_id UUID NOT NULL DEFAULT gen_random_uuid(),
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    code_hash TEXT NOT NULL DEFAULT '',
    attempts INTEGER NOT NULL DEFAULT 0,
    used BOOLEAN NOT NULL DEFAULT FALSE
);
