import { BuildSessionSchema } from "@chimii/core/ai/schemas";
import { appCapabilities } from "@chimii/core/registry";
import { attachmentHeaders } from "@/lib/attachment-auth";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { BuildSummaryListSchema, type BuildSummary } from "@chimii/core/build/schemas";
import { CircuitListSchema, type CircuitList } from "@chimii/core/circuit/schemas";
import { BuildCatalogSchema, BuildCatalogPartPageSchema, BrickInventorySchema, BuildCreationSchema, BuildProgressSchema } from "@chimii/core/build/schemas";
import { CircuitKitsSchema, CircuitCatalogSchema, CircuitInventorySchema, CircuitCreationSchema, type CreateCircuitInput, type SaveCircuitInventoryInput, type CircuitProgressInput } from "@chimii/core/circuit/schemas";
import type { BrickInventoryItem } from "@chimii/core/build/types";
import { fromByteArray } from "base64-js";
/**
 * Mobile-owned fetch wrapper. Mirrors the surface area of
 * packages/core/api/client.ts that mobile actually uses, but lives in
 * apps/mobile/ so we control retry/timeout/error handling independently.
 *
 * Types are imported via `import type` from @chimii/core/types — zero
 * runtime coupling. Zod schemas + fallbacks are imported from
 * @chimii/core/api/schemas (pure data, on the mobile sharing whitelist).
 *
 * Design checklist (apps/mobile/CLAUDE.md "Lessons → ApiClient capability list"):
 *   1. Zod parseWithFallback for endpoints with schemas (drift defense)
 *   2. onUnauthorized callback on 401 (auto sign-out, avoids retry loops)
 *   3. X-Request-ID per request + structured logger (debug + tracing)
 *   4. Bearer auth + X-Workspace-Slug — NOT cookie auth (no CSRF, no credentials)
 */
import type { Attachment, UpdateMeRequest, User, Workspace } from "@chimii/core/types";

import { AppConfigSchema, CodeSentSchema, EMPTY_APP_CONFIG } from "@chimii/core/api/schemas";
import type { LoginContact } from "@chimii/core/auth/contact";
import type { AppConfigResponse } from "@chimii/core/api/schemas";
import { AttachmentSchema, EMPTY_USER, EMPTY_WORKSPACE_LIST, UserSchema, LoginResponseSchema, WorkspaceListSchema } from "./schemas";
import type { ZodType } from "zod";
import { getCurrentSlug } from "./workspace-store";
import { parseWithFallback } from "@/lib/parse-response";
import { createRequestId } from "@/lib/request-id";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

if (!API_URL) {
  throw new Error(
    "EXPO_PUBLIC_API_URL is not set. Add it to apps/mobile/.env.development.local " +
      "(see apps/mobile/.env.staging for an example).",
  );
}

export interface LoginResponse {
  token: string;
  user: User;
}

/** Mobile file payload for `uploadFile`. RN doesn't have a browser `File`
 *  object; the fetch `FormData` polyfill accepts `{ uri, name, type }`
 *  directly and streams from disk. expo-image-picker / expo-document-picker
 *  return assets that map straight onto this shape. */
export interface FileAsset {
  uri: string;
  name: string;
  type: string;
}

/** Web mirrors this from `packages/core/constants/upload.ts`. Mobile keeps
 *  its own copy per the `mirror, don't import` rule in apps/mobile/CLAUDE.md. */
const MAX_FILE_SIZE = 100 * 1024 * 1024;

/** Hard ceiling for every HTTP request. Mobile-specific because iOS may
 *  suspend a backgrounded network task without ever resolving/rejecting
 *  the JS-side fetch promise (facebook/react-native#35384). Without this
 *  timeout, a refetch fired after returning to foreground can leave the
 *  query stuck in `isRefetching` state forever (visible as the
 *  pull-to-refresh spinner never going away). 30s is generous for any
 *  reasonable Chimii payload size on cellular. */
const FETCH_TIMEOUT_MS = 30_000;

