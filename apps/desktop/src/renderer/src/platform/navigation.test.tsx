import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import { useEffect } from "react";

// MUL-4741: the adapter mutates tab sessions in the REAL store (no router,
// no mocks needed for it anymore) — the Coordinator, not tested here, is
// what projects sessions into the single router. Overlay and auth stay
// mocked so we can spy on their entry points.

const overlay = vi.hoisted(() => ({
  overlay: null as null | { type: string },
  open: vi.fn(),
  close: vi.fn(),
}));

vi.mock("@/stores/window-overlay-store", () => ({
  useWindowOverlayStore: Object.assign(() => null, {
    getState: () => overlay,
  }),
}));

const auth = vi.hoisted(() => ({ logout: vi.fn() }));

vi.mock("@chimii/core/auth", () => ({
  useAuthStore: Object.assign(() => null, {
    getState: () => auth,
  }),
}));

import { DesktopNavigationProvider, routeContentLinkPath } from "./navigation";
import { useNavigation } from "@chimii/views/navigation";
import { useTabStore, getActiveTab } from "@/stores/tab-store";

beforeEach(() => {
  overlay.open.mockReset();
  overlay.close.mockReset();
  overlay.overlay = null;
  auth.logout.mockReset();
  useTabStore.getState().reset();
  useTabStore.getState().switchWorkspace("acme");
  // These adapter tests start on issues independently of the workspace default.
  useTabStore.getState().navigateActiveSession("/acme/hanzi", { replace: true });
  Object.defineProperty(window, "desktopAPI", {
    configurable: true,
    value: {
      runtimeConfig: { ok: true, config: { appUrl: "https://app.example" } },
    },
  });
});

function captureAdapter(onAdapter: (adapter: ReturnType<typeof useNavigation>) => void) {
  function Probe() {
    const nav = useNavigation();
    useEffect(() => {
      onAdapter(nav);
    }, [nav]);
    return null;
  }
  return Probe;
}

function renderProvider() {
  let adapter: ReturnType<typeof useNavigation> | null = null;
  const Probe = captureAdapter((a) => {
    adapter = a;
  });
  render(
    <DesktopNavigationProvider>
      <Probe />
    </DesktopNavigationProvider>,
  );
  return () => adapter!;
}

function acmeGroup() {
  return useTabStore.getState().byWorkspace.acme;
}

describe("openInNewTab", () => {
  it("opens a background tab (active tab unchanged) for a same-workspace path", () => {
    const getAdapter = renderProvider();
    const activeBefore = acmeGroup().activeTabId;

    getAdapter().openInNewTab!("/acme/circuit", "Agents");

    const group = acmeGroup();
    expect(group.tabs.map((t) => t.url)).toEqual(["/acme/hanzi", "/acme/circuit"]);
    expect(group.activeTabId).toBe(activeBefore);
  });

  it("activates the new tab when opts.activate is true (foreground)", () => {
    const getAdapter = renderProvider();

    getAdapter().openInNewTab!("/acme/circuit", "Agents", { activate: true });

    const group = acmeGroup();
    const agents = group.tabs.find((t) => t.url === "/acme/circuit")!;
    expect(group.activeTabId).toBe(agents.id);
  });

  it("delegates to switchWorkspace for a cross-workspace path", () => {
    const getAdapter = renderProvider();

    getAdapter().openInNewTab!("/butter/creations");

    const s = useTabStore.getState();
    expect(s.activeWorkspaceSlug).toBe("butter");
    expect(getActiveTab(s)?.url).toBe("/butter/creations");
    // acme's group is untouched.
    expect(s.byWorkspace.acme.tabs).toHaveLength(1);
  });
});

describe("push", () => {
  it("navigates the active session in-tab (url + virtual history)", () => {
    const getAdapter = renderProvider();

    getAdapter().push("/acme/creations?sort=name");

    const active = getActiveTab(useTabStore.getState())!;
    expect(active.url).toBe("/acme/creations?sort=name");
    expect(active.history).toEqual({
      stack: ["/acme/hanzi", "/acme/creations?sort=name"],
      index: 1,
    });
  });

  it("is a no-op when the target exactly matches the active session url", () => {
    const getAdapter = renderProvider();
    const before = acmeGroup();

    getAdapter().push("/acme/hanzi");

    expect(acmeGroup()).toBe(before);
  });

  it("switches workspace for a cross-workspace path", () => {
    const getAdapter = renderProvider();

    getAdapter().push("/butter/creations");

    const s = useTabStore.getState();
    expect(s.activeWorkspaceSlug).toBe("butter");
    expect(getActiveTab(s)?.url).toBe("/butter/creations");
  });

  it("logs out instead of navigating for /login", () => {
    const getAdapter = renderProvider();

    getAdapter().push("/login");

    expect(auth.logout).toHaveBeenCalledOnce();
    expect(getActiveTab(useTabStore.getState())?.url).toBe("/acme/hanzi");
  });

  it("routes transition paths to the window overlay without touching sessions", () => {
    const getAdapter = renderProvider();
    const before = acmeGroup();

    getAdapter().push("/workspaces/new");

    expect(overlay.open).toHaveBeenCalledWith({ type: "new-workspace" });
    expect(acmeGroup()).toBe(before);
  });
});

