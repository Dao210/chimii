-- Drain old workers before applying. Keep all ids, sequences, lease fences and
-- timestamps. An ambiguous result must abort the entire migration.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM build_session WHERE
        (creation_id IS NOT NULL AND kind <> 'brick') OR
        (circuit_creation_id IS NOT NULL AND kind <> 'circuit')) THEN
        RAISE EXCEPTION 'An existing creation reference does not match its workflow';
    END IF;
END $$;

ALTER TABLE build_session RENAME TO ai_session;
ALTER TABLE build_job RENAME TO ai_job;
ALTER TABLE build_message RENAME TO ai_message;
ALTER TABLE ai_session DROP CONSTRAINT build_session_kind_check;
ALTER TABLE ai_session RENAME COLUMN kind TO workflow;
ALTER TABLE ai_session RENAME COLUMN creation_id TO result_id;
ALTER TABLE ai_session ADD COLUMN app_id text NOT NULL DEFAULT 'build';
UPDATE ai_session SET app_id = CASE workflow WHEN 'auto' THEN '' ELSE 'circuit' END,
    result_id = circuit_creation_id WHERE workflow <> 'brick';
ALTER TABLE ai_session DROP COLUMN circuit_creation_id;
ALTER TABLE ai_session ADD CONSTRAINT ai_session_routing CHECK (
    (workflow = 'auto' AND app_id = '' AND result_id IS NULL)
    OR (workflow <> 'auto' AND workflow <> '' AND app_id <> '')
);
