import { it, expect } from "vitest";
import {
  advance,
  blankIndex,
  groups,
  hits,
  lessons,
  loadLibrary,
  paginate,
  pool,
  puzzle,
  readings,
  worksheet,
} from "./lesson";
import { bits, maskedPart, validGlyph } from "./mask";
import { readLibrary, readProgress } from "./schemas";
import { parseWorkspaceList } from "../workspace/schema";

// A cold CI run imports the full glyph library and checks all 976 masks.
it("loads every reviewed mask and every lesson occurrence", { timeout: 30_000 }, async () => {
  const lib = await loadLibrary();
  expect(Object.keys(lib)).toHaveLength(442);
  expect(Object.values(lib).flatMap((g) => g.instances)).toHaveLength(976);
  for (const g of Object.values(lib)) {
    expect(validGlyph(g), g.ch).toBe(true);
    for (const p of g.instances) expect(maskedPart(p, bits(p))).toEqual(p);
  }
  const items = lessons.flatMap((l) => pool(l.lesson, "mix"));
  expect(items).toHaveLength(772);
  expect(new Set(items).size).toBe(707);
  for (const text of items) {
    const q = puzzle(text, lib);
    expect(q.options).toHaveLength(q.target.flatMap((g) => g.parts).length + 2);
    expect(readings(text)).toHaveLength(Array.from(text).length);
  }
  expect(readings("参差")).toEqual(["cēn", "cī"]);
  expect(pool(12, "mix")[0]).toBe("抱");
  expect(advance(["德", "低", "貌"], true)).toEqual(["低", "貌", "德"]);
  for (const ch of ["束", "丸", "礼"]) {
    const p = groups(ch, lib)[0]!.parts[0]!;
    const b = p.part.bbox;
    expect(hits(p, 0, (b[0]! + b[2]!) / 2, (b[1]! + b[3]!) / 2)).toBe(true);
    expect(hits(p, 1, 0.5, 0.5)).toBe(false);
  }
});
it("uses one immutable plan for questions and answers", async () => {
  const lib = await loadLibrary();
  let valid = 0;
  for (const n of [0, ...lessons.map((l) => l.lesson)])
    for (const mode of ["random", "top", "bottom", "left", "right"] as const)
      for (const type of ["char", "word", "mix"] as const) {
        const items = pool(n, type).slice(0, 40);
        if (!items.length) continue;
        valid++;
        const sheet = worksheet(items, lib, mode, n);
        const pages = paginate(sheet);
        expect(pages.flat(2)).toEqual(sheet);
        for (const item of pages.flat(2))
          for (const c of item.cells) {
            if (!lib[c.ch]) expect(c.blank).toBe(-1);
            else if (mode !== "random")
              expect(c.blank).toBe(blankIndex(lib[c.ch]!, mode));
          }
      }
  expect(valid).toBe(285);
});
it("rejects malformed study responses and ignores unknown apps", () => {
  expect(() => readLibrary({ revision: 1, data: { 德: {} } })).toThrow();
  expect(() =>
    readProgress({ revision: "1", data: { records: {} } }),
  ).toThrow();
  expect(
    parseWorkspaceList([
      { id: "ok", slug: "a", app_config: { pinned_apps: ["future"] } },
    ])[0]?.app_config,
  ).toBeUndefined();
});
