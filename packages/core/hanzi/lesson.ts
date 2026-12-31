import book from "./g6s1.json";
import type { Glyph, Library, Part, Records, StudyRecord } from "./schemas";
export const lessons = book.lessons;
export const gradeId = book.id;
export const allChars = [...new Set(lessons.flatMap((l) => l.chars))];
export const allWords = lessons.flatMap((l) => l.words);
const chars: Record<string, string> = book.chars;
const words: Record<string, string[]> = book.words;
export const studyKey = (text: string) =>
  (Array.from(text).length === 1 ? "char:" : "word:") + text;
export function readings(text: string, library: Library = {}) {
  return (
    words[text] ?? Array.from(text, (c) => library[c]?.pinyin || chars[c] || c)
  );
}
export function sourceLessons(text: string) {
  return lessons
    .filter((l) => l.chars.includes(text) || l.words.includes(text))
    .map((l) => l.lesson);
}
export type Filter = "char" | "word" | "mix";
export function pool(lesson: number, kind: Filter, custom: string[] = []) {
  if (lesson === -1) return custom;
  const l = lessons.find((i) => i.lesson === lesson);
  return [
    ...(kind === "word" ? [] : (l?.chars ?? allChars)),
    ...(kind === "char" ? [] : (l?.words ?? allWords)),
  ];
}
export function nextDate(r: StudyRecord) {
  return r.nodes.find((n) => !n.done)?.d;
}
export function dueToday(r: StudyRecord, today: string) {
  const day = nextDate(r);
  return !!day && day <= today && r.lastDone !== today;
}
export function dueQueue(records: Records, today: string) {
  return Object.values(records)
    .filter((r) => r.gradeIds.includes(gradeId) && dueToday(r, today))
    .sort(
      (a, b) =>
        nextDate(a)!.localeCompare(nextDate(b)!) ||
        a.text.localeCompare(b.text, "zh"),
    )
    .map((r) => r.text);
}
export function advance(queue: string[], again: boolean) {
  const [first, ...rest] = queue;
  return again && first ? [...rest, first] : rest;
}
export function shuffle<T>(items: T[]) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export async function loadLibrary(): Promise<Library> {
  const { default: raw } = await import("./glyphs.json");
  const data: Library = {};
  for (const g of raw) data[g.ch] = g;
  return data;
}
export function whole(ch: string): Glyph {
  return {
    ch,
    whole: true,
    instances: [
      { label: ch, color: "#253E39", area: 0, mask: null, bbox: [0, 0, 1, 1] },
    ],
  };
}
export function groups(text: string, library: Library) {
  return Array.from(text, (ch, index) => {
    const glyph = library[ch] ?? whole(ch);
    return {
      ch,
      parts: glyph.instances.map((part, i) => ({
        index,
        ch,
        part,
        pid: `${index}-${i}`,
      })),
    };
  });
}
export type Piece = ReturnType<typeof groups>[number]["parts"][number];
export function puzzle(text: string, library: Library) {
  const target = groups(text, library);
  const other = shuffle(
    Object.keys(library).filter(
      (ch) => !text.includes(ch) && !library[ch]!.whole,
    ),
  ).slice(0, 2);
  const distractors = other.map((ch, i) => ({
    ...shuffle(groups(ch, library)[0]!.parts)[0]!,
    index: -1,
    pid: "d" + i,
  }));
  return {
    target,
    options: shuffle([...target.flatMap((g) => g.parts), ...distractors]),
  };
}
export function hits(piece: Piece, index: number, x: number, y: number) {
  const b = piece.part.bbox;
  return (
    piece.index === index &&
    x >= b[0]! &&
    y >= b[1]! &&
    x <= b[2]! &&
    y <= b[3]!
  );
}
export type Blank = "random" | "left" | "top" | "right" | "bottom";
export function blankIndex(g: Glyph, mode: Blank) {
  if (g.whole || g.instances.length < 2) return -1;
  if (mode === "random") return Math.floor(Math.random() * g.instances.length);
  const axis = { left: 0, top: 1, right: 2, bottom: 3 }[mode];
  const score = (p: Part) => p.bbox[axis]! * (axis < 2 ? -1 : 1);
  return g.instances.reduce(
    (best, p, i) => (score(p) > score(g.instances[best]!) ? i : best),
    0,
  );
}
export function worksheet(
  texts: string[],
  library: Library,
  mode: Blank,
  lesson: number,
) {
  return texts.map((text, i) => {
    const l = lessons.find(
      (l) =>
        (!lesson || l.lesson === lesson) &&
        (l.chars.includes(text) || l.words.includes(text)),
    );
    const num = l
      ? (l.chars.includes(text) ? l.chars : l.words).indexOf(text) + 1
      : i + 1;
    return {
      text,
      no: l ? `${l.lesson}-${num}` : String(num),
      py: readings(text, library),
      cells: Array.from(text, (ch) => ({
        ch,
        blank: blankIndex(library[ch] ?? whole(ch), mode),
      })),
    };
  });
}
export type Question = ReturnType<typeof worksheet>[number];
// Dimensions in mm, matching the print CSS. Keep word blocks atomic.
export function paginate(items: Question[]) {
  const pages: Question[][][] = [[[]]];
  let width = 0;
  for (const item of items) {
    const w = 4.2 + item.cells.length * 16 + (item.cells.length - 1) * 0.9;
    let page = pages.at(-1)!;
    if (width + w > 185.8) {
      if (page.length >= 7) {
        page = [[]];
        pages.push(page);
      } else page.push([]);
      width = 0;
    }
    page.at(-1)!.push(item);
    width += w + 12.5;
  }
  return pages;
}
