import type { Workspace, WorkspaceApp } from "../types/workspace";
import { paths, type WorkspacePaths } from "./paths";
import { applications, isWorkspaceApp, legacyApps } from "../registry";

export function defaultWorkspaceApp(
  workspace: Pick<Workspace, "app_config"> | undefined,
): WorkspaceApp | undefined {
  const config = workspace?.app_config;
  const id = config?.default_app;
  return id && isWorkspaceApp(id) && config?.pinned_apps?.includes(id)
    ? id
    : undefined;
}
export function workspaceEntry(
  workspace: Pick<Workspace, "slug" | "app_config">,
  legacy: "build" | "creations" = "creations",
) {
  const entry = defaultWorkspaceApp(workspace) ?? legacy;
  return paths.workspace(workspace.slug)[entry]();
}
export function appVisible(
  workspace: Pick<Workspace, "app_config"> | null | undefined,
  key: string,
) {
  const pinned = workspace?.app_config?.pinned_apps ?? legacyApps.pinned_apps;
  if (isWorkspaceApp(key)) return pinned.includes(key);
  if (key !== "creations" && key !== "block") return false;
  return applications.some(
    (a) => pinned.includes(a.id) && a.features.some((f) => f === key),
  );
}
export function childWorkspacePath(p: WorkspacePaths, pathname: string) {
  if (
    pathname === p.block() ||
    pathname === p.creations() ||
    pathname.startsWith(p.creations() + "/")
  )
    return true;
  return applications.some(({ id, childViews }) => {
    const root = p[id]();
    if (pathname !== root && !pathname.startsWith(root + "/")) return false;
    const view = pathname.slice(root.length + 1);
    return childViews.some((pattern) => pattern === "*" || pattern === view);
  });
}
export function hanziPath(slug: string) {
  return paths.workspace(slug).hanzi();
}
