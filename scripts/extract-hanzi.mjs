// Run against the reviewed single-file export. Parse literals without executing scripts.
import { readFileSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
const source = readFileSync(process.argv[2], "utf8").split(/\r?\n/);
function data(name) {
  return JSON.parse(
    source
      .find((line) => line.startsWith("const " + name + "="))
      .slice(name.length + 7)
      .replace(/;$/, ""),
  );
}
const { meta, chars, words } = data("DATA");
const lessonIDs = (c) => String(c.les).match(/\d+/g).map(Number);
const lessons = [...new Set(chars.flatMap(lessonIDs))]
  .sort((a, b) => a - b)
  .map((lesson) => ({
    lesson,
    chars: chars
      .filter((c) => lessonIDs(c).includes(lesson))
      .sort(
        (a, b) => (a.idx || 0) - (b.idx || 0) || a.c.localeCompare(b.c, "zh"),
      )
      .map((c) => c.c),
    words: words.find((g) => g.l === lesson)?.w ?? [],
  }));
const book = {
  id: meta.id,
  lessons,
  chars: { ...data("PYC"), 勒: "lè", 禁: "jīn", 萎: "wěi" },
  words: {
    勒马: ["lè", "mǎ"],
    勾勒: ["gōu", "lè"],
    单薄: ["dān", "bó"],
    薄饼: ["báo", "bǐng"],
    薄荷: ["bò", "he"],
    ...data("PYW"),
  },
};
const glyphs = data("AUDIT_DATA").chars.map(({ ch, whole, instances }) => ({
  ch,
  whole,
  instances: instances.map(({ label, color, bbox, mask, area }) => ({
    label,
    color,
    bbox,
    mask: { w: mask.w, h: mask.h, b64: mask.b64 },
    area,
  })),
}));
assert.deepEqual(
  [
    book.id,
    lessons.length,
    chars.length,
    words.flatMap((g) => g.w).length,
    glyphs.length,
    glyphs.flatMap((g) => g.instances).length,
  ],
  ["g6s1", 19, 492, 215, 442, 976],
);
for (const [name, value] of Object.entries({ g6s1: book, glyphs }))
  writeFileSync(
    new URL("../packages/core/hanzi/" + name + ".json", import.meta.url),
    JSON.stringify(value, null, 1) + "\n",
  );
