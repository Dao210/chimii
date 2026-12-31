import { describe, expect, it } from "vitest";
import { readApps, appsFor, appCapabilities } from "../registry";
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

it("projects only supported apps without losing compatible pins", () => {
  expect(
    readApps(
      {
        pinned_apps: ["absent-app", "circuit", "circuit"],
        default_app: "absent-app",
      },
      "desktop",
    ),
  ).toEqual({ pinned_apps: ["circuit"], default_app: "circuit" });
  expect(
    readApps({ pinned_apps: ["absent-app"], default_app: "absent-app" }),
  ).toBeUndefined();
  expect(
    readApps({ pinned_apps: ["hanzi"], default_app: "build" }),
  ).toBeUndefined();
  for (const client of ["mobile", "desktop", "web"] as const) {
    expect(appCapabilities[client]).toBe(
      "apps=" +
        appsFor(client)
          .map(({ id }) => id)
          .join(","),
    );
    for (const { id } of appsFor(client))
      expect(paths.workspace("family")[id]()).toBe("/family/" + id);
  }
});
