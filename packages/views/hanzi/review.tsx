import { useId, useState } from "react";
import { ChevronDown, Gamepad2, Play } from "lucide-react";
import {
  lessons,
  nextDate,
  pool,
  readings,
  textPattern,
  type Command,
  type Filter,
  type Library,
  type StudyRecord,
} from "@chimii/core/hanzi";
import { LessonPicker, useCopy } from "./shared";

export type Run = (
  view: "animate" | "match",
  text?: string,
  review?: boolean,
) => void;

function entries(value: string) {
  return [...new Set(value.split(/[\s,，、;；]+/).filter(Boolean))];
}

export function Dictation({
  today,
  initial,
  remember,
  busy,
  send,
}: {
  today: string;
  initial: number;
  remember: (lesson: number) => void;
  busy: boolean;
  send: (cmd: Command, onSuccess?: () => void) => void;
}) {
  const t = useCopy();
  const [date, setDate] = useState<string>();
  const [lesson, setLesson] = useState(initial);
  const [kind, setKind] = useState<Filter>("mix");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [input, setInput] = useState("");
  const [saved, setSaved] = useState<{ n: number; w: number }>();
  const choices = pool(lesson, kind);
  const scope =
    lesson === -1
      ? entries(custom)
      : choices.filter((text) => !excluded.includes(text));
  const mistakes = entries(input);
  const total = new Set([...scope, ...mistakes]);
  const invalid =
    total.size > 200 || [...total].some((s) => !textPattern.test(s));
  const day = date ?? today;
  const counts = { n: mistakes.length, w: total.size - mistakes.length };

  return (
    <form
      className="hz-dictation"
      onChange={() => setSaved(undefined)}
      onSubmit={(e) => {
        e.preventDefault();
        if (!day || day > today || busy || !total.size || invalid || saved)
          return;
        send({ action: "dictation", date: day, scope, texts: mistakes }, () => {
          setSaved(counts);
          setInput("");
          setCustom("");
        });
      }}
    >
      <fieldset disabled={busy}>
        <div className="hz-row hz-review-head">
          <h3>{t("reviewTitle")}</h3>
          <label>
            {t("dictationDate")}
            <input
              type="date"
              required
              max={today}
              value={day}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>
        <div className="hz-row">
          <span>{t("scope")}</span>
          <LessonPicker
            lesson={lesson}
            kind={kind}
            custom
            onLesson={(n) => {
              setLesson(n);
              remember(n);
              setExcluded([]);
              if (
                n === -1 ||
                (kind === "word" &&
                  !lessons.find((l) => l.lesson === n)?.words.length)
              )
                setKind("mix");
            }}
            onKind={(k) => {
              setKind(k);
              setExcluded([]);
            }}
          />
        </div>
        {lesson === -1 ? (
          <label className="hz-manual">
            {t("customScope")}
            <input value={custom} onChange={(e) => setCustom(e.target.value)} />
          </label>
        ) : (
          <details className="hz-scope">
            <summary>
              {t("adjustScope", { n: scope.length, w: choices.length })}
            </summary>
            <div className="hz-row">
              <button
                type="button"
                onClick={() => {
                  setExcluded(scope.length ? choices : []);
                  setSaved(undefined);
                }}
              >
                {scope.length ? t("unselect") : t("selectAll")}
              </button>
              {choices.map((word) => (
                <button
                  type="button"
                  key={word}
                  aria-pressed={!excluded.includes(word)}
                  onClick={() => {
                    setExcluded((old) =>
                      old.includes(word)
                        ? old.filter((s) => s !== word)
                        : [...old, word],
                    );
                    setSaved(undefined);
                  }}
                >
                  {word}
                </button>
              ))}
            </div>
          </details>
        )}
        <label className="hz-manual">
          {t("manualHelp")}
          <input
            placeholder={t("manualExample")}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        {lesson !== -1 && <p>{t("reviewIntro")}</p>}
        <div className="hz-row hz-review-foot">
          {invalid ? (
            <span role="alert">{t("invalidDictation")}</span>
          ) : (
            <span role="status">{t("dictationCount", saved ?? counts)}</span>
          )}
          <button
            className="hz-primary"
            disabled={!total.size || invalid || !!saved}
          >
            {t(
              saved
                ? "saved"
                : mistakes.length || !total.size
                  ? "addError"
                  : "allCorrect",
            )}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export function TodayReview({
  due,
  today,
  finished,
  busy,
  library,
  run,
}: {
  due: StudyRecord[];
  today: string;
  finished: boolean;
  busy: boolean;
  library: Library;
  run: Run;
}) {
  const t = useCopy();
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="hz-today">
      <div className="hz-row hz-review-head">
        <h3>
          <button
            className="hz-expand"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded(!expanded)}
            disabled={!due.length}
          >
            <ChevronDown size={18} aria-hidden />
            {t("today")} · {due.length}
          </button>
        </h3>
        <div className="hz-row hz-review-actions">
          <button
            disabled={busy || !due.length}
            onClick={() => run("animate", undefined, true)}
          >
            <Play size={16} aria-hidden />
            {t("reviewAnimation")}
          </button>
          <button
            className="hz-primary"
            disabled={busy || !due.length}
            onClick={() => run("match", undefined, true)}
          >
            <Gamepad2 size={18} aria-hidden />
            {t("reviewGame")}
          </button>
        </div>
      </div>
      <p>{t("schedule")}</p>
      {!due.length && (
        <p role="status">{t(finished ? "reviewComplete" : "none")}</p>
      )}
      <div id={listId} className="hz-review-groups" hidden={!expanded}>
        {expanded &&
          [false, true].map((correct) => {
            const group = due.filter(
              (r) => (r.cycle === "correct") === correct,
            );
            if (!group.length) return null;
            return (
              <section
                key={String(correct)}
                className="hz-review-group"
                data-correct={correct}
              >
                <h4>
                  {t(correct ? "easyCycle" : "errorCycle")} · {group.length}
                </h4>
                <ul>
                  {group.map((r) => (
                    <li key={r.key}>
                      <span>{readings(r.text, library).join(" ")}</span>
                      <b>{r.text}</b>
                      <small>
                        {nextDate(r)! < today && t("late") + " · "}
                        {t("reviewStep", {
                          n: r.nodes.findIndex((node) => !node.done) + 1,
                          w: r.nodes.length,
                        })}
                      </small>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
      </div>
    </section>
  );
}
