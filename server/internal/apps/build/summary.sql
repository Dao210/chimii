    SELECT id, title, prompt, '{{kind}}'::text AS kind, created_at, current_step, progress_revision,
        (validation->>'step_count')::integer AS step_count, completed_at IS NOT NULL AS completed
    FROM build_creation b WHERE b.workspace_id = @workspace_id AND b.creator_user_id = @creator_user_id
        AND (sqlc.narg(child_profile_id)::uuid IS NULL OR b.child_profile_id = sqlc.narg(child_profile_id))
