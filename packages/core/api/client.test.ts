import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient, ApiError } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ApiClient Build Studio response schema", () => {
  const historicalCreation = {
    id: "creation-1",
    session_id: "session-1",
    title: "月球车",
    prompt: "会跑的月球车",
    archetype: "racer",
    recipe: {
      version: 1,
      archetype: "racer",
      title: "月球车",
      prompt: "会跑的月球车",
      palette: [4],
      features: ["rolling-base"],
      metadata: {},
    },
    build_plan: {
      version: 1,
      kit_id: "starter",
      catalog_version: "catalog-v1",
      module_library_version: "modules-v1",
      compiler_version: "compiler-v1",
      validator_version: "validator-v1",
      title: "月球车",
      prompt: "会跑的月球车",
      archetype: "racer",
      placements: [],
      connections: [],
      steps: [],
      parts: {},
      validation: {
        buildable: true,
        issues: null,
        part_count: 0,
        step_count: 0,
        used_parts: {},
      },
      inventory: {
        configured: false,
        catalog_version: "catalog-v1",
        revision: 0,
        items: null,
        content_hash: "inventory-hash",
      },
      content_hash: "plan-hash",
      generated_at: "2026-08-09T00:00:00Z",
    },
    validation: {
      buildable: true,
      issues: null,
      part_count: 0,
      step_count: 0,
      used_parts: {},
    },
    created_at: "2026-08-09T00:00:00Z",
  };

  it("parses catalog source metadata when provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        catalog_version: "catalog-v1",
        catalog_source: {
          release: "2026-05-29",
          archive_sha256: "6009f2e94204c4d3a63a4c812010b5c90bad8c5acb19b882c859fdac63734eae",
          source_url: "https://library.ldraw.org/library/updates/complete.zip",
        },
        parts: [],
        colors: [{ code: 4, name: "Red", hex: "#b40000" }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const catalog = await new ApiClient("https://api.example.test").getBuildCatalog();

    expect(catalog.catalog_source).toEqual({
      release: "2026-05-29",
      archive_sha256: "6009f2e94204c4d3a63a4c812010b5c90bad8c5acb19b882c859fdac63734eae",
      source_url: "https://library.ldraw.org/library/updates/complete.zip",
    });
  });

  it("keeps compatibility with legacy catalogs without catalog source", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        catalog_version: "catalog-v1",
        parts: [],
        colors: [{ code: 4, name: "Red", hex: "#b40000" }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(new ApiClient("https://api.example.test").getBuildCatalog()).resolves.toMatchObject({
      catalog_version: "catalog-v1",
    });
  });

  it("loads a filtered Starter Kit page through the schema boundary", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      kit_id: "chimii-starter-100",
      kit_version: 1,
      kit_name: "CHIMII Starter Kit 100",
      catalog_version: "catalog-v1",
      profile_total: 100,
      filtered_total: 27,
      categories: ["Bricks", "Plates"],
      parts: [{
        id: "brick-2x4", name: "Brick 2 x 4", category: "Bricks", popularity_rank: 17,
        certification_level: "certified", auto_build_eligible: true, inventory_eligible: true,
        geometry_profile: "stud_tube_rect", ldraw_id: "3001.dat", studs_x: 4, studs_z: 2,
        plates_y: 3, quantity: 18,
      }],
      next_cursor: "next-page",
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(new ApiClient("https://api.example.test").listBuildCatalogParts({
      query: "brick", capability: "auto_build", limit: 24,
    })).resolves.toMatchObject({ profile_total: 100, filtered_total: 27, next_cursor: "next-page" });
    expect(fetchMock.mock.calls[0]![0].toString()).toContain("query=brick&capability=auto_build&limit=24");
  });

  it("falls back safely when a Starter Kit page is malformed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      kit_id: "chimii-starter-100",
      kit_version: 1,
      kit_name: "Starter Kit",
      catalog_version: "catalog-v1",
      profile_total: 100,
      filtered_total: "100",
      categories: [],
      parts: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));

    await expect(new ApiClient("https://api.example.test").listBuildCatalogParts()).resolves.toMatchObject({
      kit_id: "", parts: [], filtered_total: 0,
    });
  });

  it("saves a versioned brick inventory", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        configured: true,
        catalog_version: "catalog-v1",
        revision: 4,
        items: [{ part_id: "brick-2x4", color: 4, quantity: 6 }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(new ApiClient("https://api.example.test").saveBrickInventory(3, [
      { part_id: "brick-2x4", color: 4, quantity: 6 },
    ])).resolves.toMatchObject({ configured: true, revision: 4 });
    expect(JSON.parse(fetchMock.mock.calls[0]![1]?.body as string)).toEqual({
      expected_revision: 3,
      items: [{ part_id: "brick-2x4", color: 4, quantity: 6 }],
    });
  });

  it("resets only the inventory revision the user saw", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        configured: false, catalog_version: "catalog-v1", revision: 8, items: [],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await new ApiClient("https://api.example.test").resetBrickInventory(7);

    expect(fetchMock.mock.calls[0]![0].toString()).toContain("/api/build/inventory?expected_revision=7");
    expect(fetchMock.mock.calls[0]![1]?.method).toBe("DELETE");
  });

  it("sends a stable client request id for idempotent session creation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), {
        status: 202,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await new ApiClient("https://api.example.test").createBuildSession(
      "会跑的月球车",
      "019fc501-46b3-7a22-ae7e-940f2b90678b",
    );

    expect(JSON.parse(fetchMock.mock.calls[0]![1]?.body as string)).toEqual({
      prompt: "会跑的月球车",
      client_request_id: "019fc501-46b3-7a22-ae7e-940f2b90678b",
    });
  });

  it("falls back safely when a build session is malformed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ id: "session-1", status: 42 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(
      new ApiClient("https://api.example.test").getBuildSession("session-1"),
    ).resolves.toMatchObject({ id: "", status: "failed" });
  });

  it("normalizes historical null collections in a creation detail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(historicalCreation), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const creation = await new ApiClient("https://api.example.test").getBuildCreation("creation-1");

    expect(creation.id).toBe("creation-1");
    expect(creation.validation.issues).toEqual([]);
    expect(creation.build_plan.validation.issues).toEqual([]);
    expect(creation.build_plan.inventory?.items).toEqual([]);
  });

  it("rejects a malformed creation detail instead of caching an empty success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ id: "creation-1", build_plan: "invalid" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(
      new ApiClient("https://api.example.test").getBuildCreation("creation-1"),
    ).rejects.toThrow("Invalid build creation response");
  });

  it("keeps historical creations with null collections in the creation list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ creations: [historicalCreation] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const result = await new ApiClient("https://api.example.test").listBuildCreations();

    expect(result.creations).toHaveLength(1);
    expect(result.creations[0]?.id).toBe("creation-1");
    expect(result.creations[0]?.validation.issues).toEqual([]);
  });

  it("falls back to an empty creation list for malformed geometry", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ creations: [{ id: "creation-1", build_plan: "invalid" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(
      new ApiClient("https://api.example.test").listBuildCreations(),
    ).resolves.toEqual({ creations: [] });
  });
});

