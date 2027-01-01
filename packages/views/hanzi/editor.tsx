import { useQuery } from "@tanstack/react-query";
import { useState, type PointerEvent } from "react";
import {
  loadLibrary,
  whole,
  bits,
  maskedPart,
  maskUnion,
  libraryOptions,
  parseGlyphFile,
  useLibraryEdit,
  validGlyph,
  type Glyph,
  type Library,
  type Part,
} from "@chimii/core/hanzi";
import { bitmap, Ink } from "./ink";
import { Book, download, FileInput, useCopy } from "./shared";
const colors = [
  "#ff0000",
  "#0000ff",
  "#00c853",
  "#ffb300",
  "#ff4081",
  "#7c4dff",
];
function getInk(src: CanvasImageSource) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 160;
  const ctx = cv.getContext("2d")!;
  ctx.drawImage(src, 0, 0, 160, 160);
  const data = ctx.getImageData(0, 0, 160, 160).data;
  const mask = new Uint8Array(3200);
  for (let j = 0; j < 25600; j++)
    if (
      data[j * 4 + 3]! > 96 &&
      data[j * 4]! + data[j * 4 + 1]! + data[j * 4 + 2]! < 650
    )
      mask[j >> 3] = mask[j >> 3]! | (128 >> j % 8);
  return mask;
}
function source(g: Glyph) {
  return g.instances.some((p) => p.mask)
    ? maskUnion(g)
    : getInk(bitmap(g.ch, whole(g.ch).instances[0]!));
}
const rawPart = (label: string, i: number): Part => ({
  label,
  color: colors[i % colors.length]!,
  bbox: [0, 0, 1, 1],
  area: 0,
  mask: null,
});
export function Editor({
  ws,
  owner,
  profile,
  library,
  changes,
  revision,
}: {
  ws: string;
  owner: string;
  profile: string;
  library: Library;
  changes: Library;
  revision: number;
}) {
  const t = useCopy();
  const drafts = useQuery(libraryOptions(ws, owner, profile, true));
  const save = useLibraryEdit(ws, owner, profile);
  const draft = useLibraryEdit(ws, owner, profile, true);
  const [value, setValue] = useState("驰"),
    [g, set] = useState<Glyph>(() => library["驰"]!);
  const [ink, setInk] = useState<Uint8Array>(() => source(g));
  const [dirty, mark] = useState(false),
    [which, select] = useState(0),
    [cut, tool] = useState(false);
  const [msg, say] = useState("");
  const [rect, draw] = useState<number[] | null>(null);
  const busy = save.isPending || draft.isPending;
  const allowed = validGlyph(g, ink);
  const loaded = g.ch;
  function ok() {
    return !dirty || confirm(t("dirty"));
  }
  function load(ch: string, d?: Glyph, force = false) {
    if (!/^\p{Script=Han}$/u.test(ch)) {
      say(t("invalid"));
      return;
    }
    if (!force && !ok()) return;
    const base = library[ch] ?? whole(ch);
    setValue(ch);
    set(d ?? base);
    setInk(
      d?.reference
        ? bits({ ...rawPart(ch, 0), mask: d.reference })
        : source(d && validGlyph(d) ? d : base),
    );
    mark(false);
    select(0);
    say("");
    tool(false);
  }
  function change(next: Glyph) {
    set(next);
    mark(true);
    say("");
  }
  function update(i: number, part: Part) {
    change({
      ...g,
      instances: g.instances.map((p, j) => (j === i ? part : p)),
    });
  }
  function pos(e: PointerEvent) {
    const b = e.currentTarget.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (e.clientX - b.x) / b.width)),
      Math.min(1, Math.max(0, (e.clientY - b.y) / b.height)),
    ] as const;
  }
  function down(e: PointerEvent) {
    const [x, y] = pos(e);
    if (cut) {
      e.currentTarget.setPointerCapture(e.pointerId);
      draw([x, y, x, y]);
      return;
    }
    const index = Math.floor(y * 160) * 160 + Math.floor(x * 160);
    const i = g.instances.findIndex(
      (p) => (bits(p)[index >> 3]! & (128 >> index % 8)) !== 0,
    );
    if (i >= 0) select(i);
  }
  function end(e: PointerEvent) {
    if (!rect) return;
    const [x, y] = pos(e);
    draw(null);
    const left = Math.min(x, rect[0]!),
      right = Math.max(x, rect[0]!),
      top = Math.min(y, rect[1]!),
      bottom = Math.max(y, rect[1]!);
    if (right - left < 0.015 || bottom - top < 0.015) return;
    const pick = new Uint8Array(3200);
    for (let i = 0; i < 25600; i++) {
      const a = ((i % 160) + 0.5) / 160,
        b = (Math.floor(i / 160) + 0.5) / 160;
      if (a >= left && a <= right && b >= top && b <= bottom)
        pick[i >> 3] = pick[i >> 3]! | (ink[i >> 3]! & (128 >> i % 8));
    }
    if (!pick.some(Boolean)) {
      say(t("invalid"));
      return;
    }
    const slot = g.instances[which]?.mask === null && !g.whole ? which : -1;
    const part = maskedPart(
      slot >= 0
        ? g.instances[slot]!
        : rawPart(
            t("piece", { n: g.instances.length + 1 }),
            g.instances.length,
          ),
      pick,
    );
    const rest = g.instances.flatMap((p, i) => {
      if (i === slot || g.whole) return [];
      if (!p.mask) return [p];
      const next = maskedPart(
        p,
        bits(p).map((v, j) => v & ~pick[j]!),
      );
      return next.mask ? [next] : [];
    });
    if (rest.length >= 16) {
      say(t("invalid"));
      return;
    }
    change({ ...g, whole: false, instances: [...rest, part] });
    select(rest.length);
  }
  async function image(file: File) {
    if (!ok()) return;
    try {
      const bmp = await createImageBitmap(file);
      const mask = getInk(bmp);
      bmp.close();
      if (!mask.some(Boolean)) throw Error();
      setInk(mask);
      change({ ...g, whole: false, instances: [] });
      tool(true);
      select(0);
    } catch {
      say(t("invalid"));
    }
  }
  async function store(mode: "draft" | "save" | "restore", items?: Glyph[]) {
    try {
      if (mode === "restore" && !confirm(t("confirmRestore"))) return;
      if (mode === "draft") {
        await draft.mutateAsync({
          chars: [
            {
              ...g,
              reference: maskedPart(rawPart(g.ch, 0), ink).mask ?? undefined,
            },
          ],
          revision: drafts.data!.revision,
        });
      } else {
        const response = await save.mutateAsync(
          mode === "restore"
            ? { remove: loaded, revision }
            : {
                chars: items ?? [
                  {
                    ...g,
                    reference:
                      maskedPart(rawPart(g.ch, 0), ink).mask ?? undefined,
                  },
                ],
                revision,
              },
        );
        if (mode === "restore") {
          load(loaded, (await loadLibrary())[loaded] ?? whole(loaded), true);
        } else if (items && response.data[loaded])
          load(loaded, response.data[loaded], true);
      }
      mark(false);
      say(t(mode === "draft" ? "draftSaved" : "saved"));
    } catch {
      say(t("failed"));
    }
  }
  async function importFile(f: File) {
    if (!ok()) return;
    try {
      const rows = parseGlyphFile(JSON.parse(await f.text()));
      if (new Set(rows.map((row) => row.ch)).size !== rows.length)
        throw Error();
      if (rows.some((row) => !validGlyph(row) || row.reference)) {
        if (!drafts.data || !confirm(t("draftImport", { n: rows.length })))
          return;
        await draft.mutateAsync({
          chars: rows,
          revision: drafts.data.revision,
        });
        load(rows[0]!.ch, rows[0], true);
        say(t("draftSaved"));
        return;
      }
      if (
        confirm(
          t("confirmImport", {
            n: rows.length,
            w: rows.filter((row) => changes[row.ch]).length,
          }),
        )
      )
        await store("save", rows);
    } catch {
      say(t("invalid"));
    }
  }
  const basePart = maskedPart(rawPart(loaded, 0), ink);
  return (
    <>
      <p>{t("audit")}</p>
      <div className="hz-row">
        <Book />
        <input
          aria-label={t("glyph")}
          placeholder={t("glyph")}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          list="hz-overrides"
        />
        <datalist id="hz-overrides">
          {[
            ...new Set([
              ...Object.keys(changes),
              ...Object.keys(drafts.data?.data ?? {}),
            ]),
          ].map((ch) => (
            <option key={ch}>{ch}</option>
          ))}
        </datalist>
        <button onClick={() => load(value)}>{t("show")}</button>
        {drafts.data?.data[value] && (
          <button onClick={() => load(value, drafts.data?.data[value])}>
            {t("loadDraft")}
          </button>
        )}
        <FileInput label={t("image")} open={image} accept="image/*" />
      </div>
      <p>{t("editHelp")}</p>
      <fieldset disabled={busy} className="hz-edit">
        <div>
          <div className="hz-row">
            <button aria-pressed={!cut} onClick={() => tool(false)}>
              {t("pick")}
            </button>
            <button aria-pressed={cut} onClick={() => tool(true)}>
              {t("draw")}
            </button>
          </div>
          <div
            className="hz-grid hz-board"
            onPointerDown={down}
            onPointerMove={(e) => {
              if (rect) draw([rect[0]!, rect[1]!, ...pos(e)]);
            }}
            onPointerUp={end}
            onPointerCancel={() => draw(null)}
          >
            <div className="hz-ghost">
              <Ink ch={loaded} parts={[basePart]} color={false} />
            </div>
            <Ink ch={loaded} parts={g.instances.filter((p) => p.mask)} />
            {[rect ?? (!cut ? g.instances[which]?.bbox : undefined)].map(
              (b) =>
                b && (
                  <i
                    key="box"
                    style={{
                      left: Math.min(b[0]!, b[2]!) * 100 + "%",
                      top: Math.min(b[1]!, b[3]!) * 100 + "%",
                      width: Math.abs(b[2]! - b[0]!) * 100 + "%",
                      height: Math.abs(b[3]! - b[1]!) * 100 + "%",
                    }}
                  />
                ),
            )}
          </div>
          <div className="hz-row">
            {t("preview")} · {loaded}
            <div className="hz-grid hz-sample">
              <Ink
                ch={loaded}
                parts={g.instances.filter((p) => p.mask || g.whole)}
              />
            </div>
            <label>
              {t("pinyin")}
              <input
                className="hz-small"
                maxLength={12}
                value={g.pinyin ?? ""}
                onChange={(e) => change({ ...g, pinyin: e.target.value })}
              />
            </label>
          </div>
        </div>
        <div>
          <div className="hz-row">
            <button
              onClick={() => {
                change({ ...g, instances: [], whole: false });
                tool(true);
                select(0);
              }}
            >
              {t("reset")}
            </button>
            <button
              onClick={() => {
                change({ ...g, instances: [basePart], whole: true });
                select(0);
              }}
            >
              {t("whole")}
            </button>
            <button
              disabled={g.instances.length >= 16}
              onClick={() => {
                const list = g.whole ? [] : g.instances;
                select(list.length);
                tool(true);
                change({
                  ...g,
                  whole: false,
                  instances: [
                    ...list,
                    rawPart(t("piece", { n: list.length + 1 }), list.length),
                  ],
                });
              }}
            >
              {t("part")}
            </button>
          </div>
          {g.instances.map((p, i) => (
            <div key={i} className="hz-row hz-part">
              <button aria-pressed={i === which} onClick={() => select(i)}>
                {i + 1}
              </button>
              <select
                aria-label={t("category")}
                value={p.category ?? "component"}
                onChange={(e) => update(i, { ...p, category: e.target.value })}
              >
                {(["component", "radical", "stroke"] as const).map((k) => (
                  <option value={k} key={k}>
                    {t(k)}
                  </option>
                ))}
              </select>
              <input
                type="color"
                aria-label={t("color")}
                value={p.color}
                onChange={(e) => update(i, { ...p, color: e.target.value })}
              />
              <input
                value={p.label}
                aria-label={t("label")}
                maxLength={30}
                onFocus={() => select(i)}
                onChange={(e) => update(i, { ...p, label: e.target.value })}
              />
              <button
                onClick={() => {
                  select(0);
                  change({
                    ...g,
                    whole: false,
                    instances: g.instances.filter((_, j) => i !== j),
                  });
                }}
              >
                {t("remove")}
              </button>
            </div>
          ))}
          {!allowed && <p>{t("unready")}</p>}
          <div className="hz-row">
            <button
              className="hz-primary"
              disabled={!allowed}
              onClick={() => store("save")}
            >
              {t("save")}
            </button>
            <button disabled={!drafts.data} onClick={() => store("draft")}>
              {t("draft")}
            </button>
            <button
              disabled={!changes[loaded]}
              onClick={() => store("restore")}
            >
              {t("restore")}
            </button>
          </div>
        </div>
      </fieldset>
      <p role="status">{msg}</p>
      <div className="hz-row">
        <button
          onClick={() =>
            download(t("parent"), {
              meta: { count: Object.keys(changes).length },
              chars: Object.values(changes),
            })
          }
        >
          {t("export")} JSON
        </button>
        <FileInput
          label={t("import") + " JSON"}
          accept=".json"
          open={importFile}
        />
      </div>
    </>
  );
}
