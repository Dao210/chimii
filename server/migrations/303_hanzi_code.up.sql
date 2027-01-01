-- Once redeemed, a code stays spent even after a family is removed.
CREATE TABLE hanzi_code (
    code_hash text NOT NULL,
    batch text NOT NULL,
    workspace_id uuid,
    parent_user_id uuid,
    profile_id uuid,
    redeemed_at timestamptz,
    CHECK ((workspace_id IS NULL AND parent_user_id IS NULL AND profile_id IS NULL)
        OR (workspace_id IS NOT NULL AND parent_user_id IS NOT NULL AND profile_id IS NOT NULL AND redeemed_at IS NOT NULL))
);
