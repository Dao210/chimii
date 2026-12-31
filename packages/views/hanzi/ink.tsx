import { memo, useEffect, useRef, useState } from "react";
import {
  bits,
  groups,
  readings,
  type Library,
  type Part,
} from "@chimii/core/hanzi";
import { useCopy } from "./shared";
const cache = new WeakMap<Part, HTMLCanvasElement>();
export function bitmap(ch: string, part: Part) {
  const cached = cache.get(part);
  if (cached) return cached;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 160;
  const ctx = cv.getContext("2d")!;
  if (part.mask) {
    const raw = bits(part),
      image = ctx.createImageData(160, 160);
    for (let i = 0; i < 25600; i++)
      if (raw[i >> 3]! & (128 >> i % 8)) image.data[4 * i + 3] = 255;
    ctx.putImageData(image, 0, 0);
  } else {
    ctx.font = '120px "Kaiti SC",STKaiti,KaiTi,serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch, 80, 86);
  }
  cache.set(part, cv);
  return cv;
}
export const Ink = memo(function Ink({
  ch,
  parts,
  color = true,
  blank = -1,
  answer = false,
  crop = false,
}: {
  ch: string;
  parts: Part[];
  color?: boolean;
  blank?: number;
  answer?: boolean;
  crop?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, 320, 320);
    const layer = document.createElement("canvas");
    layer.width = layer.height = 160;
    const pen = layer.getContext("2d")!;
    parts.forEach((part, i) => {
      if (i === blank && !answer) return;
      pen.globalCompositeOperation = "source-over";
      pen.clearRect(0, 0, 160, 160);
      pen.drawImage(bitmap(ch, part), 0, 0);
      pen.globalCompositeOperation = "source-in";
      pen.fillStyle = color ? part.color : "#1c2927";
      pen.fillRect(0, 0, 160, 160);
      ctx.globalAlpha = i === blank ? 0.34 : 1;
      if (crop) {
        const [x, y, r, b] = part.bbox as [number, number, number, number];
        const w = r - x,
          h = b - y,
          k = 294 / Math.max(w, h);
        ctx.drawImage(
          layer,
          x * 160,
          y * 160,
          w * 160,
          h * 160,
          (320 - w * k) / 2,
          (320 - h * k) / 2,
          w * k,
          h * k,
        );
      } else ctx.drawImage(layer, 0, 0, 320, 320);
    });
  }, [ch, parts, color, blank, answer, crop]);
  return <canvas ref={ref} width={320} height={320} aria-hidden="true" />;
});
export function Animation({
  text,
  library,
  compact = false,
}: {
  text: string;
  library: Library;
  compact?: boolean;
}) {
  const t = useCopy();
  const root = useRef<HTMLDivElement>(null);
  const running = useRef<Animation[]>([]);
  const [cycle, setCycle] = useState(0),
    [paused, setPaused] = useState(false),
    [loop, setLoop] = useState(false);
  const repeat = useRef(false);
  const chars = groups(text, library);
  const py = readings(text, library);
  useEffect(() => {
    setPaused(false);
    let elapsed = 500;
    const animations: Animation[] = [];
    const pieces = Array.from(
      root.current!.querySelectorAll<HTMLElement>(".hz-layer"),
    );
    function phase(back: boolean) {
      pieces.forEach((el, i) => {
        const end = `translate(${el.dataset.dx}%, -114%)`;
        const travel = back ? 600 : 580;
        const timing: KeyframeAnimationOptions = {
          duration: travel,
          delay: elapsed,
          fill: "forwards",
          easing: "cubic-bezier(.22,.76,.28,1)",
        };
        animations.push(
          el.animate(
            [
              { transform: back ? end : "none" },
              { transform: back ? "none" : end },
            ],
            timing,
          ),
        );
        animations.push(
          el.animate(
            [
              { filter: back ? "none" : "brightness(0)" },
              { filter: back ? "brightness(0)" : "none" },
            ],
            { ...timing, duration: 260, delay: elapsed + (back ? 340 : 0) },
          ),
        );
        elapsed +=
          travel +
          (back && el.parentElement === pieces[i + 1]?.parentElement
            ? 120
            : 300);
      });
    }
    phase(false);
    elapsed += 250;
    phase(true);
    const timer = root.current!.animate([{ opacity: 1 }, { opacity: 1 }], {
      duration: elapsed + 150,
    });
    animations.push(timer);
    timer.onfinish = () => {
      if (repeat.current) setCycle((n) => n + 1);
    };
    running.current = animations;
    return () => {
      timer.onfinish = null;
      animations.forEach((a) => a.cancel());
    };
  }, [text, cycle, library]);
  return (
    <div className="hz-anim">
      <div ref={root} className="hz-theatre" aria-label={text}>
        {chars.map(({ ch, parts }, i) => {
          const widths = parts.map((p) => p.part.bbox[2]! - p.part.bbox[0]!);
          const width =
            widths.reduce((a, b) => a + b, 0) + (widths.length - 1) * 0.14;
          const span = Math.max(width, 1);
          let left = (1 - width) / 2;
          return (
            <div
              className="hz-act"
              key={i}
              style={{
                flex: span,
                maxWidth: `${(compact ? 115 : 190) * span}px`,
              }}
            >
              <div className="hz-plane" style={{ width: `${100 / span}%` }}>
                {parts.map(({ part, pid }, idx) => {
                  const dx = left - part.bbox[0]!;
                  left += widths[idx]! + 0.14;
                  return (
                    <div className="hz-layer" data-dx={dx * 100} key={pid}>
                      <Ink ch={ch} parts={[part]} />
                    </div>
                  );
                })}
              </div>
              <div className="hz-py">{py[i]}</div>
            </div>
          );
        })}
      </div>
      {!compact && (
        <div className="hz-row hz-center">
          <button onClick={() => setCycle((n) => n + 1)}>{t("play")}</button>
          <button
            onClick={() => {
              if (running.current.at(-1)?.playState === "finished") {
                setCycle((n) => n + 1);
                return;
              }
              // Calling play on finished layers would restart the first parts.
              for (const a of running.current) {
                if (paused && a.playState === "paused") a.play();
                if (!paused && a.playState === "running") a.pause();
              }
              setPaused(!paused);
            }}
          >
            {t(paused ? "resume" : "pause")}
          </button>
          <label>
            <input
              type="checkbox"
              checked={loop}
              onChange={(e) => {
                repeat.current = e.target.checked;
                setLoop(e.target.checked);
                if (
                  e.target.checked &&
                  running.current.at(-1)?.playState === "finished"
                )
                  setCycle((n) => n + 1);
              }}
            />
            {t("repeat")}
          </label>
        </div>
      )}
    </div>
  );
}
