import { z } from "zod";
import { parseWithFallback } from "../api/schema";
import type { Workspace } from "../types";

import { isWorkspaceApp, readApps } from "../registry";
const config = z
  .object({ pinned_apps: z.array(z.string()).min(1), default_app: z.string() })
  .transform((v) => readApps(v));
const schema = z.looseObject({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().default(""),
  available_apps: z
    .array(z.string())
    .transform((ids) => ids.filter(isWorkspaceApp))
    .optional()
    .catch(undefined),
  app_config: config.optional().catch(undefined),
  description: z.string().nullable().default(null),
  context: z.string().nullable().default(null),
  settings: z.record(z.string(), z.unknown()).default({}),
  avatar_url: z.string().nullable().default(null),
  created_at: z.string().default(""),
  updated_at: z.string().default(""),
});
export function parseWorkspace(raw: unknown): Workspace {
  const ws = parseWithFallback<Workspace | null>(raw, schema, null, {
    endpoint: "/api/workspaces/:id",
  });
  if (!ws) throw new Error("Invalid workspace response");
  return ws;
}
export function parseWorkspaceList(raw: unknown): Workspace[] {
  return parseWithFallback<Workspace[]>(raw, z.array(schema), [], {
    endpoint: "GET /api/workspaces",
  });
}
