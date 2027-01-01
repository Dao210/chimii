import { fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { renderWithI18n } from "../../test/i18n";
import { BuildResult } from "./build-result";
import { BuildHandlingStep } from "./build-handling-step";
import { BuildSceneDetails } from "./build-scene-details";
import type { BuildEvidence } from "@chimii/core/build";
import { EMPTY_BUILD_CREATION } from "@chimii/core/build/schemas";
const { getProgress, saveProgress } = vi.hoisted(() => ({ getProgress: vi.fn(), saveProgress: vi.fn() }));
vi.mock("@chimii/core/hooks", () => ({ useWorkspaceId: () => "w" }));
vi.mock("@chimii/core/api", () => ({ api: { getBuildProgress: getProgress, updateBuildProgress: saveProgress, getBrickInventory: async () => null } }));
vi.mock("./build-model-viewer", () => ({ BuildModelViewer: () => <div>model</div> }));

describe("assembly repair details", () => {
  it("shows the grip, direction of a table slide and handoff before pressing", () => {
    const plan = {
      ...EMPTY_BUILD_CREATION.build_plan,
      parts: { b: { id: "b", name: "Brick", category: "brick", ldraw_id: "3003.dat", studs_x: 2, studs_z: 2, plates_y: 3, quantity: 2 } },
      placements: [
        { id: "floor", part_id: "b", x: 0, y: 0, z: 0, rotation: 0, color: 4, step: 1, module: "base" },
        { id: "span", part_id: "b", x: 0, y: 3, z: 0, rotation: 0, color: 4, step: 2, module: "base", press: { x: 0.5, z: 0.5 } },
      ],
      handling: {
        profile: { peak_n: 35, press_limit_n: 35, finger_mm: 14, max_span_mm: 65, stroke_mm: 1.8, clearance_mm: 0.5 },
        steps: [
          { placement_id: "floor", grip: "side" as const, axis: "x" as const, offset: 0.5, slide_x: -2 },
          { placement_id: "span", grip: "stud" as const, axis: "z" as const, offset: 1.5, hold_until_press: true },
        ],
      },
    };
    const view = renderWithI18n(<><BuildHandlingStep plan={plan} step={1} /><BuildHandlingStep plan={plan} step={2} /></>);
    try {
      expect(screen.getAllByRole("img", { name: /purple grip points/ })).toHaveLength(2);
      expect(screen.getByText(/slide 2 spaces ←/)).toBeVisible();
      expect(screen.getByText(/Keep holding it/)).toBeVisible();
    } finally {
      view.unmount();
    }
  });
  it.each([
    ["retile", "Replaced 29 bricks with 33"],
    ["reorder", "Adjusted the building order"],
    ["press", "Adjusted the press points"],
  ] as const)("shows a verified %s repair", (method, label) => {
    const qc = new QueryClient();
    const evidence: BuildEvidence = {
      objects: 1, modules: 1, geometry: "checked", steps: "per_brick_vertical_insertion_press_release",
      semantic: "unreviewed", physical: "not_tested", retail_colors: "not_verified", requirements: [],
      assembly: { profile: "upright-stud-assembly-v1", checked: 295, pressed: 274, press_n: 1, clutch_per_stud_n: 0.98, maximum_residual: 0, maximum_pull_ratio: 0.6 },
      assembly_repair: {
        method, reason: "press", step: 219, placement_id: "old",
        ...(method === "retile" ? { original_parts: 291, removed: 29, added: 33 } : { original_parts: 295, removed: 0, added: 0 }),
      },
    };
    const plan = EMPTY_BUILD_CREATION.build_plan;
    const creation = { ...EMPTY_BUILD_CREATION, build_plan: { ...plan, validation: { ...plan.validation, buildable: true, evidence } } };
    const view = renderWithI18n(
      <QueryClientProvider client={qc}><BuildSceneDetails creation={creation} /></QueryClientProvider>,
    );
    try {
      expect(screen.getByText(label, { exact: false })).toBeVisible();
    } finally {
      view.unmount();
      qc.clear();
    }
  });
});

describe("saved build progress", () => {
  it("leaves preview unsaved, persists building steps and requires explicit completion", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    let progress = { id: "c", current_step: 0, revision: 0, completed_at: null as string | null, step_count: 2 };
    getProgress.mockImplementation(async () => progress);
    saveProgress.mockImplementation(async (_id, input) => {
      progress = { ...progress, current_step: input.current_step, revision: progress.revision + 1, completed_at: input.completed ? "now" : null };
      return progress;
    });
    const view = renderWithI18n(
      <QueryClientProvider client={qc}>
        <BuildResult creation={{ ...EMPTY_BUILD_CREATION, id: "c", title: "Robot", validation: { ...EMPTY_BUILD_CREATION.validation, step_count: 2 } }} />
      </QueryClientProvider>,
    );
    try {
      await waitFor(() => expect(screen.getByRole("button", { name: "Start building" })).toBeEnabled());
      fireEvent.click(screen.getByRole("button", { name: "Go to previous step" }));
      expect(saveProgress).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Start building" }));
      await screen.findByText("Saved at step 1");
      fireEvent.click(screen.getByRole("button", { name: "Go to next step" }));
      await screen.findByText("Saved at step 2");
      expect(progress.completed_at).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "I finished building" }));
      await screen.findByText("Completed");
      expect(saveProgress).toHaveBeenLastCalledWith("c", { current_step: 2, expected_revision: 2, completed: true });
    } finally {
      view.unmount();
      qc.clear();
    }
  });
});
