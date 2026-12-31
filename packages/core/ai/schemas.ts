import { z } from "zod";
import type { BuildSession } from "./types";
export const CircuitBuildInputSchema = z.object({
  kit_id: z.string(),
  catalog_version: z.string(),
  inventory_revision: z.number().int(),
  project_id: z.string().optional(),
  locale: z.string().optional(),
});
export const BuildSessionSchema = z.looseObject({
  expired: z.boolean().optional(),
  conversation_id: z.string().optional(),
  kind: z.enum(["auto", "brick", "circuit"]).optional(),
  circuit_creation_id: z.string().optional(),
  circuit: CircuitBuildInputSchema.optional(),
  id: z.string(),
  prompt: z.string(),
  status: z.enum(["clarifying", "queued", "generating", "completed", "failed"]),
  revision: z.number().int().positive().optional(),
  phase: z.string().optional(),
  summary: z.string().optional(),
  message: z.string().optional(),
  question: z
    .looseObject({
      id: z.string(),
      prompt: z.string(),
      options: z.array(z.string()).default([]),
      choices: z
        .array(z.object({ id: z.string(), label: z.string() }))
        .optional()
        .catch(undefined),
      allow_free_text: z.boolean().optional().catch(undefined),
    })
    .optional(),
  answers: z.record(z.string(), z.string()),
  creation_id: z.string().optional(),
  error: z.string().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const EMPTY_BUILD_SESSION: BuildSession = {
  id: "",
  prompt: "",
  status: "failed",
  answers: {},
  error: "The build response could not be read.",
  created_at: "",
  updated_at: "",
};

export const BuildMessageSchema = z.object({
  id: z.string().min(1),
  sequence: z.number().int().positive(),
  session_id: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  kind: z.enum(["message", "question", "result", "error"]),
  content: z.string(),
  created_at: z.string(),
  metadata: BuildSessionSchema.partial(),
});
export const BuildConversationSchema = z.object({
  id: z.string().min(1),
  session: BuildSessionSchema.extend({ id: z.string().min(1) }),
  result: BuildSessionSchema.nullable().optional(),
  messages: z.array(BuildMessageSchema),
  next_cursor: z.string(),
});
export type BuildConversation = z.infer<typeof BuildConversationSchema>;
export type BuildMessage = z.infer<typeof BuildMessageSchema>;