export class ApiError extends Error {
  readonly status: number;
  readonly body?: unknown;
  constructor(message: string, status: number, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export interface ApiClientOptions {
  /** Called once when the server returns 401. The platform layer wires this
   *  to clear the token + navigate to /login so a stale token doesn't keep
   *  every subsequent request looping on 401. */
  onUnauthorized?: () => void;
}

class ApiClient {
  private token: string | null = null;
  private options: ApiClientOptions = {};

  async listBuildSummaries(opts?: { signal?: AbortSignal }) {
    const result = await this.fetchValidated<{ creations: BuildSummary[] } | null>(
      "/api/build/creations?view=summary", BuildSummaryListSchema, null, opts,
    );
    if (!result) throw new Error("Could not read creations");
    return result;
  }

  async listCircuitCreations(opts?: { signal?: AbortSignal }) {
    const result = await this.fetchValidated<CircuitList | null>(
      "/api/circuit/creations", CircuitListSchema, null, opts,
    );
    if (!result) throw new Error("Could not read circuits");
    return result;
  }

  attachmentHeaders(uri: string) {
    return attachmentHeaders(uri, API_URL ?? "", this.token, getCurrentSlug());
  }

  // Creation records fail closed: an invalid response is never an empty success.
  private async makerRequest<T>(path: string, schema: ZodType<T>, init: RequestInit = {}): Promise<T> {
    const raw = await this.fetch<unknown>(path, { ...init, signal: init.signal ?? undefined });
    const value = parseWithFallback<T | null>(raw, schema, null, { endpoint: path });
    if (value === null) throw new Error("作品数据不完整，请刷新后重试");
    return value;
  }

  buildCatalog(opts?: { signal?: AbortSignal }) { return this.makerRequest("/api/build/catalog", BuildCatalogSchema, opts); }
  buildParts(query: string, cursor: string, opts?: { signal?: AbortSignal }) {
    return this.makerRequest(`/api/build/catalog/parts?capability=inventory&limit=40&query=${encodeURIComponent(query)}&cursor=${encodeURIComponent(cursor)}`, BuildCatalogPartPageSchema, opts);
  }
  brickInventory(opts?: { signal?: AbortSignal }) { return this.makerRequest("/api/build/inventory", BrickInventorySchema, opts); }
  saveBrickInventory(input: { expected_revision: number; items: BrickInventoryItem[] }) {
    return this.makerRequest("/api/build/inventory", BrickInventorySchema, { method: "PUT", body: JSON.stringify(input) });
  }
  createBuild(input: { prompt: string; client_request_id: string }) {
    return this.makerRequest("/api/build/sessions", BuildSessionSchema, { method: "POST", body: JSON.stringify(input) });
  }
  buildSession(id: string, opts?: { signal?: AbortSignal }) { return this.makerRequest(`/api/build/sessions/${encodeURIComponent(id)}`, BuildSessionSchema, opts); }
  answerBuild(id: string, input: { answers: Record<string, string>; revision: number }) {
    return this.makerRequest(`/api/build/sessions/${encodeURIComponent(id)}/answers`, BuildSessionSchema, { method: "POST", body: JSON.stringify(input) });
  }
  cancelBuild(id: string, revision: number) {
    return this.makerRequest(`/api/build/sessions/${encodeURIComponent(id)}/cancel`, BuildSessionSchema, { method: "POST", body: JSON.stringify({ revision }) });
  }
  buildCreation(id: string, opts?: { signal?: AbortSignal }) { return this.makerRequest(`/api/build/creations/${encodeURIComponent(id)}`, BuildCreationSchema, opts); }
  buildProgress(id: string, opts?: { signal?: AbortSignal }) { return this.makerRequest(`/api/build/creations/${encodeURIComponent(id)}/progress`, BuildProgressSchema, opts); }
  saveBuildProgress(id: string, input: { current_step: number; expected_revision: number; completed?: boolean }) {
    return this.makerRequest(`/api/build/creations/${encodeURIComponent(id)}/progress`, BuildProgressSchema, { method: "PUT", body: JSON.stringify(input) });
  }
  async buildPartAsset(version: string, id: string, opts?: { signal?: AbortSignal }) {
    const bytes = await this.fetch<ArrayBuffer>(`/api/build/catalog/${encodeURIComponent(version)}/parts/${encodeURIComponent(id)}`, opts, res => res.arrayBuffer());
    if (bytes.byteLength < 12 || bytes.byteLength > 8 * 1024 * 1024 || new DataView(bytes).getUint32(0, true) !== 0x46546c67) throw new Error("无法读取零件模型");
    return fromByteArray(new Uint8Array(bytes));
  }
  circuitKits(opts?: { signal?: AbortSignal }) { return this.makerRequest("/api/circuit/kits", CircuitKitsSchema, opts); }
  circuitCatalog(kit: string, opts?: { signal?: AbortSignal }) { return this.makerRequest(`/api/circuit/catalog?kit_id=${encodeURIComponent(kit)}`, CircuitCatalogSchema, opts); }
  circuitInventory(kit: string, opts?: { signal?: AbortSignal }) { return this.makerRequest(`/api/circuit/inventory/${encodeURIComponent(kit)}`, CircuitInventorySchema, opts); }
  saveCircuitInventory(kit: string, input: SaveCircuitInventoryInput) {
    return this.makerRequest(`/api/circuit/inventory/${encodeURIComponent(kit)}`, CircuitInventorySchema, { method: "PUT", body: JSON.stringify(input) });
  }
  createCircuit(input: CreateCircuitInput) { return this.makerRequest("/api/circuit/creations", CircuitCreationSchema, { method: "POST", body: JSON.stringify(input) }); }
  circuitCreation(id: string, opts?: { signal?: AbortSignal }) { return this.makerRequest(`/api/circuit/creations/${encodeURIComponent(id)}`, CircuitCreationSchema, opts); }
  saveCircuitProgress(id: string, input: CircuitProgressInput) {
    return this.makerRequest(`/api/circuit/creations/${encodeURIComponent(id)}/progress`, CircuitCreationSchema, { method: "PUT", body: JSON.stringify(input) });
  }

  setToken(token: string | null) {
    this.token = token;
  }

  setOptions(options: ApiClientOptions) {
    this.options = { ...this.options, ...options };
  }

  private async fetch<T>(
    path: string,
    init: RequestInit & { signal?: AbortSignal } = {},
    read?: (response: Response) => Promise<T>,
  ): Promise<T> {
    const rid = createRequestId();
    const start = Date.now();
    const method = init.method ?? "GET";

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Client-Platform": "mobile",
      "X-Client-Capabilities": appCapabilities.mobile,
      "X-Client-OS": Platform.OS,
      "X-Client-Version": Constants.expoConfig?.version ?? "0.1.0",
      "X-Request-ID": rid,
      ...((init.headers as Record<string, string>) ?? {}),
    };
    if (this.token) {
      headers["Authorization"] = `Bearer ${this.token}`;
    }
    // Backend middleware (server/internal/middleware/workspace.go) resolves
    // slug → ws UUID and gates membership. Mirrors packages/core/api/client.ts.
    const slug = getCurrentSlug();
    if (slug && !headers["X-Workspace-Slug"]) {
      headers["X-Workspace-Slug"] = slug;
    }

    // Timeout + caller-signal forwarding.
    //
    // Hermes does NOT support AbortSignal.timeout() or AbortSignal.any() —
    // see facebook/react-native#42042 and livekit#4014. So we manually
    // compose a single controller that aborts on:
    //   (a) caller-side signal (TQ cancelling a stale/inactive query, etc),
    //   (b) 30s timeout (defends against iOS suspending the network task
    //       silently during background — fetch() then never resolves;
    //       facebook/react-native#35384). Without this, a refetch
    //       triggered by WS reconnect can leave the FlatList pull-to-refresh
    //       spinner stuck on the screen indefinitely.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort(new Error(`request timed out after ${FETCH_TIMEOUT_MS}ms`));
    }, FETCH_TIMEOUT_MS);
    const callerSignal = init.signal;
    const onCallerAbort = () => controller.abort(callerSignal?.reason);
    if (callerSignal) {
      if (callerSignal.aborted) controller.abort(callerSignal.reason);
      else callerSignal.addEventListener("abort", onCallerAbort);
    }

