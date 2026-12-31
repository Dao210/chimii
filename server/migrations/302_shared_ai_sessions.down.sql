-- Never downgrade after another application has created a session.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM ai_session WHERE (app_id, workflow) NOT IN
        (('build','brick'),('circuit','circuit'),('','auto'))) THEN
        RAISE EXCEPTION 'Cannot represent new application sessions in the previous schema';
    END IF;
END $$;
ALTER TABLE ai_session DROP CONSTRAINT ai_session_routing;
ALTER TABLE ai_session ADD COLUMN circuit_creation_id uuid;
UPDATE ai_session SET circuit_creation_id = result_id, result_id = NULL WHERE workflow = 'circuit';
ALTER TABLE ai_session DROP COLUMN app_id;
ALTER TABLE ai_session RENAME COLUMN result_id TO creation_id;
ALTER TABLE ai_session RENAME COLUMN workflow TO kind;
ALTER TABLE ai_session ADD CONSTRAINT build_session_kind_check CHECK (kind IN ('auto','brick','circuit'));
ALTER TABLE ai_message RENAME TO build_message;
ALTER TABLE ai_job RENAME TO build_job;
ALTER TABLE ai_session RENAME TO build_session;
