import type { LoginContact } from "../auth/contact";
import { readHanziAccess, readLibrary, readProgress, type Command, type LibraryEdit } from "../hanzi/schemas";
import { parseWorkspace, parseWorkspaceList } from "../workspace/schema";
import { CircuitCatalogSchema, CircuitCreationSchema, CircuitListSchema, CircuitKitsSchema, CircuitInventorySchema, CircuitTrialSchema, CircuitTrialsSchema, parseCircuit, type CreateCircuitInput, type CircuitProgressInput, type SaveCircuitInventoryInput, type CircuitTrialInput } from "../circuit/schemas";
import type { UpdateMeRequest, CreateMemberRequest, UpdateMemberRequest, Workspace, MemberWithUser, User, Attachment, Invitation } from "../types";
import type { OnboardingCompletionPath } from "../onboarding/types";
import type {
  BrickInventory,
  BrickInventoryItem,
  BuildCatalog,
  BuildCatalogPartFilters,
  BuildCatalogPartPage,
  LDrawCatalogSyncStatus,
  BuildCreation,
  BuildCreationList,
} from "../build/types";
import type { ChildMode, ChildProfile, ChildProfileList, EnterChildModeResponse, ExitChildModeResponse } from "../child-mode/types";
import {
  ChildModeSchema,
  ChildProfileListSchema,
  ChildProfileSchema,
  EMPTY_CHILD_PROFILE,
  EMPTY_CHILD_PROFILES,
  EMPTY_ENTER_CHILD_MODE,
  EMPTY_EXIT_CHILD_MODE,
  EnterChildModeResponseSchema,
  ExitChildModeResponseSchema,
  PARENT_MODE,
} from "../child-mode/schemas";
import {
  BuildProgressSchema, BuildSummaryListSchema,
  type BuildProgressInput, type BuildProgress, type BuildSummary,
  BuildCreationListSchema,
  BuildCreationSchema,
  BuildCatalogSchema,
  BuildCatalogPartPageSchema,
  LDrawCatalogSyncStatusSchema,
  BrickInventorySchema,
  EMPTY_BRICK_INVENTORY,
  EMPTY_BUILD_CATALOG,
  EMPTY_BUILD_CATALOG_PART_PAGE,
  EMPTY_LDRAW_CATALOG_SYNC_STATUS,
  EMPTY_BUILD_CREATIONS,
} from "../build/schemas";
import type { CreateFeedbackResponse, FeedbackKind } from "../feedback/types";

import { type Logger, noopLogger } from "../logger";
import type { BuildSession } from "../ai/types";
import { InventionListSchema } from "../creations/schemas";
import { BuildSessionSchema, BuildConversationSchema, EMPTY_BUILD_SESSION } from "../ai/schemas";
import { appCapabilities } from "../registry";
import { createRequestId } from "../utils";
import { getCurrentSlug } from "../platform/workspace-storage";
import { parseWithFallback } from "./schema";
import { AttachmentResponseSchema, EMPTY_APP_CONFIG, EMPTY_ATTACHMENT, EMPTY_USER, AppConfigSchema, type AppConfigResponse, UserSchema, CodeSentSchema, LoginResponseSchema, CreateFeedbackResponseSchema, EMPTY_CREATE_FEEDBACK_RESPONSE } from "./schemas";

/** Identifies the calling client to the server.
 *  Sent on every HTTP request as X-Client-Platform / X-Client-Version /
 *  X-Client-OS so the backend can log, gate, or split metrics by client.
 *  See server/internal/middleware/client.go for the receiving end. */
export interface ApiClientIdentity {
  /** Logical client kind. Server expects: "web" | "desktop" | "mobile". */
  platform?: string;
  /** Client/app version string (e.g. "0.1.0", git tag, commit). */
  version?: string;
  /** Coarse operating-system bucket (for example "macos", "windows", or "linux"). */
  os?: string;
}