    console.log(`[api] → ${method} ${path}`, { rid });

    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, {
        ...init,
        signal: controller.signal,
        headers,
      });
    } catch (err) {
      clearTimeout(timeoutId);
      callerSignal?.removeEventListener("abort", onCallerAbort);
      // Re-throw with a clearer message if this was our own timeout abort.
      if (
        err instanceof Error &&
        err.name === "AbortError" &&
        !callerSignal?.aborted
      ) {
        const duration = Date.now() - start;
        console.warn(`[api] ← TIMEOUT ${path}`, {
          rid,
          duration: `${duration}ms`,
        });
        throw new ApiError(
          `Request timed out after ${FETCH_TIMEOUT_MS}ms`,
          0,
          undefined,
        );
      }
      throw err;
    }
    try {
    const duration = Date.now() - start;

    if (!res.ok) {
      // 401 sign-out hook: invoke once, let the platform layer (auth-store)
      // clear the token + navigate. Subsequent requests in flight will also
      // 401 and re-enter here, so the callback must be idempotent.
      if (res.status === 401) {
        this.options.onUnauthorized?.();
      }

      let body: unknown;
      try {
        body = await res.json();
      } catch {
        body = undefined;
      }
      const message =
        (body && typeof body === "object" && "message" in body
          ? String((body as { message: unknown }).message)
          : null) ?? `${res.status} ${res.statusText}`;

      const level = res.status === 404 ? "warn" : "error";
      console[level](`[api] ← ${res.status} ${path}`, {
        rid,
        duration: `${duration}ms`,
        error: message,
      });

      throw new ApiError(message, res.status, body);
    }

    console.log(`[api] ← ${res.status} ${path}`, {
      rid,
      duration: `${duration}ms`,
    });

    if (res.status === 204) return undefined as T;
    return read ? await read(res) : (await res.json()) as T;
    } finally {
      clearTimeout(timeoutId);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    }
  }

  /**
   * Read-side helper: GET + zod parse + fallback in one call. Collapses
   * the boilerplate that every list/detail endpoint repeats:
   *
   *   const raw = await this.fetch<unknown>(path, { signal: opts?.signal });
   *   return parseWithFallback(raw, Schema, FALLBACK, { endpoint: "name" });
   *
   * Always uses GET (no method arg) — write endpoints that need parsing
   * still go through `this.fetch` + `parseWithFallback` directly because
   * they carry a body and care about method semantics. Use
   * `fetchValidatedWith` for those (PATCH / PUT / POST).
   *
   * The `endpoint` label defaults to the request path — override only when
   * the path has dynamic segments and you want stable telemetry labels.
   */
  private async fetchValidated<T>(
    path: string,
    schema: ZodType,
    fallback: T,
    opts?: { signal?: AbortSignal; endpoint?: string },
  ): Promise<T> {
    const raw = await this.fetch<unknown>(path, { signal: opts?.signal });
    return parseWithFallback(raw, schema, fallback, {
      endpoint: opts?.endpoint ?? path,
    });
  }

  /** Same as fetchValidated but supports any HTTP method + body. Used by
   *  PATCH/PUT/POST endpoints whose response we still want to validate
   *  (e.g. updateMe returns User, updateNotificationPreferences returns
   *  NotificationPreferenceResponse). */
  private async fetchValidatedWith<T>(
    path: string,
    schema: ZodType,
    fallback: T,
    init: RequestInit,
    opts?: { signal?: AbortSignal; endpoint?: string },
  ): Promise<T> {
    // `opts.signal` wins if both are passed, but absent opts.signal does
    // NOT clear init.signal — important because forgetting `?? init.signal`
    // would silently strip a caller's abort signal when they used the
    // RequestInit shape but no opts.
    const raw = await this.fetch<unknown>(path, {
      ...init,
      signal: opts?.signal ?? init.signal ?? undefined,
    });
    return parseWithFallback(raw, schema, fallback, {
      endpoint: opts?.endpoint ?? `${init.method ?? "GET"} ${path}`,
    });
  }

  // --- Auth ---
  async sendCode(contact: LoginContact): Promise<void> {
    const sent = await this.fetchValidatedWith<{ message: string } | null>(
      "/auth/send-code", CodeSentSchema, null,
      { method: "POST", body: JSON.stringify(contact) },
    );
    if (!sent) throw new ApiError("Invalid send-code response", 0);
  }

  async verifyCode(contact: LoginContact, code: string): Promise<LoginResponse> {
    const login = await this.fetchValidatedWith<LoginResponse | null>(
      "/auth/verify-code", LoginResponseSchema, null,
      { method: "POST", body: JSON.stringify({ ...contact, code }) },
    );
    if (!login) throw new ApiError("Invalid verification response", 0);
    return login;
  }

  async getMe(opts?: { signal?: AbortSignal }): Promise<User> {
    const user = await this.fetchValidated(
      "/api/me",
      UserSchema,
      EMPTY_USER,
      { ...opts, endpoint: "getMe" },
    );
    if (!user.id) throw new ApiError("Account response invalid", 0);
    return user;
  }

  async getConfig(opts?: { signal?: AbortSignal }): Promise<AppConfigResponse> {
    return this.fetchValidated<AppConfigResponse>(
      "/api/config",
      AppConfigSchema,
      EMPTY_APP_CONFIG,
      { ...opts, endpoint: "getConfig" },
    );
  }

  // PATCH /api/me — name, avatar_url, language. Server returns the updated
  // user; we parse so a partial drift doesn't bleed into the auth store.
  async updateMe(data: UpdateMeRequest): Promise<User> {
    return this.fetchValidatedWith(
      "/api/me",
      UserSchema,
      EMPTY_USER,
      { method: "PATCH", body: JSON.stringify(data) },
      { endpoint: "updateMe" },
    );
  }

  // --- Notification preferences ---
  // --- Workspaces ---
  async listWorkspaces(opts?: {
    signal?: AbortSignal;
  }): Promise<Workspace[]> {
    const raw = await this.fetch<unknown>("/api/workspaces", {
      signal: opts?.signal,
    });
    return parseWithFallback(raw, WorkspaceListSchema, EMPTY_WORKSPACE_LIST, {
      endpoint: "listWorkspaces",
    });
  }

  async uploadFile(
    asset: FileAsset,
  ): Promise<Attachment> {
    const rid = createRequestId();
    const start = Date.now();
    const path = "/api/upload-file";

    const headers: Record<string, string> = {
      // No Content-Type — let fetch set the multipart boundary.
      "X-Client-Platform": "mobile",
      "X-Client-Capabilities": appCapabilities.mobile,
      "X-Client-OS": Platform.OS,
      "X-Client-Version": Constants.expoConfig?.version ?? "0.1.0",
      "X-Request-ID": rid,
    };
    if (this.token) headers["Authorization"] = `Bearer ${this.token}`;
    const slug = getCurrentSlug();
    if (slug) headers["X-Workspace-Slug"] = slug;

    const formData = new FormData();
    // RN's FormData accepts `{ uri, name, type }` as the file value.
    // `as never` quiets TS (the global FormData type expects `Blob | string`).
    formData.append(
      "file",
      { uri: asset.uri, name: asset.name, type: asset.type } as never,
    );

    console.log(`[api] → POST ${path}`, { rid, filename: asset.name });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);
    let res: Response;
    try {
      res = await fetch(`${API_URL}${path}`, {
        method: "POST", headers, body: formData, signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    const duration = Date.now() - start;

    if (!res.ok) {
      if (res.status === 401) this.options.onUnauthorized?.();
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        body = undefined;
      }
      const message =
        (body && typeof body === "object" && "message" in body
          ? String((body as { message: unknown }).message)
          : null) ?? `Upload failed: ${res.status}`;
      console.error(`[api] ← ${res.status} ${path}`, {
        rid,
        duration: `${duration}ms`,
        error: message,
      });
      throw new ApiError(message, res.status, body);
    }

    console.log(`[api] ← ${res.status} ${path}`, {
      rid,
      duration: `${duration}ms`,
    });

    // Strict validation: parseWithFallback's silent-fallback pattern doesn't
    // fit here — an attachment without a `url` would be inserted into the
    // user's text as `![](undefined)`. Throw on shape mismatch so the
    // caller's Alert path fires instead of letting a broken link land in
    // the editor.
    const json: unknown = await res.json();
    const parsed = AttachmentSchema.safeParse(json);
    if (!parsed.success) {
      console.error(`[api] ← shape mismatch ${path}`, {
        rid,
        error: parsed.error.message,
      });
      throw new ApiError("Upload response invalid", res.status, json);
    }
    return parsed.data;
  }
}

export { MAX_FILE_SIZE };

export const api = new ApiClient();
