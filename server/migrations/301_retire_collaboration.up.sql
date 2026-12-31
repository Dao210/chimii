-- chimii:transaction
-- Irreversible retirement. Stop workers before applying. No dependency cascade.
-- Keep family, learning, creation, feedback, sales and billing data intact.
SET LOCAL lock_timeout = '10s';
UPDATE "user" SET onboarding_questionnaire = onboarding_questionnaire
    - ARRAY['role','role_skipped','role_other','use_case','use_case_skipped','use_case_other']
WHERE jsonb_typeof(onboarding_questionnaire)='object'
  AND onboarding_questionnaire ?| ARRAY['role','role_skipped','role_other','use_case','use_case_skipped','use_case_other'];
DELETE FROM attachment
WHERE issue_id IS NOT NULL OR comment_id IS NOT NULL OR task_id IS NOT NULL
   OR chat_session_id IS NOT NULL OR chat_message_id IS NOT NULL OR uploader_type = 'agent';
ALTER TABLE attachment DROP COLUMN issue_id, DROP COLUMN comment_id,
    DROP COLUMN chat_session_id, DROP COLUMN chat_message_id, DROP COLUMN task_id;
ALTER TABLE workspace DROP COLUMN repos, DROP COLUMN issue_prefix, DROP COLUMN issue_counter,
    DROP COLUMN attribution_fail_closed;
ALTER TABLE client_usage_daily DROP COLUMN runtime_probed_at, DROP COLUMN probe_result,
    DROP COLUMN runtime_count, DROP COLUMN provider_summary, DROP COLUMN online_count, DROP COLUMN offline_count;
ALTER TABLE "user" DROP COLUMN starter_content_state, DROP COLUMN cloud_waitlist_reason, DROP COLUMN cloud_waitlist_email;
DELETE FROM sys_cron_executions WHERE job_name IN ('rollup_task_usage_hourly','autopilot_schedule_dispatch');

DROP TABLE
    activity_log,
    agent,
    agent_invocation_target,
    agent_runtime,
    agent_skill,
    agent_task_queue,
    agent_to_label,
    autopilot,
    autopilot_collaborator,
    autopilot_rule_version,
    autopilot_run,
    autopilot_subscriber,
    autopilot_trigger,
    channel_binding_token,
    channel_chat_session_binding,
    channel_inbound_audit,
    channel_inbound_message_dedup,
    channel_installation,
    channel_media_pending_object,
    channel_outbound_card_message,
    channel_user_binding,
    chat_draft_restore,
    chat_message,
    chat_pinned_agent,
    chat_session,
    cloud_runtime_session,
    cloud_runtime_session_message,
    comment,
    comment_reaction,
    daemon_connection,
    daemon_token,
    github_installation,
    github_pending_check_suite,
    github_pending_installation,
    github_pull_request,
    github_pull_request_check_run,
    github_pull_request_check_suite,
    inbox_item,
    issue,
    issue_dependency,
    issue_label,
    issue_property,
    issue_pull_request,
    issue_reaction,
    issue_subscriber,
    issue_to_label,
    issue_vcs_pull_request,
    lark_binding_token,
    lark_chat_session_binding,
    lark_inbound_audit,
    lark_inbound_message_dedup,
    lark_installation,
    lark_outbound_card_message,
    lark_user_binding,
    notification_preference,
    personal_access_token,
    pinned_item,
    project,
    project_resource,
    runtime_profile,
    skill,
    skill_file,
    skill_to_label,
    squad,
    squad_member,
    task_message,
    task_token,
    task_usage,
    task_usage_hourly,
    task_usage_hourly_dirty,
    task_usage_hourly_rollup_state,
    user_composio_connection,
    vcs_commit_status,
    vcs_connection,
    vcs_pull_request,
    webhook_delivery;
DROP FUNCTION IF EXISTS rollup_task_usage_hourly(), rollup_task_usage_hourly_window(timestamptz, timestamptz),
    task_usage_hour_bucket(timestamptz), enqueue_task_usage_hourly_dirty_for_atq(),
    enqueue_task_usage_hourly_dirty_for_issue_delete(), enqueue_task_usage_hourly_dirty_for_issue_project(),
    enqueue_task_usage_hourly_dirty_for_tu(), prune_task_usage_hourly_dirty(interval),
    task_usage_hourly_rollup_lag_seconds(), clear_runtime_mcp_overlay_on_terminal_state();
