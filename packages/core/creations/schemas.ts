import { z } from "zod";
import { creationSources } from "../registry/generated";
const kinds = Object.keys(creationSources) as (keyof typeof creationSources)[];
export const InventionListSchema = z.object({
  creations: z.array(
    z.object({
      id: z.string().min(1),
      kind: z.enum(kinds),
      title: z.string(),
      prompt: z.string(),
      created_at: z.string(),
      current_step: z.number().int(),
      progress_revision: z.number().int(),
      step_count: z.number().int().nonnegative(),
      completed: z.boolean(),
    }),
  ),
  next_cursor: z.string(),
});
export type InventionList = z.infer<typeof InventionListSchema>;
