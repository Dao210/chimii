import { z } from "zod";
import { parseWithFallback } from "../api/schema";
import type { Workspace } from "../types";

const app = z.enum(["hanzi", "build", "circuit"]);
const config = z
  .object({
    pinned_apps: z.array(app).min(1),
    default_app: z.union([app, z.literal("")]),
  })
  .refine((v) => v.default_app === "" || v.pinned_apps.includes(v.default_app));
const schema = z.looseObject({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().default(""),
  app_config: config.optional().catch(undefined),
  description: z.string().nullable().default(null),
  context: z.string().nullable().default(null),
  settings: z.record(z.string(), z.unknown()).default({}),
  repos: z.array(z.looseObject({ url: z.string() })).default([]),
  issue_prefix: z.string().default(""),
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
