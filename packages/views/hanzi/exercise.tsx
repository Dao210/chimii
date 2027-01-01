import { useEffect, useRef, useState } from "react";
import {
  advance,
  lessons,
  pool,
  textPattern,
  type Command,
  type Library,
  type Filter,
} from "@chimii/core/hanzi";
import { Animation } from "./ink";
import { Puzzle } from "./puzzle";
import { LessonPicker, useCopy } from "./shared";

export function Exercise({
  mode,
  initial,
  first,
  review,
  due,
  library,
  custom,
  busy,
  send,
  exit,
  remember,
  startReview,
}: {
  remember: (n: number) => void;
  startReview: () => void;
  mode: "animate" | "match";
  initial: number;
  first?: string;
  review: boolean;
  due: string[];
  library: Library;
  custom: string[];
  busy: boolean;
  send: (cmd: Command) => void;
  exit: () => void;
}) {
  const t = useCopy();
  const [queue, setQueue] = useState(() =>
    first && due.includes(first)
      ? [first, ...due.filter((w) => w !== first)]
      : due,
  );
  const [seen, revisit] = useState<string[]>([]);
  const [lesson, setLesson] = useState(initial);
  const [kind, setKind] = useState<Filter>("mix");
  const options = pool(lesson, kind, custom);
  const [choice, choose] = useState(first ?? options[0]!);
  const [input, type] = useState(""),
    [invalid, warn] = useState(false);
  const [round, step] = useState(0);
  const text = review ? queue[0] : choice;
  const position =
    text && lesson > 0 && !review ? { lesson, text, mode } : undefined;
  function result(action: "watch" | "wrong" | "correct") {
    if (text) send({ action, texts: [text], review, position });
  }
  const watched = useRef(-1);
  useEffect(() => {
    if (mode !== "animate" || !text || watched.current === round) return;
    // Wait for the parent's mutation subscription to mount. A strict-mode
    // remount must cancel the first watch before it sends a duplicate event.
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      watched.current = round;
      result("watch");
    });
    return () => {
      active = false;
    };
  });
  function move(to: string) {
    choose(to);
    step((n) => n + 1);
    warn(false);
  }
  function switchTo(n: number, filter: Filter) {
    const next =
      n === -1 ||
      (filter === "word" &&
        lessons.find((l) => l.lesson === n)?.words.length === 0)
        ? "mix"
        : filter;
    setLesson(n);
    remember(n);
    setKind(next);
    move(pool(n, next, custom)[0]!);
  }
  function next(again = false, direction = 1) {
    if (review) {
      if (mode === "animate") {
        if (direction < 0) {
          if (seen.length) {
            setQueue([seen.at(-1)!, ...queue]);
            revisit(seen.slice(0, -1));
            step((n) => n + 1);
          }
          return;
        }
        revisit([...seen, queue[0]!]);
      }
      const rest = advance(queue, again);
      if (!rest.length) {
        exit();
        return;
      }
      setQueue(rest);
      step((n) => n + 1);
    } else {
      const i = options.indexOf(choice);
      if (mode === "match" && options.length > 1) {
        const other = options.filter((w) => w !== choice);
        move(other[Math.floor(Math.random() * other.length)]!);
      } else
        move(
          options[Math.max(0, Math.min(i + direction, options.length - 1))]!,
        );
    }
  }
  if (!text)
    return (
      <div className="hz-row">
        <p>{t("none")}</p>
        <button onClick={exit}>{t("exit")}</button>
      </div>
    );
  return (
    <>
      {review ? (
        <div className="hz-row">
          <strong>
            {t("today")} · {seen.length + queue.length}
          </strong>
          {mode === "animate" && t("watchOnly")}
          <button onClick={exit}>{t("exit")}</button>
        </div>
      ) : (
        <form
          className="hz-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!textPattern.test(input.trim())) {
              warn(true);
              return;
            }
            move(input.trim());
            type("");
          }}
        >
          <LessonPicker
            lesson={lesson}
            onLesson={(l) => switchTo(l, kind)}
            kind={kind}
            onKind={(k) => switchTo(lesson, k)}
            custom={!!custom.length}
            disabled={busy}
          />
          <input
            aria-label={t("custom")}
            value={input}
            placeholder={t("type")}
            list="hz-choices"
            onChange={(e) => type(e.target.value)}
          />
          <datalist id="hz-choices">
            {options.map((w) => (
              <option value={w} key={w} />
            ))}
          </datalist>
          <button disabled={busy}>{t("show")}</button>
          <button
            type="button"
            disabled={busy || !due.length}
            onClick={startReview}
          >
            {t("today")} · {due.length}
          </button>
          {invalid && <span role="alert">{t("invalid")}</span>}
        </form>
      )}
      <div className="hz-stage">
        {mode === "animate" ? (
          <>
            <div className="hz-center">
              {review
                ? seen.length + 1 + " / " + (seen.length + queue.length)
                : options.includes(text)
                  ? options.indexOf(text) + 1 + " / " + options.length
                  : t("custom")}
            </div>
            <Animation text={text} library={library} />
            <div className="hz-row hz-center">
              <button
                disabled={
                  busy || (review ? !seen.length : options.indexOf(text) <= 0)
                }
                onClick={() => next(false, -1)}
              >
                ← {t("prev")}
              </button>
              <button
                disabled={busy || (!review && options.at(-1) === text)}
                className="hz-primary"
                onClick={() => next()}
              >
                {t(review && queue.length === 1 ? "finish" : "next")} →
              </button>
            </div>
          </>
        ) : (
          <Puzzle
            key={round}
            text={text}
            library={library}
            busy={busy}
            onResult={(wrong) => result(wrong ? "wrong" : "correct")}
            onNext={next}
          />
        )}
      </div>
    </>
  );
}
