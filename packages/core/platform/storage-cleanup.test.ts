import { describe, it, expect, vi, beforeEach } from "vitest";
import { clearWorkspaceStorage, clearRetiredStorage } from "./storage-cleanup";
import {
  registerDraftCleanup,
  __clearDraftCleanupRegistryForTest,
} from "../drafts/cleanup-registry";

beforeEach(() => {
  __clearDraftCleanupRegistryForTest();
});

describe("clearWorkspaceStorage", () => {
  it("removes all non-draft workspace-scoped keys for the given slug", () => {
    const adapter = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };

    clearWorkspaceStorage(adapter, "ws_123");

    expect(adapter.removeItem).toHaveBeenCalledWith(
      "chimii_issue_surface_views:ws_123",
    );
    expect(adapter.removeItem).toHaveBeenCalledWith(
      "chimii_issues_view:ws_123",
    );
    expect(adapter.removeItem).toHaveBeenCalledWith(
      "chimii_issues_scope:ws_123",
    );
    expect(adapter.removeItem).toHaveBeenCalledWith(
      "chimii_my_issues_view:ws_123",
    );
    expect(adapter.removeItem).toHaveBeenCalledWith(
      "chimii:chat:selectedAgentId:ws_123",
    );
    expect(adapter.removeItem).toHaveBeenCalledWith(
      "chimii:chat:selectedProjectId:ws_123",
    );
    expect(adapter.removeItem).toHaveBeenCalledWith(
      "chimii:chat:activeSessionId:ws_123",
    );
    expect(adapter.removeItem).toHaveBeenCalledWith(
      "chimii:chat:expanded:ws_123",
    );
    expect(adapter.removeItem).toHaveBeenCalledWith("chimii_navigation:ws_123");
    // 8 non-draft keys, and no registered drafts in this test.
    expect(adapter.removeItem).toHaveBeenCalledTimes(10);
  });

  it("also clears registered draft keys via the registry", () => {
    const adapter = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    registerDraftCleanup({
      storageKey: "chimii_test_draft",
      workspaceScoped: true,
      resetInMemory: vi.fn(),
    });
    registerDraftCleanup({
      storageKey: "chimii_test_global_draft",
      workspaceScoped: false,
      resetInMemory: vi.fn(),
    });

    clearWorkspaceStorage(adapter, "ws_123");

    expect(adapter.removeItem).toHaveBeenCalledWith("chimii_test_draft:ws_123");
    // Globally-namespaced draft keys are removed without the slug suffix.
    expect(adapter.removeItem).toHaveBeenCalledWith("chimii_test_global_draft");
    // 8 non-draft keys + 2 registered draft keys.
    expect(adapter.removeItem).toHaveBeenCalledTimes(12);
  });
});

it("erases only former collaboration data across families", () => {
  const values = new Map<string, string>(
    [
      "chimii:chat:drafts:past",
      "chimii_issue_draft:old",
      "chimii_recent_issues:u",
      "chimii_token",
      "chimii_feedback_draft:home",
      "chimii_hanzi:family",
      "other_project",
    ].map((k) => [k, "data"] as const),
  );
  const storage = {
    get length() {
      return values.size;
    },
    key: (i: number) => Array.from(values.keys())[i] ?? null,
    removeItem: (k: string) => values.delete(k),
  };
  clearRetiredStorage(storage);
  clearRetiredStorage(storage);
  expect([...values.keys()]).toEqual([
    "chimii_token",
    "chimii_feedback_draft:home",
    "chimii_hanzi:family",
    "other_project",
  ]);
});
