import type { BuildPlan } from "@chimii/core/build";
import { useT } from "../../i18n";

// Fixed top view. Coordinates are in the plan grid, independent of the 3D camera.
export function BuildHandlingStep({ plan, step }: { plan: BuildPlan; step: number }) {
  const { t } = useT("build");
  const action = plan.handling?.steps[step - 1];
  const brick = plan.placements[step - 1];
  if (!action || !brick || action.placement_id !== brick.id || !plan.handling) return null;
  const spec = plan.parts[brick.part_id];
  if (!spec) return null;
  const rotated = brick.rotation % 180 !== 0;
  const w = rotated ? spec.studs_z : spec.studs_x;
  const d = rotated ? spec.studs_x : spec.studs_z;
  const dx = action.slide_x ?? 0;
  const dz = action.slide_z ?? 0;
  const xGrip = action.axis === "x";
  const studs = action.grip === "stud";
  const offset = action.offset - (xGrip ? brick.z - dz : brick.x - dx);
  const span = xGrip ? w : d;
  const r = plan.handling.profile.finger_mm / 16;
  const pad = r - (studs ? 0.2 : 0);
  const margin = r * 2 + 0.2;
  const direction = dx ? (dx > 0 ? "→" : "←") : dz > 0 ? "↓" : "↑";
  return <div className="mt-2 flex flex-wrap items-center gap-3">
    <svg role="img" aria-label={t($ => $.scene_grip_map)}
      className="h-24 w-28 shrink-0 rounded-md bg-white"
      viewBox={[-margin, -margin, w + 2 * margin, d + 2 * margin].join(" ")}>
      <rect width={w} height={d} rx=".12" fill="#ffe2a9" stroke="#955308" strokeWidth=".07" />
      {Array.from({ length: w * d }, (_, i) =>
        <circle key={i} cx={i % w + 0.5} cy={Math.floor(i / w) + 0.5} r=".29" stroke="#955308" strokeWidth=".045" fill="#fff3dd" />)}
      {[-pad, span + pad].map(value =>
        <circle key={value} cx={xGrip ? value : offset} cy={xGrip ? offset : value}
          r={r} fill="#ecdfff" stroke="#713bb6" strokeWidth=".08" />)}
      {brick.press && <circle cx={brick.press.x - brick.x} cy={brick.press.z - brick.z}
        r=".32" fill="#00efff" stroke="#123047" strokeWidth=".08" />}
    </svg>
    <div className="min-w-32 flex-1 space-y-1 text-xs leading-5">
      <p>{t($ => studs ? $.scene_grip_studs : $.scene_grip_sides)}</p>
      {dx || dz
        ? <p>{t($ => $.scene_grip_slide, { direction, distance: Math.abs(dx || dz) })}</p>
        : brick.press && <p>{t($ => action.hold_until_press ? $.scene_grip_hold : $.scene_grip_release)}</p>}
    </div>
  </div>;
}
