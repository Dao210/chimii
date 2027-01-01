import { z } from "zod";
import type {
  BrickInventory,
  BuildCatalog,
  BuildCatalogPartPage,
  LDrawCatalogSyncStatus,
  BuildCreation,
  BuildCreationList,
} from "./types";

const PartBoundsSchema = z.looseObject({
  min_x: z.number().optional(),
  min_y: z.number().optional(),
  min_z: z.number().optional(),
  max_x: z.number().optional(),
  max_y: z.number().optional(),
  max_z: z.number().optional(),
});

const PartConnectorSchema = z.looseObject({
  id: z.string().optional(),
  kind: z.string(),
  x_ldu: z.number().int(),
  y_ldu: z.number().int(),
  z_ldu: z.number().int(),
  direction: z.enum(["up", "down", "north", "east", "south", "west"]),
  capacity_units: z.number().int().positive().optional(),
});

const PartOccupancySchema = z.looseObject({
  profile: z.string().optional(),
  ground_contact_profile: z.enum(["footprint", "wheel_point"]).optional(),
  studs_x: z.number().int().positive().optional(),
  studs_z: z.number().int().positive().optional(),
  plates_y: z.number().int().positive().optional(),
});

const PartSpecSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  category: z.string().catch("brick"),
  popularity_rank: z.number().int().positive().optional(),
  certification_level: z
    .enum(["asset_only", "basic", "advanced", "certified"])
    .optional(),
  auto_build_eligible: z.boolean().catch(false).optional(),
  inventory_eligible: z.boolean().catch(false).optional(),
  geometry_profile: z.string().optional(),
  ldraw_id: z.string(),
  ldraw_status: z.string().optional(),
  license: z.string().optional(),
  studs_x: z.number().int().positive(),
  studs_z: z.number().int().positive(),
  plates_y: z.number().int().positive(),
  quantity: z.number().int().nonnegative(),
  has_top_studs: z.boolean().optional(),
  has_bottom_receptors: z.boolean().optional(),
  origin_y_offset_ldu: z.number().int().optional(),
  origin_center_z_offset_ldu: z.number().int().optional(),
  bounds: PartBoundsSchema.optional(),
  connectors: z.array(PartConnectorSchema).optional(),
  occupancy: PartOccupancySchema.optional(),
});

const CatalogBrowserPartSpecSchema = PartSpecSchema.extend({
  studs_x: z.number().int().nonnegative(),
  studs_z: z.number().int().nonnegative(),
  plates_y: z.number().int().nonnegative(),
});

const InventoryItemSchema = z.looseObject({
  part_id: z.string(),
  color: z.number().int(),
  quantity: z.number().int().positive(),
});

const InventoryItemsSchema = z
  .array(InventoryItemSchema)
  .nullish()
  .transform((items) => items ?? []);

const CatalogSourceSchema = z
  .looseObject({
    release: z.string(),
    archive_sha256: z.string(),
    source_url: z.string(),
  })
  .nullish()
  .transform((source) => source ?? undefined);

export const BrickInventorySchema = z.looseObject({
  configured: z.boolean(),
  catalog_version: z.string(),
  revision: z.number().int().nonnegative(),
  // Older servers encoded an empty Go slice as JSON null. Normalize that
  // wire-compatible shape so existing creations remain readable.
  items: InventoryItemsSchema,
  updated_at: z.string().optional(),
});

const BrickInventorySnapshotSchema = BrickInventorySchema.extend({
  content_hash: z.string(),
});

export const BuildCatalogSchema = z.looseObject({
  catalog_version: z.string(),
  catalog_source: CatalogSourceSchema,
  parts: z.array(PartSpecSchema),
  colors: z.array(
    z.looseObject({
      code: z.number().int(),
      name: z.string(),
      hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    }),
  ),
});

export const BuildCatalogPartPageSchema = z.looseObject({
  kit_id: z.string(),
  kit_version: z.number().int().positive(),
  kit_name: z.string(),
  catalog_version: z.string(),
  profile_total: z.number().int().positive(),
  filtered_total: z.number().int().nonnegative(),
  categories: z.array(z.string()).catch([]),
  parts: z.array(CatalogBrowserPartSpecSchema),
  next_cursor: z.string().optional(),
});

