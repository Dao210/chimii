ALTER TABLE workspace ADD COLUMN app_config jsonb;

-- A revisioned document per learner, or per family for shared glyph overrides.
CREATE TABLE hanzi_state (
    workspace_id uuid NOT NULL,
    parent_user_id uuid NOT NULL,
    scope text NOT NULL,
    revision bigint NOT NULL DEFAULT 0,
    data jsonb NOT NULL DEFAULT '{}',
    updated_at timestamptz NOT NULL DEFAULT now()
);