describe("push with pinned active tab", () => {
  function pinActive() {
    const store = useTabStore.getState();
    store.togglePin(acmeGroup().activeTabId);
  }

  it("redirects push to a new foreground tab when pathname differs", () => {
    pinActive();
    const getAdapter = renderProvider();
    const pinnedId = acmeGroup().activeTabId;

    getAdapter().push("/acme/creations");

    const group = acmeGroup();
    const pinned = group.tabs.find((t) => t.id === pinnedId)!;
    const projects = group.tabs.find((t) => t.url === "/acme/creations")!;
    // The pinned tab stays parked on its url; focus follows the new tab.
    expect(pinned.url).toBe("/acme/hanzi");
    expect(group.activeTabId).toBe(projects.id);
  });

  it("allows in-tab navigation when only search/hash changes (RFC §3 D2b)", () => {
    pinActive();
    const getAdapter = renderProvider();

    getAdapter().push("/acme/hanzi?filter=open");

    const group = acmeGroup();
    expect(group.tabs).toHaveLength(1); // no new tab
    expect(group.tabs[0].url).toBe("/acme/hanzi?filter=open");
  });

  it("leaves cross-workspace push to the workspace switcher (not pin)", () => {
    pinActive();
    const getAdapter = renderProvider();

    getAdapter().push("/butter/creations");

    expect(useTabStore.getState().activeWorkspaceSlug).toBe("butter");
    // No extra tab was opened in acme by the pin interception.
    expect(useTabStore.getState().byWorkspace.acme.tabs).toHaveLength(1);
  });
});

describe("back", () => {
  it("moves the session's virtual history backwards", () => {
    const getAdapter = renderProvider();
    getAdapter().push("/acme/creations");

    getAdapter().back!();

    const active = getActiveTab(useTabStore.getState())!;
    expect(active.url).toBe("/acme/hanzi");
    expect(active.history.index).toBe(0);
  });
});

// Consumed by `useBackOrReplace` — a page whose subject was deleted steps back
// only when this says there is somewhere to step back to.
describe("canGoBack", () => {
  it("is false on a tab sitting at the start of its history", () => {
    const getAdapter = renderProvider();

    expect(getActiveTab(useTabStore.getState())!.history.index).toBe(0);
    expect(getAdapter().canGoBack!()).toBe(false);
  });

  it("is true once the tab has navigated in place", () => {
    const getAdapter = renderProvider();

    getAdapter().push("/acme/creations");

    expect(getActiveTab(useTabStore.getState())!.history.index).toBe(1);
    expect(getAdapter().canGoBack!()).toBe(true);
  });

  it("is false again after stepping back to the start", () => {
    const getAdapter = renderProvider();
    getAdapter().push("/acme/creations");

    getAdapter().back!();

    expect(getAdapter().canGoBack!()).toBe(false);
  });

  it("is false for a freshly opened tab, which starts its own history", () => {
    const getAdapter = renderProvider();
    getAdapter().push("/acme/creations");

    getAdapter().openInNewTab!("/acme/circuit", "Agents", { activate: true });

    expect(getAdapter().canGoBack!()).toBe(false);
  });
});

describe("routeContentLinkPath (links inside content — MUL-5208)", () => {
  it("opens a same-workspace path in a foreground tab of its own", () => {
    routeContentLinkPath("/acme/hanzi/MUL-1");

    const group = useTabStore.getState().byWorkspace.acme;
    const opened = group.tabs.find((t) => t.url === "/acme/hanzi/MUL-1")!;
    expect(opened).toBeDefined();
    expect(group.activeTabId).toBe(opened.id);
  });

  it("switches workspace instead of opening the path under the active group", () => {
    routeContentLinkPath("/butter/hanzi/BUT-1");

    const state = useTabStore.getState();
    expect(state.activeWorkspaceSlug).toBe("butter");
    expect(
      state.byWorkspace.acme.tabs.some((t) => t.url === "/butter/hanzi/BUT-1"),
    ).toBe(false);
  });
});