export interface ApiClientOptions {
  logger?: Logger;
  onUnauthorized?: () => void;
  /** Identifies the client to the server. Sent as X-Client-* headers. */
  identity?: ApiClientIdentity;
}

export interface ClientUsageRequest {
  install_id: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export class ApiError extends Error {
  readonly status: number;
  readonly statusText: string;
  // Raw decoded JSON body (when the server returned one). Carries structured
  // error fields like `code` so callers can branch on machine-readable
  // identifiers instead of pattern-matching the human-readable message.
  readonly body?: unknown;

  constructor(message: string, status: number, statusText: string, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.statusText = statusText;
    this.body = body;
  }
}

// dispatchReasonCode extracts the stable, machine-readable admission reason
// (MUL-4525) from a blocked-trigger error's structured body, when present. UI
// callers localize a blocked/partial trigger from this code instead of pattern
export class ApiClient {
  private baseUrl: string;
  private token: string | null = null;
  private logger: Logger;
  private options: ApiClientOptions;

  constructor(baseUrl: string, options?: ApiClientOptions) {
    this.baseUrl = baseUrl;
    this.options = options ?? {};
    this.logger = options?.logger ?? noopLogger;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setToken(token: string | null) {
    this.token = token;
  }

  private readCsrfToken(): string | null {
    if (typeof document === "undefined") return null;
    const match = document.cookie
      .split("; ")
      .find((c) => c.startsWith("chimii_csrf="));
    return match ? match.split("=")[1] ?? null : null;
  }

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (this.token) headers["Authorization"] = `Bearer ${this.token}`;
    const slug = getCurrentSlug();
    if (slug) headers["X-Workspace-Slug"] = slug;
    const csrf = this.readCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
    const id = this.options.identity;
    const client = id?.platform;
    headers["X-Client-Capabilities"] =
      appCapabilities[client === "desktop" || client === "mobile" ? client : "web"];
    if (id?.platform) headers["X-Client-Platform"] = id.platform;
    if (id?.version) headers["X-Client-Version"] = id.version;
    if (id?.os) headers["X-Client-OS"] = id.os;
    return headers;
  }

  private handleUnauthorized() {
    this.token = null;
    // Workspace id is owned by the URL-driven workspace-storage singleton
    // (set by [workspaceSlug]/layout.tsx). On 401, the auth flow navigates
    // to /login which leaves the workspace route, and the next workspace
    // entry will overwrite the id. No clear needed here.
    this.options.onUnauthorized?.();
  }

  private async parseErrorMessage(res: Response, fallback: string): Promise<string> {
    try {
      const data = await res.json() as { error?: string };
      if (typeof data.error === "string" && data.error) return data.error;
    } catch {
      // Ignore non-JSON error bodies.
    }
    return fallback;
  }

  // Reads the response body once for both human-readable error message and
  // structured fields. The Response stream can only be consumed once, so
  // both pieces have to come from a single read.
  private async parseErrorBody(res: Response, fallback: string): Promise<{ message: string; body: unknown }> {
    try {
      const data = await res.json() as { error?: string };
      const message = typeof data.error === "string" && data.error ? data.error : fallback;
      return { message, body: data };
    } catch {
      return { message: fallback, body: undefined };
    }
  }

  // Sends the request with the standard headers (auth, CSRF, request id,
  // client identity) and runs the shared error path (401 → handleUnauthorized,
  // structured ApiError, status-aware log level). Returns the raw Response so
  // callers can decide how to decode the body — JSON for the typed `fetch<T>`
  // path, plain text for the attachment-preview proxy, etc.
  private async fetchRaw(
    path: string,
    init?: RequestInit & { extraHeaders?: Record<string, string> },
  ): Promise<Response> {
    const rid = createRequestId();
    const start = Date.now();
    const method = init?.method ?? "GET";

    const headers: Record<string, string> = {
      "X-Request-ID": rid,
      ...this.authHeaders(),
      ...(init?.extraHeaders ?? {}),
      ...((init?.headers as Record<string, string>) ?? {}),
    };

    this.logger.info(`→ ${method} ${path}`, { rid });

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });

    if (!res.ok) {
      if (res.status === 401) this.handleUnauthorized();
      const { message, body } = await this.parseErrorBody(res, `API error: ${res.status} ${res.statusText}`);
      const logLevel = res.status === 404 ? "warn" : "error";
      this.logger[logLevel](`← ${res.status} ${path}`, { rid, duration: `${Date.now() - start}ms`, error: message });
      throw new ApiError(message, res.status, res.statusText, body);
    }

    this.logger.info(`← ${res.status} ${path}`, { rid, duration: `${Date.now() - start}ms` });
    return res;
  }

  private async fetch<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await this.fetchRaw(path, {
      ...init,
      extraHeaders: { "Content-Type": "application/json" },
    });
    // Handle 204 No Content
    if (res.status === 204) {
      return undefined as T;
    }
    return res.json() as Promise<T>;
  }

  // Auth
  async sendCode(contact: LoginContact): Promise<void> {
    const raw = await this.fetch<unknown>("/auth/send-code", {
      method: "POST",
      body: JSON.stringify(contact),
    });
    if (!parseWithFallback<{ message: string } | null>(raw, CodeSentSchema, null, {
      endpoint: "POST /auth/send-code",
    })) throw new Error("Invalid send-code response");
  }

  async verifyCode(contact: LoginContact, code: string): Promise<LoginResponse> {
    const raw = await this.fetch<unknown>("/auth/verify-code", {
      method: "POST",
      body: JSON.stringify({ ...contact, code }),
    });
    const login = parseWithFallback<LoginResponse | null>(raw, LoginResponseSchema, null, {
      endpoint: "POST /auth/verify-code",
    });
    if (!login) throw new Error("Invalid verification response");
    return login;
  }

  async googleLogin(code: string, redirectUri: string): Promise<LoginResponse> {
    return this.fetch("/auth/google", {
      method: "POST",
      body: JSON.stringify({ code, redirect_uri: redirectUri }),
    });
  }

  async logout(): Promise<void> {
    await this.fetch("/auth/logout", { method: "POST" });
  }

  async issueDesktopToken(): Promise<{ token: string }> {
    return this.fetch("/api/desktop-token", { method: "POST" });
  }

  async getMe(): Promise<User> {
    const raw = await this.fetch<unknown>("/api/me");
    return parseWithFallback(raw, UserSchema, EMPTY_USER, {
      endpoint: "GET /api/me",
    });
  }

  async markOnboardingComplete(payload?: {
    completion_path?: OnboardingCompletionPath;
    workspace_id?: string;
  }): Promise<User> {
    const raw = await this.fetch<unknown>("/api/me/onboarding/complete", {
      method: "POST",
      body: payload ? JSON.stringify(payload) : undefined,
    });
    return parseWithFallback(raw, UserSchema, EMPTY_USER, {
      endpoint: "POST /api/me/onboarding/complete",
    });
  }

  async updateMe(data: UpdateMeRequest): Promise<User> {
    const raw = await this.fetch<unknown>("/api/me", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    return parseWithFallback(raw, UserSchema, EMPTY_USER, {
      endpoint: "PATCH /api/me",
    });
  }

  async createFeedback(data: {
    message: string;
    url?: string;
    workspace_id?: string;
    kind?: FeedbackKind;
  }): Promise<CreateFeedbackResponse> {
    const raw = await this.fetch<unknown>("/api/feedback", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return parseWithFallback(raw, CreateFeedbackResponseSchema, EMPTY_CREATE_FEEDBACK_RESPONSE, {
      endpoint: "POST /api/feedback",
    });
  }

  async upsertClientUsage(data: ClientUsageRequest): Promise<void> {
    await this.fetch("/api/client-usage", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // App Config
  async getConfig(): Promise<AppConfigResponse> {
    const raw = await this.fetch<unknown>("/api/config");
    return parseWithFallback<AppConfigResponse>(raw, AppConfigSchema, EMPTY_APP_CONFIG, {
      endpoint: "GET /api/config",
    });
  }

  // Workspaces
  async listWorkspaces(): Promise<Workspace[]> {
    return parseWorkspaceList(await this.fetch<unknown>("/api/workspaces"));
  }

  async getWorkspace(id: string): Promise<Workspace> {
    return parseWorkspace(await this.fetch<unknown>(`/api/workspaces/${id}`));
  }

  async createWorkspace(data: { name: string; slug: string; description?: string; context?: string }): Promise<Workspace> {
    return parseWorkspace(await this.fetch<unknown>("/api/workspaces", {
      method: "POST",
      body: JSON.stringify(data),
    }));
  }

  async updateWorkspace(id: string, data: { app_config?: Workspace["app_config"]; name?: string; description?: string; context?: string; settings?: Record<string, unknown>; avatar_url?: string }): Promise<Workspace> {
    return parseWorkspace(await this.fetch<unknown>(`/api/workspaces/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }));
  }

  // Members
  async listMembers(workspaceId: string): Promise<MemberWithUser[]> {
    return this.fetch(`/api/workspaces/${workspaceId}/members`);
  }

  async createMember(workspaceId: string, data: CreateMemberRequest): Promise<Invitation> {
    return this.fetch(`/api/workspaces/${workspaceId}/members`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateMember(workspaceId: string, memberId: string, data: UpdateMemberRequest): Promise<MemberWithUser> {
    return this.fetch(`/api/workspaces/${workspaceId}/members/${memberId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  async deleteMember(workspaceId: string, memberId: string): Promise<void> {
    await this.fetch(`/api/workspaces/${workspaceId}/members/${memberId}`, {
      method: "DELETE",
    });
  }

  async leaveWorkspace(workspaceId: string): Promise<void> {
    await this.fetch(`/api/workspaces/${workspaceId}/leave`, {
      method: "POST",
    });
  }

  // Invitations
  async listWorkspaceInvitations(workspaceId: string): Promise<Invitation[]> {
    return this.fetch(`/api/workspaces/${workspaceId}/invitations`);
  }

  async revokeInvitation(workspaceId: string, invitationId: string): Promise<void> {
    await this.fetch(`/api/workspaces/${workspaceId}/invitations/${invitationId}`, {
      method: "DELETE",
    });
  }

  async listMyInvitations(): Promise<Invitation[]> {
    return this.fetch("/api/invitations");
  }

  async getInvitation(invitationId: string): Promise<Invitation> {
    return this.fetch(`/api/invitations/${invitationId}`);
  }

  async acceptInvitation(invitationId: string): Promise<MemberWithUser> {
    return this.fetch(`/api/invitations/${invitationId}/accept`, {
      method: "POST",
    });
  }

  async declineInvitation(invitationId: string): Promise<void> {
    await this.fetch(`/api/invitations/${invitationId}/decline`, {
      method: "POST",
    });
  }

  async deleteWorkspace(workspaceId: string): Promise<void> {
    await this.fetch(`/api/workspaces/${workspaceId}`, {
      method: "DELETE",
    });
  }

  async uploadFile(
    file: File,
    signal?: AbortSignal,
  ): Promise<Attachment> {
    const formData = new FormData();
    formData.append("file", file);
    const rid = createRequestId();
    const start = Date.now();
    this.logger.info("→ POST /api/upload-file", { rid });

    const res = await fetch(`${this.baseUrl}/api/upload-file`, {
      method: "POST",
      headers: this.authHeaders(),
      body: formData,
      credentials: "include",
      signal,
    });

    if (!res.ok) {
      if (res.status === 401) this.handleUnauthorized();
      const message = await this.parseErrorMessage(res, `Upload failed: ${res.status}`);
      this.logger.error(`← ${res.status} /api/upload-file`, { rid, duration: `${Date.now() - start}ms`, error: message });
      throw new Error(message);
    }

    this.logger.info(`← ${res.status} /api/upload-file`, { rid, duration: `${Date.now() - start}ms` });
    const raw = (await res.json()) as unknown;
    return parseWithFallback(raw, AttachmentResponseSchema, EMPTY_ATTACHMENT, {
      endpoint: "POST /api/upload-file",
    });
  }
  async getCircuitCatalog(kitId?: string) {
    const path = kitId ? `/api/circuit/catalog?kit_id=${encodeURIComponent(kitId)}` : "/api/circuit/catalog";
    return parseCircuit(await this.fetch<unknown>(path), CircuitCatalogSchema, "GET /api/circuit/catalog");
  }
  async listCircuitKits() {
    return parseCircuit(await this.fetch<unknown>("/api/circuit/kits"), CircuitKitsSchema, "GET /api/circuit/kits");
  }
  async getCircuitInventory(kitId: string) {
    return parseCircuit(await this.fetch<unknown>(`/api/circuit/inventory/${encodeURIComponent(kitId)}`), CircuitInventorySchema, "GET /api/circuit/inventory/{kitId}");
  }
  async saveCircuitInventory(kitId: string, input: SaveCircuitInventoryInput) {
    return parseCircuit(await this.fetch<unknown>(`/api/circuit/inventory/${encodeURIComponent(kitId)}`, { method: "PUT", body: JSON.stringify(input) }), CircuitInventorySchema, "PUT /api/circuit/inventory/{kitId}");
  }
  async listCircuitTrials(id: string) {
    return parseCircuit(await this.fetch<unknown>(`/api/circuit/creations/${encodeURIComponent(id)}/trials`), CircuitTrialsSchema, "GET /api/circuit/creations/{id}/trials");
  }
  async createCircuitTrial(id: string, input: CircuitTrialInput) {
    return parseCircuit(await this.fetch<unknown>(`/api/circuit/creations/${encodeURIComponent(id)}/trials`, { method: "POST", body: JSON.stringify(input) }), CircuitTrialSchema, "POST /api/circuit/creations/{id}/trials");
  }
  async listCircuitCreations() {
    return parseCircuit(await this.fetch<unknown>("/api/circuit/creations"), CircuitListSchema, "GET /api/circuit/creations");
  }
  async getCircuitCreation(id: string) {
    return parseCircuit(await this.fetch<unknown>(`/api/circuit/creations/${encodeURIComponent(id)}`), CircuitCreationSchema, "GET /api/circuit/creations/{id}");
  }
  async createCircuit(input: CreateCircuitInput) {
    return parseCircuit(await this.fetch<unknown>("/api/circuit/creations", { method: "POST", body: JSON.stringify(input) }), CircuitCreationSchema, "POST /api/circuit/creations");
  }
  async updateCircuitProgress(id: string, input: CircuitProgressInput) {
    return parseCircuit(await this.fetch<unknown>(`/api/circuit/creations/${encodeURIComponent(id)}/progress`, { method: "PUT", body: JSON.stringify(input) }), CircuitCreationSchema, "PUT /api/circuit/creations/{id}/progress");
  }

  // Build Studio
  async getBuildCatalog(): Promise<BuildCatalog> {
    const raw = await this.fetch<unknown>("/api/build/catalog");
    return parseWithFallback(raw, BuildCatalogSchema, EMPTY_BUILD_CATALOG, {
      endpoint: "GET /api/build/catalog",
    });
  }

  async listBuildCatalogParts(filters: BuildCatalogPartFilters = {}): Promise<BuildCatalogPartPage> {
    const params = new URLSearchParams();
    if (filters.query?.trim()) params.set("query", filters.query.trim());
    if (filters.category?.trim()) params.set("category", filters.category.trim());
    if (filters.capability && filters.capability !== "all") params.set("capability", filters.capability);
    if (filters.limit != null) params.set("limit", String(filters.limit));
    if (filters.cursor) params.set("cursor", filters.cursor);
    const query = params.toString();
    const raw = await this.fetch<unknown>(`/api/build/catalog/parts${query ? `?${query}` : ""}`);
    return parseWithFallback(raw, BuildCatalogPartPageSchema, EMPTY_BUILD_CATALOG_PART_PAGE, {
      endpoint: "GET /api/build/catalog/parts",
    });
  }

  async getLDrawCatalogSyncStatus(): Promise<LDrawCatalogSyncStatus> {
    const raw = await this.fetch<unknown>("/api/build/catalog/sync");
    return parseWithFallback(raw, LDrawCatalogSyncStatusSchema, EMPTY_LDRAW_CATALOG_SYNC_STATUS, {
      endpoint: "GET /api/build/catalog/sync",
    });
  }

  async startLDrawCatalogSync(): Promise<LDrawCatalogSyncStatus> {
    const raw = await this.fetch<unknown>("/api/build/catalog/sync", { method: "POST" });
    return parseWithFallback(raw, LDrawCatalogSyncStatusSchema, EMPTY_LDRAW_CATALOG_SYNC_STATUS, {
      endpoint: "POST /api/build/catalog/sync",
    });
  }

  async getBrickInventory(): Promise<BrickInventory> {
    const raw = await this.fetch<unknown>("/api/build/inventory");
    return parseWithFallback(raw, BrickInventorySchema, EMPTY_BRICK_INVENTORY, {
      endpoint: "GET /api/build/inventory",
    });
  }

  async saveBrickInventory(expectedRevision: number, items: BrickInventoryItem[]): Promise<BrickInventory> {
    const raw = await this.fetch<unknown>("/api/build/inventory", {
      method: "PUT",
      body: JSON.stringify({ expected_revision: expectedRevision, items }),
    });
    return parseWithFallback(raw, BrickInventorySchema, EMPTY_BRICK_INVENTORY, {
      endpoint: "PUT /api/build/inventory",
    });
  }

  async resetBrickInventory(expectedRevision: number): Promise<BrickInventory> {
    const raw = await this.fetch<unknown>(`/api/build/inventory?expected_revision=${encodeURIComponent(expectedRevision)}`, { method: "DELETE" });
    return parseWithFallback(raw, BrickInventorySchema, EMPTY_BRICK_INVENTORY, {
      endpoint: "DELETE /api/build/inventory",
    });
  }

  async createBuildSession(prompt: string, clientRequestId: string, designInput?: import("../build/types").BuildDesignInput): Promise<BuildSession> {
    const raw = await this.fetch<unknown>("/api/build/sessions", {
      method: "POST",
      body: JSON.stringify({ prompt, client_request_id: clientRequestId, ...designInput }),
    });
    return parseWithFallback(raw, BuildSessionSchema, EMPTY_BUILD_SESSION, {
      endpoint: "POST /api/build/sessions",
    });
  }

  async sendBuildMessage(
    input: import("../ai/types").BuildMessageInput,
    conversationId?: string,
  ): Promise<BuildSession> {
    const endpoint = conversationId
      ? `/api/build/conversations/${encodeURIComponent(conversationId)}/messages`
      : "/api/build/sessions";
    const raw = await this.fetch<unknown>(endpoint, {
      method: "POST",
      body: JSON.stringify(input),
    });
    const result = parseWithFallback<BuildSession | null>(
      raw,
      BuildSessionSchema.refine((value) => value.id.length > 0),
      null,
      { endpoint },
    );
    if (!result) throw new Error("Could not read creation response");
    return result;
  }
  async getBuildConversation(id: string, before = "") {
    const endpoint = `/api/build/conversations/${encodeURIComponent(id)}?before=${encodeURIComponent(before)}`;
    const raw = await this.fetch<unknown>(endpoint);
    const result = parseWithFallback<
      import("../ai/schemas").BuildConversation | null
    >(raw, BuildConversationSchema, null, { endpoint });
    if (!result) throw new Error("Could not read conversation");
    return result;
  }
  async listInventions(before = "") {
    const endpoint = `/api/creations?before=${encodeURIComponent(before)}`;
    const raw = await this.fetch<unknown>(endpoint);
    const result = parseWithFallback<
      import("../creations/schemas").InventionList | null
    >(raw, InventionListSchema, null, { endpoint });
    if (!result) throw new Error("Could not read creations");
    return result;
  }

  async getBuildSession(id: string): Promise<BuildSession> {
    const raw = await this.fetch<unknown>(`/api/build/sessions/${encodeURIComponent(id)}`);
    return parseWithFallback(raw, BuildSessionSchema, EMPTY_BUILD_SESSION, {
      endpoint: "GET /api/build/sessions/{id}",
    });
  }

  async submitBuildAnswers(id: string, answers: Record<string, string>, revision?: number): Promise<BuildSession> {
    const raw = await this.fetch<unknown>(`/api/build/sessions/${encodeURIComponent(id)}/answers`, {
      method: "POST",
      body: JSON.stringify({ answers, revision }),
    });
    return parseWithFallback(raw, BuildSessionSchema, EMPTY_BUILD_SESSION, {
      endpoint: "POST /api/build/sessions/{id}/answers",
    });
  }

  async cancelBuildSession(id: string, revision: number): Promise<BuildSession> {
    const raw = await this.fetch<unknown>(`/api/build/sessions/${encodeURIComponent(id)}/cancel`, {
      method: "POST", body: JSON.stringify({ revision }),
    });
    return parseWithFallback(raw, BuildSessionSchema, EMPTY_BUILD_SESSION, { endpoint: "POST /api/build/sessions/{id}/cancel" });
  }

  async listBuildSummaries() {
    const raw = await this.fetch<unknown>("/api/build/creations?view=summary");
    const result = parseWithFallback<{ creations: BuildSummary[] } | null>(raw, BuildSummaryListSchema, null, { endpoint: "GET /api/build/creations?view=summary" });
    if (!result) throw new Error("Could not read creation summaries");
    return result;
  }

  async getBuildProgress(id: string) {
    const raw = await this.fetch<unknown>(`/api/build/creations/${encodeURIComponent(id)}/progress`);
    const result = parseWithFallback<BuildProgress | null>(raw, BuildProgressSchema, null, { endpoint: "GET /api/build/creations/{id}/progress" });
    if (!result) throw new Error("Could not read build progress");
    return result;
  }

  async updateBuildProgress(id: string, input: BuildProgressInput) {
    const raw = await this.fetch<unknown>(`/api/build/creations/${encodeURIComponent(id)}/progress`, { method: "PUT", body: JSON.stringify(input) });
    const result = parseWithFallback<BuildProgress | null>(raw, BuildProgressSchema, null, { endpoint: "PUT /api/build/creations/{id}/progress" });
    if (!result) throw new Error("Could not read saved progress");
    return result;
  }

  async listBuildCreations(): Promise<BuildCreationList> {
    const raw = await this.fetch<unknown>("/api/build/creations");
    return parseWithFallback(raw, BuildCreationListSchema, EMPTY_BUILD_CREATIONS, {
      endpoint: "GET /api/build/creations",
    });
  }

  async getBuildCreation(id: string): Promise<BuildCreation> {
    const raw = await this.fetch<unknown>(`/api/build/creations/${encodeURIComponent(id)}`);
    // Unlike a list, a detail response with no usable id cannot render a safe
    // degraded state. Reject after schema logging so React Query exposes its
    // retry/error UI instead of caching an empty creation as a success.
    const creation = parseWithFallback<BuildCreation | null>(raw, BuildCreationSchema, null, {
      endpoint: "GET /api/build/creations/{id}",
    });
    if (!creation?.id) {
      throw new Error("Invalid build creation response");
    }
    return creation;
  }

  async getBuildCatalogPart(catalogVersion: string, ldrawId: string): Promise<ArrayBuffer> {
    const response = await this.fetchRaw(`/api/build/catalog/${encodeURIComponent(catalogVersion)}/parts/${encodeURIComponent(ldrawId)}`);
    return response.arrayBuffer();
  }

  async downloadBuildMPD(id: string): Promise<Blob> {
    const response = await this.fetchRaw(`/api/build/creations/${encodeURIComponent(id)}/export.mpd`);
    return response.blob();
  }

  async hanziAccess(profileId: string, code?: string) {
    const path = code === undefined ? "access" : "redeem";
    return readHanziAccess(await this.fetch<unknown>(
      `/api/hanzi/${path}?profile_id=${encodeURIComponent(profileId)}`,
      code === undefined ? undefined : { method: "POST", body: JSON.stringify({ code }) },
    ));
  }

  async hanziProgress(profileId:string, update?: Command & {revision:number}) {
    const manage = update && ["manual","dictation","delete","import"].includes(update.action);
    const resource = !update ? "progress" : manage ? "records" : "practice";
    const params = new URLSearchParams({profile_id:profileId, tz:Intl.DateTimeFormat().resolvedOptions().timeZone});
    return readProgress(await this.fetch<unknown>(`/api/hanzi/${resource}?${params}`,update ? {method:"POST",body:JSON.stringify(update)}:undefined));
  }

  async hanziLibrary(profileId: string, draft:boolean, update?: LibraryEdit & {revision:number}) {
    const path = draft ? "drafts" : "library";
    return readLibrary(await this.fetch<unknown>(`/api/hanzi/${path}?profile_id=${encodeURIComponent(profileId)}`,update ? {method:"PUT",body:JSON.stringify(update)}:undefined));
  }

  async getChildMode(): Promise<ChildMode> {
    const raw = await this.fetch<unknown>("/api/child-mode");
    return parseWithFallback(raw, ChildModeSchema, PARENT_MODE, { endpoint: "GET /api/child-mode" });
  }

  async listChildProfiles(): Promise<ChildProfileList> {
    const raw = await this.fetch<unknown>("/api/child-profiles/");
    return parseWithFallback(raw, ChildProfileListSchema, EMPTY_CHILD_PROFILES, { endpoint: "GET /api/child-profiles" });
  }

  async createChildProfile(data: { display_name: string; pin: string; avatar_seed?: string }): Promise<ChildProfile> {
    const raw = await this.fetch<unknown>("/api/child-profiles/", { method: "POST", body: JSON.stringify(data) });
    return parseWithFallback(raw, ChildProfileSchema, EMPTY_CHILD_PROFILE, { endpoint: "POST /api/child-profiles" });
  }

  async enterChildMode(profileId: string): Promise<EnterChildModeResponse> {
    const raw = await this.fetch<unknown>(`/api/child-profiles/${encodeURIComponent(profileId)}/enter`, { method: "POST" });
    return parseWithFallback(raw, EnterChildModeResponseSchema, EMPTY_ENTER_CHILD_MODE, { endpoint: "POST /api/child-profiles/{id}/enter" });
  }

  async exitChildMode(pin: string): Promise<ExitChildModeResponse> {
    const raw = await this.fetch<unknown>("/api/child-mode/exit", { method: "POST", body: JSON.stringify({ pin }) });
    return parseWithFallback(raw, ExitChildModeResponseSchema, EMPTY_EXIT_CHILD_MODE, { endpoint: "POST /api/child-mode/exit" });
  }
}
