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
  whole,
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
        const { pages } = paginate(sheet);
        expect(pages).toHaveLength(1);
        expect(pages.flat(2)).toEqual(sheet);
        for (const item of pages.flat(2))
          for (const c of item.cells) {
            if (!lib[c.ch]) expect(c.blank).toBe(0);
            else if (mode !== "random")
              expect(c.blank).toBe(blankIndex(lib[c.ch]!, mode));
          }
      }
  expect(valid).toBe(285);
});
it("blanks the entire single-part glyph in every worksheet mode", async () => {
  const lib = await loadLibrary();
  const words = ["肃立", "央求", "以及", "骏马"];
  for (const mode of ["random", "top", "bottom", "left", "right"] as const) {
    const sheet = worksheet(words, { ...lib, 马: whole("马") }, mode, 0);
    for (const item of sheet.slice(0, 3)) {
      expect(item.cells.map((cell) => cell.blank)).toEqual([0, 0]);
      expect(item.py).toEqual(readings(item.text));
    }
    const [jun, ma] = sheet[3]!.cells;
    expect(ma!.blank).toBe(0);
    const parts = lib["骏"]!.instances;
    expect(parts.length).toBeGreaterThan(1);
    expect(parts[jun!.blank]).toBeDefined();
  }
});
it("keeps 16 mm writing grids for 40 two-character words", () => {
  const pairs = pool(0, "word").filter((w) => w.length === 2).slice(0, 40);
  const { pages, cellMm } = paginate(worksheet(pairs, {}, "random", 0));
  expect(cellMm).toBe(16);
  expect(pages).toHaveLength(1);
  expect(pages[0]).toHaveLength(8);
  for (const row of pages[0]!) expect(row).toHaveLength(5);
});
it("fits 40 long words on one sheet without splitting or reordering words", () => {
  const words = pool(0, "word");
  const longest = words.sort((a, b) => b.length - a.length).slice(0, 40);
  for (const texts of [longest, Array<string>(40).fill("一心一意")]) {
    const items = worksheet(texts, {}, "random", 0);
    const { pages, cellMm, rowMm, rowGapMm } = paginate(items);
    expect(pages).toHaveLength(1);
    expect(pages.flat(2)).toEqual(items);
    expect(cellMm).toBeGreaterThanOrEqual(10);
    const rows = pages[0]!.length;
    expect(14 + rows * rowMm + (rows - 1) * rowGapMm).toBeLessThanOrEqual(273);
  }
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
