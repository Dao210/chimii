import type { StorageAdapter } from "../types/storage";
import { clearRegisteredWorkspaceDrafts } from "../drafts/cleanup-registry";

/**
 * Non-draft workspace-scoped keys (stored as `${key}:${slug}`).
 *
 * Draft stores no longer live here: they self-register via
 * `registerDraftCleanup` (see `drafts/cleanup-registry`) and are cleared by
 * `clearRegisteredWorkspaceDrafts` below. This list is only for the remaining
 * view/navigation keys that are not drafts.
 *
 * IMPORTANT: When adding a new non-draft workspace-scoped persist store, add
 * its key here; for draft stores, prefer `createDraftStore` (auto-registers)
 * or call `registerDraftCleanup` directly.
 */
const WORKSPACE_SCOPED_KEYS = [
  "chimii_issue_draft",
  "chimii_issue_surface_views",
  "chimii_issues_view",
  "chimii_issues_scope",
  "chimii_my_issues_view",
  "chimii:chat:selectedAgentId",
  "chimii:chat:selectedProjectId",
  "chimii:chat:activeSessionId",
  "chimii:chat:expanded",
  "chimii_navigation",
];

/** Remove all workspace-scoped storage entries for the given workspace slug. */
export function clearWorkspaceStorage(adapter: StorageAdapter, slug: string) {
  for (const key of WORKSPACE_SCOPED_KEYS) {
    adapter.removeItem(`${key}:${slug}`);
  }
  // Draft stores self-register their keys; clear them from the registry so a
  // new draft store can never be silently skipped by an out-of-date list.
  clearRegisteredWorkspaceDrafts(adapter, slug);
}

// Installed clients may still hold scoped drafts for families no longer in the list.
// Restrict the sweep to keys written by the retired features, including older versions.
const retiredKey =
  /^chimii(?::chat:|_(?:actor_issues_view|agents_view|comment_collapse|comment_composer|comment_drafts|issue_create_settings|issue_draft|issue_link|issue_surface_views|issues_scope|issues_view|keyboard_shortcuts|my_issues_view|project_draft|projects_view|recent_issues|runtime_custom_pricing|squads_view)(?::|$))/;
export function clearRetiredStorage(
  storage: Pick<Storage, "length" | "key" | "removeItem">,
) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (key && retiredKey.test(key)) storage.removeItem(key);
  }
}
