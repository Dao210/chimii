import { z } from "zod";
import { parseWithFallback } from "../api/schema";
export const textPattern = /^\p{Script=Han}{1,8}$/u;
const single = z.string().regex(/^\p{Script=Han}$/u);
const box = z
  .array(z.number().min(0).max(1))
  .length(4)
  .refine((b) => b[0]! < b[2]! && b[1]! < b[3]!);
const mask = z.object({
  w: z.number().int().min(160).max(160),
  h: z.number().int().min(160).max(160),
  b64: z
    .string()
    .length(4268)
    .regex(/^[a-zA-Z0-9+/]+=$/),
});
export const glyphSchema = z.object({
  ch: single,
  reference: mask.optional(),
  whole: z.boolean(),
  instances: z
    .array(
      z.object({
        label: z.string(),
        category: z.string().optional(),
        color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
        bbox: box,
        mask: mask.nullable(),
        area: z.number().default(0),
      }),
    )
    .max(16),
  gradeIds: z.array(z.string()).optional(),
  pinyin: z.string().optional(),
});
export type Glyph = z.infer<typeof glyphSchema>;
export type Part = Glyph["instances"][number];
export type Library = Record<string, Glyph>;
const recordSchema = z.object({
  key: z.string(),
  kind: z.enum(["char", "word"]),
  text: z.string().regex(textPattern),
  py: z.array(z.string()).nullish(),
  count: z.number().nonnegative(),
  errCount: z.number().nonnegative().optional(),
  firstAt: z.iso.date(),
  lastAt: z.iso.date(),
  lastResult: z.string().nullish(),
  lastPracticeType: z.string().nullish(),
  cycle: z.string().nullish(),
  lastDone: z.string().optional(),
  nodes: z.array(z.object({ d: z.iso.date(), done: z.boolean() })).default([]),
  gradeIds: z.array(z.string()).default(["g6s1"]),
  events: z
    .array(
      z.object({
        date: z.string(),
        result: z.string(),
        practiceType: z.string().default("oldDictation"),
        source: z.string().optional(),
        at: z.string().optional(),
      }),
    )
    .default([]),
});
export const recordsSchema = z.record(z.string(), recordSchema);
export type StudyRecord = z.infer<typeof recordSchema>;
export type Records = Record<string, StudyRecord>;
export const positionSchema = z.object({
  lesson: z.number(),
  text: z.string(),
  mode: z.enum(["animate", "match"]),
});
const progressSchema = z.object({
  records: recordsSchema,
  position: positionSchema.optional(),
  zone: z.string(),
  today: z.iso.date(),
});
export type Progress = z.infer<typeof progressSchema>;
export type Command = {
  action:
    | "watch"
    | "correct"
    | "wrong"
    | "manual"
    | "dictation"
    | "delete"
    | "import";
  texts?: string[];
  scope?: string[];
  review?: boolean;
  date?: string;
  keys?: string[];
  records?: Records;
  position?: Progress["position"];
};
export type LibraryEdit = { chars?: Glyph[]; remove?: string };
export type Snapshot<T> = { revision: number; data: T };
const revision = z.number().int().nonnegative();
function decode<T>(raw: unknown, schema: z.ZodType<T>, endpoint: string) {
  const result = parseWithFallback<Snapshot<T> | null>(
    raw,
    z.object({ revision, data: schema }),
    null,
    { endpoint },
  );
  if (!result) throw new Error("Invalid practice response");
  return result;
}
export const readProgress = (raw: unknown) =>
  decode(raw, progressSchema, "/api/hanzi/progress");
export function readHanziAccess(raw: unknown) {
  const result = parseWithFallback<{ active: boolean } | null>(
    raw,
    z.object({ active: z.boolean() }),
    null,
    { endpoint: "/api/hanzi/access" },
  );
  if (!result) throw new Error("Invalid activation response");
  return result.active;
}
export const readLibrary = (raw: unknown) =>
  decode(raw, z.record(single, glyphSchema), "/api/hanzi/library");
export function parseGlyphFile(raw: unknown) {
  return z
    .array(glyphSchema)
    .min(1)
    .parse(
      Array.isArray(raw)
        ? raw
        : z.object({ chars: z.array(z.unknown()) }).parse(raw).chars,
    );
}