export const LDrawCatalogSyncStatusSchema = z.looseObject({
  enabled: z.boolean(),
  can_manage: z.boolean(),
  kit_id: z.string(),
  catalog_version: z.string(),
  target_part_count: z.number().int().positive(),
  stored_part_count: z.number().int().nonnegative(),
  progress_part_count: z.number().int().nonnegative(),
  status: z.enum(["idle", "queued", "running", "completed", "failed"]),
  error: z.string().optional(),
  created_at: z.string().optional(),
  started_at: z.string().optional(),
  completed_at: z.string().optional(),
  updated_at: z.string().optional(),
});

const StudCentre = z.number().min(-63.5).max(63.5).refine(value => Number.isInteger(value - 0.5));
const PlacementSchema = z.looseObject({
  press: z.object({ x: StudCentre, z: StudCentre }).optional().catch(undefined),
  id: z.string(),
  part_id: z.string(),
  color: z.number().int(),
  x: z.number().int(),
  y: z.number().int(),
  z: z.number().int(),
  rotation: z.number().int(),
  step: z.number().int().positive(),
  module: z.string(),
  object: z.string().optional().catch(undefined),
});

export const BuildValidationSchema = z.looseObject({
  buildable: z.boolean(),
  // A successful historical validation has no issues and was encoded as
  // null by Go. Consumers always receive an array after this boundary.
  issues: z
    .array(
      z.looseObject({
        code: z.string(),
        message: z.string(),
        placement_id: z.string().optional(),
      }),
    )
    .nullish()
    .transform((issues) => issues ?? []),
  part_count: z.number().int().nonnegative(),
  step_count: z.number().int().nonnegative(),
  connection_count: z.number().int().nonnegative().optional(),
  minimum_stability_margin_mils: z.number().int().optional(),
  used_parts: z.record(z.string(), z.number().int().nonnegative()),
  evidence: z.looseObject({
    objects: z.number().int().positive(), modules: z.number().int().positive(), geometry: z.string(), steps: z.string(),
    semantic: z.string(), physical: z.string(), retail_colors: z.string(),
    requirements: z.array(z.object({ requirement: z.string(), modules: z.array(z.string()) })), review: z.string().optional(),
    interfaces: z.array(z.object({ object: z.string(), interface: z.string(), a: z.string(), b: z.string(), connections: z.array(z.string()), shared_parts: z.array(z.string()) })).max(1024).optional().catch(undefined),
    visual: z.object({ renderer: z.string(), content_hash: z.string(), views: z.array(z.object({ direction: z.enum(["front", "back", "left", "right", "top", "isometric"]), sha256: z.string().regex(/^[a-f0-9]{64}$/) })).length(6) }).optional().catch(undefined),
    assembly: z.object({
      profile: z.enum(["upright-stud-assembly-v1", "upright-stud-assembly-v2"]),
      checked: z.number().int().min(1).max(1200),
      pressed: z.number().int().nonnegative(),
      press_n: z.literal(1),
      clutch_per_stud_n: z.literal(0.98),
      maximum_residual: z.number().nonnegative().max(1e-7),
      maximum_pull_ratio: z.number().nonnegative().max(0.60000001),
    }).refine(a => a.pressed < a.checked).optional().catch(undefined),
    assembly_repair: z.object({
      method: z.enum(["retile", "reorder", "press"]),
      reason: z.enum(["support", "disconnected", "order", "blocked", "press", "release", "insertion", "access"]),
      step: z.number().int().positive(),
      placement_id: z.string().min(1),
      related_id: z.string().min(1).optional(),
      original_parts: z.number().int().min(1).max(1200),
      removed: z.number().int().nonnegative(),
      added: z.number().int().nonnegative(),
    }).refine(r => r.step <= r.original_parts && r.removed <= r.original_parts &&
      (r.method === "retile" ? r.removed > 0 && r.added > 0 : r.removed === 0 && r.added === 0)
    ).optional().catch(undefined),
    load_estimate: z.object({
      status: z.enum(["not_evaluated", "feasible_in_model", "infeasible_in_model"]), model: z.string(), reason: z.string().optional(),
      mass_source: z.string(), clutch_per_stud_n: z.number().finite().nonnegative(), maximum_residual: z.number().finite().nonnegative().optional(), maximum_pull_ratio: z.number().finite().nonnegative().optional(), physical: z.literal("not_tested"),
    }).optional().catch(undefined),
  }).transform(evidence => {
    const repair = evidence.assembly_repair;
    if (repair && repair.original_parts - repair.removed + repair.added !== evidence.assembly?.checked) {
      delete evidence.assembly_repair;
    }
    return evidence;
  }).optional().catch(undefined),
});

const DesignVectorSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  z: z.number().int(),
});
export const BuildShapeNodeSchema = z.object({
  id: z.string().min(1).max(48),
  label: z.string().max(80),
  kind: z.enum(["box", "ellipse", "polygon"]),
  operation: z.enum(["add", "subtract"]),
  position: DesignVectorSchema,
  size: z.object({
    x: z.number().int().min(1).max(32),
    y: z.number().int().min(1).max(48),
    z: z.number().int().min(1).max(32),
  }),
  color: z.number().int(),
  points: z
    .array(z.object({ x: z.number().int(), z: z.number().int() }))
    .max(32)
    .optional(),
  repeat: z
    .object({
      count: z.number().int().min(1).max(24),
      offset: DesignVectorSchema,
    })
    .optional(),
});
export const BuildDesignSpecSchema = z.object({
  version: z.literal(1),
  mode: z.literal("static"),
  shapes: z.array(BuildShapeNodeSchema).min(1).max(48),
});
export const BuildSceneSpecSchema = z.looseObject({
  version: z.union([z.literal(1), z.literal(2)]), brief: z.string(),
  objects: z.array(z.looseObject({
    id: z.string(), label: z.string(), family: z.string(), position: DesignVectorSchema, rotation: z.number().int(),
    interfaces: z.array(z.object({ id: z.string(), a: z.string(), b: z.string(), minimum_connections: z.number().int().min(1).max(16) })).max(128).optional().catch(undefined),
    modules: z.array(z.looseObject({
      id: z.string(), label: z.string(), kind: z.string(), position: DesignVectorSchema, size: DesignVectorSchema,
      parent: z.string().optional(),
      role: z.enum(["subject", "structure", "detail", "display_support"]).optional().catch(undefined),
      attach: z.looseObject({ parent: z.string().optional(), parents: z.array(z.string()).max(8).optional(), anchor: z.string(), offset: DesignVectorSchema }).optional(),
      rotation: z.number().int(), color: z.number().int(),
      openings: z.array(z.object({ face: z.enum(["front", "back", "left", "right"]).optional(), x: z.number().int(), y: z.number().int(), width: z.number().int(), height: z.number().int() })).optional(),
	  ceiling_openings: z.array(z.object({ x: z.number().int(), z: z.number().int(), width: z.number().int(), depth: z.number().int() })).max(8).optional(),
      requirements: z.array(z.number().int().nonnegative()).optional(), design: BuildDesignSpecSchema.optional(),
    })).min(1).max(64),
  })).min(1).max(8),
});
const BuildDocumentSchema = z.looseObject({
  version: z.number().int().positive(),
  design: BuildDesignSpecSchema.optional(),
  scene: BuildSceneSpecSchema.optional(),
  design_hash: z.string().min(1),
  parent_creation_id: z.string().optional(),
  parent_hash: z.string().optional(),
  solver: z.looseObject({
    status: z.string(),
    visited: z.number().int().nonnegative(),
    target_cells: z.number().int().nonnegative(),
    matched_cells: z.number().int().nonnegative(),
  }),
}).refine(document => document.design != null || document.scene != null);
const HandlingSchema = z.object({
  profile: z.object({
    peak_n: z.number().min(1),
    press_limit_n: z.number().max(100),
    finger_mm: z.number().min(8).max(30),
    max_span_mm: z.number().min(8).max(120),
    stroke_mm: z.literal(1.8),
    clearance_mm: z.number().min(0.1).max(2),
  }).refine(p => p.peak_n <= p.press_limit_n),
  steps: z.array(z.object({
    placement_id: z.string().min(1),
    grip: z.enum(["side", "stud"]),
    axis: z.enum(["x", "z"]),
    offset: z.number().refine(n => Number.isInteger(n - 0.5)),
    slide_x: z.number().int().min(-128).max(128).optional(),
    slide_z: z.number().int().min(-128).max(128).optional(),
    hold_until_press: z.boolean().optional(),
  })).min(1).max(1200),
});

