import type { Workspace, WorkspaceApp } from "../types/workspace";
import { paths, type WorkspacePaths } from "./paths";

export function defaultWorkspaceApp(
  workspace: Pick<Workspace, "app_config"> | undefined,
): WorkspaceApp | undefined {
  const config = workspace?.app_config;
  const id = config?.default_app;
  return id &&
    (id === "hanzi" || id === "build" || id === "circuit") &&
    config?.pinned_apps?.includes(id)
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
  const pinned: WorkspaceApp[] = workspace?.app_config?.pinned_apps ?? [
    "build",
    "circuit",
  ];
  switch (key) {
    case "hanzi":
    case "build":
    case "circuit":
      return pinned.includes(key);
    case "creations":
      return pinned.includes("build") || pinned.includes("circuit");
    case "block":
      return pinned.includes("build");
    default:
      return false;
  }
}

export function childWorkspacePath(p: WorkspacePaths, pathname: string) {
  const root = p.hanzi();
  const view = pathname.slice(root.length + 1);
  if (
    pathname === root ||
    (pathname.startsWith(root + "/") &&
      ["", "match", "animate", "review", "records", "print"].includes(view))
  )
    return true;
  return (
    pathname === p.build() ||
    pathname === p.block() ||
    [p.creations(), p.circuit()].some(
      (href) => pathname === href || pathname.startsWith(href + "/"),
    )
  );
}

export function hanziPath(slug: string) {
  return paths.workspace(slug).hanzi();
}
