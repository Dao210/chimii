import { applications, appIds } from "./generated";
import type { WorkspaceApps, WorkspaceApp } from "../types/workspace";

export { applications, appIds };
export { creationSources } from "./generated";
export type Client = "web" | "desktop" | "mobile";
export const legacyApps: WorkspaceApps = {
  pinned_apps: ["build", "circuit"],
  default_app: "",
};
export const navigationKeys = [...appIds, "creations", "block"] as const;
export const isWorkspaceApp = (id: string): id is WorkspaceApp =>
  appIds.some((key) => key === id);

type Supported<A, C extends Client> = A extends {
  clients: readonly (infer K)[];
}
  ? C extends K
    ? A
    : never
  : never;
export function appsFor<C extends Client>(client: C) {
  return applications.filter(
    (app): app is Supported<(typeof applications)[number], C> =>
      app.clients.some((c) => c === client),
  );
}
// Only advertise entries compiled for this client. Servers also use this
// list to preserve settings for apps that an older editor cannot display.
function capabilities(client: Client) {
  return (
    "apps=" +
    appsFor(client)
      .map((app) => app.id)
      .join(",")
  );
}
export const appCapabilities = {
  desktop: capabilities("desktop"),
  web: capabilities("web"),
  mobile: capabilities("mobile"),
};

export function validHome(pinned: WorkspaceApp[], home: WorkspaceApp | "") {
  if (home && pinned.includes(home)) return home;
  return !home && legacyApps.pinned_apps.every((app) => pinned.includes(app))
    ? ""
    : (pinned[0] ?? "");
}

// Older clients must not lose the known entries when a new app is added.
export function readApps(
  input: { pinned_apps: string[]; default_app: string },
  client?: Client,
): WorkspaceApps | undefined {
  const supported = client ? appsFor(client).map((a) => a.id) : appIds;
  const pinned = [...new Set(input.pinned_apps.filter(isWorkspaceApp))].filter(
    (id) => supported.includes(id),
  );
  if (!pinned.length) return undefined;
  const home = input.default_app;
  if (isWorkspaceApp(home) && !input.pinned_apps.includes(home))
    return undefined;
  return {
    pinned_apps: pinned,
    default_app:
      home && !pinned.some((id) => id === home)
        ? pinned[0]!
        : validHome(pinned, isWorkspaceApp(home) ? home : ""),
  };
}
