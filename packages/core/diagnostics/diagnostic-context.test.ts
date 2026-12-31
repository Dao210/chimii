import { afterEach, describe, expect, it } from "vitest";

import {
  bucketDiagnosticPath,
  getDiagnosticRoute,
  resetDiagnosticContext,
  setDiagnosticRoute,
} from "./diagnostic-context";
import { paths } from "../paths";

afterEach(() => {
  resetDiagnosticContext();
});

describe("diagnostic route", () => {
  it("holds the published route", () => {
    setDiagnosticRoute("/:slug/creations");
    expect(getDiagnosticRoute()).toBe("/:slug/creations");
  });

  it("treats empty and whitespace values as absent", () => {
    setDiagnosticRoute("   ");
    expect(getDiagnosticRoute()).toBeNull();
  });

  it("clears on null, so a window that leaves a route stops claiming it", () => {
    setDiagnosticRoute("/:slug/creations");
    setDiagnosticRoute(null);
    expect(getDiagnosticRoute()).toBeNull();
  });
});

describe("bucketDiagnosticPath", () => {
  it("replaces the workspace slug", () => {
    expect(bucketDiagnosticPath("/acme/creations")).toBe("/:slug/creations");
  });

  it("redacts arbitrary creation ids and keeps known learning routes", () => {
    expect(bucketDiagnosticPath("/acme/circuit/a%2Fb")).toBe("/:slug/circuit/:id");
    expect(bucketDiagnosticPath("/acme/creations/my%20work")).toBe("/:slug/creations/:id");
    expect(bucketDiagnosticPath("/acme/hanzi/records")).toBe("/:slug/hanzi/records");
    expect(bucketDiagnosticPath("/acme/hanzi/private-name")).toBe("/:slug/hanzi/*");
  });

  it("recognizes Build Studio routes without exposing creation ids", () => {
    expect(bucketDiagnosticPath("/acme/build")).toBe("/:slug/build");
    expect(bucketDiagnosticPath("/acme/block")).toBe("/:slug/block");
    expect(bucketDiagnosticPath("/acme/creations/creation-7")).toBe("/:slug/creations/:id");
  });

  it("keeps pre-workspace routes intact", () => {
    expect(bucketDiagnosticPath("/login")).toBe("/login");
    expect(bucketDiagnosticPath("/workspaces/new")).toBe("/workspaces/new");
    expect(bucketDiagnosticPath("/invitations")).toBe("/invitations");
    expect(bucketDiagnosticPath("/auth/callback")).toBe("/auth/callback");
  });

  it("templates the invitation id", () => {
    expect(bucketDiagnosticPath("/invite/8db920bc-f982-4d38-95f3-56ec43cbefa8")).toBe(
      "/invite/:id",
    );
    expect(bucketDiagnosticPath("/invite/plain-token")).toBe("/invite/:id");
  });

  it("drops query string and hash — they can carry resource ids", () => {
    expect(bucketDiagnosticPath("/acme/creations?issue=MUL-1#comment-3")).toBe(
      "/:slug/creations",
    );
  });

  it("normalizes the root and a bare workspace path", () => {
    expect(bucketDiagnosticPath("/")).toBe("/");
    expect(bucketDiagnosticPath("/acme")).toBe("/:slug");
  });

  // A route we do not know is exactly the case where an id cannot be told from
  // a page name, so nothing from it travels.
  it("masks an unknown route instead of passing segments through", () => {
    expect(bucketDiagnosticPath("/acme/creations/MUL-1/secret-tab")).toBe(
      "/:slug/creations/*",
    );
    expect(bucketDiagnosticPath("/acme/not-a-section/raw-value")).toBe("/:slug/*");
    expect(bucketDiagnosticPath("/login/raw-value")).toBe("/login/*");
  });
});

// Bucketing is only safe while it knows every route. This walks the real path
// builders rather than a copy of them, so adding a route to paths.ts without
// adding it here fails CI instead of shipping a raw id.
describe("route coverage stays in step with paths.ts", () => {
  const SLUG = "workspace-slug-value";
  const RAW_ID = "raw-identifier-value";
  const RAW_SECOND_ID = "second-raw-identifier-value";

  function buildAll(): string[] {
    const scoped = paths.workspace(SLUG) as Record<string, (...args: string[]) => string>;
    const global = {
      login: paths.login,
      newWorkspace: paths.newWorkspace,
      invite: paths.invite,
      invitations: paths.invitations,
      onboarding: paths.onboarding,
      authCallback: paths.authCallback,
      root: paths.root,
    } as Record<string, (...args: string[]) => string>;

    return [...Object.values(scoped), ...Object.values(global)].map((build) =>
      build(RAW_ID, RAW_SECOND_ID),
    );
  }

  it("never lets a slug or an id through, for any builder", () => {
    for (const built of buildAll()) {
      const bucketed = bucketDiagnosticPath(built);
      expect(bucketed, `leaked from ${built}`).not.toContain(SLUG);
      expect(bucketed, `leaked from ${built}`).not.toContain(RAW_ID);
      expect(bucketed, `leaked from ${built}`).not.toContain(RAW_SECOND_ID);
    }
  });

  it("recognizes every builder — no builder falls back to the mask", () => {
    for (const built of buildAll()) {
      expect(bucketDiagnosticPath(built), `unrecognized: ${built}`).not.toContain("*");
    }
  });
});