const BuildPlanSchema = z.looseObject({
  handling: HandlingSchema.optional().catch(undefined),
  document: BuildDocumentSchema.optional().catch(undefined),
  missing_parts: z.array(InventoryItemSchema).optional().catch(undefined),
  inventory_compared: z.boolean().optional().catch(undefined),
  version: z.number().int().positive(),
  kit_id: z.string(),
  catalog_version: z.string(),
  connector_schema_version: z.number().int().positive().optional(),
  physics_profile_version: z.string().optional(),
  generator_version: z.string().optional(),
  module_library_version: z.string(),
  compiler_version: z.string(),
  validator_version: z.string(),
  title: z.string(),
  prompt: z.string(),
  archetype: z.string(),
  placements: z.array(PlacementSchema),
  connections: z.array(
    z.looseObject({
      id: z.string(),
      a_placement_id: z.string(),
      b_placement_id: z.string(),
      a_connector_ids: z.array(z.string()).optional(),
      b_connector_ids: z.array(z.string()).optional(),
      kind: z.string(),
      engaged_count: z.number().int().positive().optional(),
      capacity_units: z.number().int().positive().optional(),
    }),
  ),
  steps: z.array(
    z.looseObject({
      number: z.number().int().positive(),
      added_placement_ids: z.array(z.string()),
      camera_preset: z.string(),
      instruction_key: z.string(),
    }),
  ),
  parts: z.record(z.string(), PartSpecSchema),
  validation: BuildValidationSchema,
  inventory: BrickInventorySnapshotSchema.optional(),
  content_hash: z.string(),
  generated_at: z.string(),
}).transform(plan => {
  // Preserve historical models. Never show a partial or displaced press guide.
  const evidence = plan.validation.evidence;
  const proof = evidence?.assembly;
  const manual = proof?.profile === "upright-stud-assembly-v2";
  if (!manual) delete plan.handling;
  if (!proof && !plan.placements.some(p => p.press)) return plan;
  const valid = proof && proof.profile === plan.physics_profile_version && plan.validation.buildable &&
    proof.checked === plan.placements.length && proof.checked === plan.steps.length &&
    (!manual || plan.handling?.steps.length === proof.checked) &&
    proof.checked === plan.validation.step_count && proof.checked === plan.validation.part_count &&
    proof.pressed === plan.placements.filter(p => p.press).length &&
    plan.placements.every((p, i) => {
      const step = plan.steps[i];
      const spec = plan.parts[p.part_id];
      if (!spec || step?.number !== i + 1 || step.number !== p.step ||
          step.added_placement_ids.length !== 1 || step.added_placement_ids[0] !== p.id) return false;
      const rotated = p.rotation % 180 !== 0;
      if (manual) {
        const hand = plan.handling?.steps[i];
        if (!hand || hand.placement_id !== p.id || (hand.slide_x && hand.slide_z)) return false;
        if (p.y > 0 && (hand.slide_x || hand.slide_z)) return false;
        if (p.y === 0 && (hand.grip !== "side" || hand.hold_until_press)) return false;
        const acrossX = hand.axis === "x";
        const origin = acrossX ? p.z - (hand.slide_z ?? 0) : p.x - (hand.slide_x ?? 0);
        const length = acrossX === rotated ? spec.studs_x : spec.studs_z;
        if (hand.offset < origin || hand.offset >= origin + length) return false;
      }
      if (p.y === 0) return !p.press;
      return p.y > 0 && p.press && p.press.x > p.x && p.press.z > p.z &&
        p.press.x < p.x + (rotated ? spec.studs_z : spec.studs_x) &&
        p.press.z < p.z + (rotated ? spec.studs_x : spec.studs_z);
    });
  if (!valid) {
    if (evidence) {
      delete evidence.assembly;
      delete evidence.assembly_repair;
    }
    delete plan.handling;
    for (const p of plan.placements) delete p.press;
  }
  return plan;
});

