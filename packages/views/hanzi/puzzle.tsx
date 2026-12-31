import { useMemo, useRef, useState, type PointerEvent } from "react";
import {
  hits,
  puzzle,
  readings,
  type Piece,
  type Library,
} from "@chimii/core/hanzi";
import { Animation, Ink } from "./ink";
import { useCopy } from "./shared";

export function Puzzle({
  text,
  library,
  onResult,
  onNext,
  busy,
}: {
  text: string;
  library: Library;
  onResult: (wrong: boolean) => void;
  onNext: (repeat: boolean) => void;
  busy: boolean;
}) {
  const t = useCopy();
  const q = useMemo(() => puzzle(text, library), [text, library]);
  const [placed, setPlaced] = useState<string[]>([]),
    [wrong, setWrong] = useState(false),
    [error, setError] = useState(0),
    [hint, setHint] = useState(false);
  const anchor = useRef<{ x: number; y: number; drag: boolean } | null>(null);
  const completed = useRef(false);
  const py = readings(text, library);
  const targets = q.target.flatMap((g) => g.parts);
  const win = placed.length === targets.length;
  const zones = useRef<(HTMLDivElement | null)[]>([]);
  function tryPiece(piece: Piece, drop?: { x: number; y: number }) {
    if (completed.current || placed.includes(piece.pid) || busy) return;
    const zone = zones.current[piece.index]?.getBoundingClientRect();
    const ok = drop
      ? zone &&
        hits(
          piece,
          piece.index,
          (drop.x - zone.left) / zone.width,
          (drop.y - zone.top) / zone.height,
        )
      : targets.find((p) => !placed.includes(p.pid))?.pid === piece.pid;
    if (!ok) {
      if (!wrong) onResult(true);
      setError((n) => n + 1);
      setWrong(true);
      return;
    }
    setError(0);
    setPlaced([...placed, piece.pid]);
    if (placed.length + 1 === targets.length) {
      completed.current = true;
      if (!wrong) onResult(false);
    }
  }
  function release(e: PointerEvent<HTMLButtonElement>, p: Piece) {
    const drag = anchor.current;
    anchor.current = null;
    e.currentTarget.style.transform = "";
    e.currentTarget.style.zIndex = "";
    if (!drag || e.type === "pointercancel") return;
    tryPiece(p, drag.drag ? { x: e.clientX, y: e.clientY } : undefined);
  }
  return (
    <>
      <div hidden={hint}>
        <div className="hz-py hz-center">{py.join(" ")}</div>
        <div className="hz-grids" key={error} data-error={error > 0}>
          {q.target.map(({ ch, parts }, i) => {
            const done = parts.filter((p) => placed.includes(p.pid));
            return (
              <div key={i} className="hz-letter">
                {q.target.length > 1 && <span>{py[i]}</span>}
                <div
                  ref={(el) => {
                    zones.current[i] = el;
                  }}
                  className="hz-grid"
                  data-complete={done.length === parts.length}
                >
                  <Ink ch={ch} parts={done.map((p) => p.part)} />
                </div>
              </div>
            );
          })}
        </div>
        <p role="status" className={error ? "hz-bad" : "hz-center"}>
          {win
            ? (wrong ? t("repeatLater") : t("won")) + " " + text
            : error
              ? t("again")
              : t("place")}
        </p>
        <div className="hz-tray">
          {q.options.map((p, i) => (
            <button
              key={p.pid}
              aria-label={t("piece", { n: i + 1 })}
              disabled={busy || placed.includes(p.pid)}
              onClick={(e) => {
                if (e.detail === 0) tryPiece(p);
              }}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                anchor.current = { x: e.clientX, y: e.clientY, drag: false };
              }}
              onPointerMove={(e) => {
                const a = anchor.current;
                if (!a || !e.currentTarget.hasPointerCapture(e.pointerId))
                  return;
                const dx = e.clientX - a.x,
                  dy = e.clientY - a.y;
                if (Math.hypot(dx, dy) > 6) a.drag = true;
                if (a.drag) {
                  e.currentTarget.style.zIndex = "3";
                  e.currentTarget.style.transform = `translate(${dx}px,${dy}px)`;
                }
              }}
              onPointerCancel={(e) => release(e, p)}
              onPointerUp={(e) => release(e, p)}
            >
              <Ink ch={p.ch} parts={[p.part]} crop />
            </button>
          ))}
        </div>
      </div>
      {hint && <Animation text={text} library={library} />}
      <div className="hz-row hz-center">
        <button onClick={() => setHint(!hint)}>
          {hint ? t("back") : t("hint")}
        </button>
        {!hint && (
          <button
            className="hz-primary"
            disabled={busy}
            onClick={() => onNext(!win || wrong)}
          >
            {t("next")} →
          </button>
        )}
      </div>
    </>
  );
}
