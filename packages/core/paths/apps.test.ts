import { describe, expect, it } from "vitest";
import { paths } from "./paths";
import { childWorkspacePath, workspaceEntry, appVisible } from "./apps";
import type { Workspace } from "../types/workspace";

describe("workspace apps", () => {
  it("preserves both legacy landings without adding the new app", () => {
    const old = { slug: "old", app_config: undefined };
    expect(workspaceEntry(old)).toBe("/old/creations");
    expect(workspaceEntry(old, "build")).toBe("/old/build");
    expect(appVisible(old, "hanzi")).toBe(false);
  });
  it("keeps the editor outside the child routes", () => {
    const p = paths.workspace("home");
    expect(childWorkspacePath(p, p.hanzi() + "/records")).toBe(true);
    expect(childWorkspacePath(p, p.hanzi() + "/parent")).toBe(false);
    expect(childWorkspacePath(p, p.hanzi() + "-other")).toBe(false);
  });
  it("starts the pinned app and hides building tools", () => {
    const ws: Pick<Workspace, "slug" | "app_config"> = {
      slug: "newer",
      app_config: { pinned_apps: ["hanzi"], default_app: "hanzi" },
    };
    expect(workspaceEntry(ws)).toBe("/newer/hanzi");
    expect(appVisible(ws, "hanzi")).toBe(true);
    expect(appVisible(ws, "block")).toBe(false);
    expect(appVisible(ws, "creations")).toBe(false);
  });
});
