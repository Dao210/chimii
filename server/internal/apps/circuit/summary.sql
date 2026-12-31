    SELECT id, document->>'title' AS title, document->>'prompt' AS prompt, '{{kind}}'::text AS kind, created_at,
        current_step, progress_revision, jsonb_array_length(document->'project'->'steps') AS step_count, observation = 'worked' AS completed
    FROM circuit_creation c WHERE c.workspace_id = @workspace_id AND c.creator_user_id = @creator_user_id
        AND actor_key = @actor_key
