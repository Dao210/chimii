CREATE UNIQUE INDEX CONCURRENTLY hanzi_code_profile ON hanzi_code (workspace_id, parent_user_id, profile_id) WHERE profile_id IS NOT NULL;