describe("ApiClient", () => {
  it("preserves HTTP status on failed requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "workspace slug already exists" }), {
          status: 409,
          statusText: "Conflict",
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const client = new ApiClient("https://api.example.test");

    try {
      await client.createWorkspace({ name: "Test", slug: "test" });
      throw new Error("expected createWorkspace to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        message: "workspace slug already exists",
        status: 409,
        statusText: "Conflict",
      });
    }
  });

  it("emits X-Client-* headers when identity is configured", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new ApiClient("https://api.example.test", {
      identity: { platform: "desktop", version: "1.2.3", os: "macos" },
    });
    await client.listWorkspaces();

    const headers = fetchMock.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers["X-Client-Platform"]).toBe("desktop");
    expect(headers["X-Client-Version"]).toBe("1.2.3");
    expect(headers["X-Client-OS"]).toBe("macos");
  });

  it("omits X-Client-* headers when identity is not configured", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new ApiClient("https://api.example.test");
    await client.listWorkspaces();

    const headers = fetchMock.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers["X-Client-Platform"]).toBeUndefined();
    expect(headers["X-Client-Version"]).toBeUndefined();
    expect(headers["X-Client-OS"]).toBeUndefined();
  });

  it("posts feedback kind and parses the response through the schema", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "feedback-1", created_at: "2026-06-26T00:00:00Z" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new ApiClient("https://api.example.test");
    const response = await client.createFeedback({
      message: "Desktop route crashed",
      url: "app://desktop/acme/issues",
      workspace_id: "ws-1",
      kind: "bug",
    });

    expect(response).toEqual({
      id: "feedback-1",
      created_at: "2026-06-26T00:00:00Z",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/api/feedback",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          message: "Desktop route crashed",
          url: "app://desktop/acme/issues",
          workspace_id: "ws-1",
          kind: "bug",
        }),
      }),
    );
  });

  it("falls back to an empty feedback response when the server shape drifts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ id: 42, created_at: "2026-06-26T00:00:00Z" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const client = new ApiClient("https://api.example.test");
    await expect(client.createFeedback({ message: "hello" })).resolves.toEqual({
      id: "",
      created_at: "",
    });
  });

});
describe("catalog model assets", () => {
  it("loads binary assets with the API origin, authentication and workspace context", async () => {
    const { setCurrentWorkspace } = await import("../platform/workspace-storage");
    setCurrentWorkspace("scene-space", "scene-id");
    try {
      const fetcher = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
      vi.stubGlobal("fetch", fetcher);
      const client = new ApiClient("https://api.example.test");
      client.setToken("test-token");
      expect(new Uint8Array(await client.getBuildCatalogPart("catalog-1", "3008.dat"))).toEqual(new Uint8Array([1, 2, 3]));
      expect(fetcher).toHaveBeenCalledWith("https://api.example.test/api/build/catalog/catalog-1/parts/3008.dat", expect.objectContaining({ credentials: "include", headers: expect.objectContaining({ Authorization: "Bearer test-token", "X-Workspace-Slug": "scene-space" }) }));
    } finally { setCurrentWorkspace(null, null); }
  });
});