const BuildRecipeSchema = z.looseObject({
  design: BuildDesignSpecSchema.optional().catch(undefined),
  scene: BuildSceneSpecSchema.optional().catch(undefined),
  subject: z.string().optional(),
  summary: z.string().optional(),
  requirements: z.array(z.string()).optional(),
  constraints: z
    .looseObject({
      exact_colors: z.boolean(),
      no_wheels: z.boolean(),
      part_count: z.number().int().nonnegative(),
      required_modules: z
        .array(z.string())
        .nullable()
        .transform((v) => v ?? [])
        .optional(),
    })
    .optional(),
  modules: z
    .array(
      z.looseObject({
        id: z.string(),
        kind: z.string(),
        parent: z.string().optional(),
        port: z.string().optional(),
        color: z.number().int(),
        alternative_ports: z.array(z.string()).optional(),
      }),
    )
    .nullable()
    .transform((modules) => modules ?? [])
    .optional(),
  version: z.number().int().positive(),
  archetype: z.string(),
  title: z.string(),
  prompt: z.string(),
  palette: z.array(z.number().int()),
  features: z.array(z.string()),
  metadata: z.record(z.string(), z.string()),
});

export const BuildCreationSchema = z.looseObject({
  id: z.string(),
  session_id: z.string(),
  title: z.string(),
  prompt: z.string(),
  archetype: z.string(),
  recipe: BuildRecipeSchema,
  build_plan: BuildPlanSchema,
  validation: BuildValidationSchema,
  created_at: z.string(),
});

export const BuildCreationListSchema = z.looseObject({
  creations: z.array(BuildCreationSchema),
});

const emptyValidation = {
  buildable: false,
  issues: [],
  part_count: 0,
  step_count: 0,
  used_parts: {},
};

export const EMPTY_BUILD_CREATION: BuildCreation = {
  id: "",
  session_id: "",
  title: "",
  prompt: "",
  archetype: "",
  recipe: {
    version: 1,
    archetype: "",
    title: "",
    prompt: "",
    palette: [],
    features: [],
    metadata: {},
  },
  build_plan: {
    version: 1,
    kit_id: "",
    catalog_version: "",
    module_library_version: "",
    compiler_version: "",
    validator_version: "",
    title: "",
    prompt: "",
    archetype: "",
    placements: [],
    connections: [],
    steps: [],
    parts: {},
    validation: emptyValidation,
    content_hash: "",
    generated_at: "",
  },
  validation: emptyValidation,
  created_at: "",
};

export const EMPTY_BUILD_CREATIONS: BuildCreationList = { creations: [] };

export const EMPTY_BUILD_CATALOG: BuildCatalog = {
  catalog_version: "",
  parts: [],
  colors: [],
};

export const EMPTY_BUILD_CATALOG_PART_PAGE: BuildCatalogPartPage = {
  kit_id: "",
  kit_version: 0,
  kit_name: "",
  catalog_version: "",
  profile_total: 0,
  filtered_total: 0,
  categories: [],
  parts: [],
};

export const EMPTY_LDRAW_CATALOG_SYNC_STATUS: LDrawCatalogSyncStatus = {
  enabled: false,
  can_manage: false,
  kit_id: "",
  catalog_version: "",
  target_part_count: 0,
  stored_part_count: 0,
  progress_part_count: 0,
  status: "idle",
};

export const EMPTY_BRICK_INVENTORY: BrickInventory = {
  configured: false,
  catalog_version: "",
  revision: 0,
  items: [],
};

export const BuildProgressSchema = z
  .object({
    id: z.string().min(1),
    current_step: z.number().int().nonnegative(),
    completed_at: z.string().nullable(),
    revision: z.number().int().nonnegative(),
    step_count: z.number().int().positive(),
  })
  .refine((v) => v.current_step <= v.step_count, "Invalid progress step");
export const BuildSummarySchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  prompt: z.string(),
  archetype: z.string(),
  part_count: z.number().int().nonnegative(),
  step_count: z.number().int().positive(),
  created_at: z.string(),
  progress: BuildProgressSchema,
});
export const BuildSummaryListSchema = z.object({
  creations: z.array(BuildSummarySchema),
});
export type BuildProgress = z.infer<typeof BuildProgressSchema>;
export type BuildSummary = z.infer<typeof BuildSummarySchema>;
export interface BuildProgressInput {
  current_step: number;
  expected_revision: number;
  completed?: boolean;
}
