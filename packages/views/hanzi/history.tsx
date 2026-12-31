import { useState } from "react";
import {
  dueToday,
  nextDate,
  readings,
  sourceLessons,
  recordsSchema,
  textPattern,
  gradeId,
  type Command,
  type Library,
  type Progress,
  type StudyRecord,
  type Records,
} from "@chimii/core/hanzi";
import { Book, download, FileInput, useCopy } from "./shared";

const separator = "\u3000·\u3000";

export type Run = (
  view: "animate" | "match",
  text?: string,
  review?: boolean,
) => void;
export function History({
  library,
  progress,
  review,
  parent,
  send,
  run,
  busy,
}: {
  library: Library;
  progress: Progress;
  review: boolean;
  parent: boolean;
  send: (cmd: Command) => void;
  run: Run;
  busy: boolean;
}) {
  const t = useCopy();
  const { today, records } = progress;
  const [search, setSearch] = useState(""),
    [kind, setKind] = useState("mix"),
    [date, setDate] = useState(today),
    [input, setInput] = useState(""),
    [invalid, setInvalid] = useState(false);
  const py = (text: string) => readings(text, library).join(" ");
  const fold = (s: string) =>
    s
      .normalize("NFD")
      .replace(/\p{M}|\s/gu, "")
      .toLowerCase();
  const all = Object.values(records)
    .filter((r) => r.gradeIds.includes(gradeId))
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const filter = all.filter(
    (r) =>
      (kind === "mix" || kind === r.kind) &&
      [r.text, py(r.text)].some((s) => fold(s).includes(fold(search))),
  );
  const due = all
    .filter((r) => dueToday(r, today))
    .sort(
      (a, b) =>
        nextDate(a)!.localeCompare(nextDate(b)!) ||
        a.text.localeCompare(b.text, "zh"),
    );
  const upcoming = all.filter((r) => nextDate(r) && !dueToday(r, today));
  const done = all.filter((r) => r.cycle && !nextDate(r));
  const errors = all.filter(
    (r) =>
      r.errCount ||
      r.cycle === "wrong" ||
      r.events.some((e) => e.result === "wrong"),
  );
  function remove(rows: StudyRecord[]) {
    if (window.confirm(t("confirm", { n: rows.length })))
      send({ action: "delete", keys: rows.map((r) => r.key) });
  }
  function status(r: StudyRecord) {
    if (dueToday(r, today)) return nextDate(r)! < today ? t("late") : t("due");
    if (nextDate(r)) return t("future");
    return r.cycle ? t("done") : t("watch");
  }
  function result(r: StudyRecord) {
    if (r.lastResult === "correct" || r.lastResult === "wrong")
      return t(r.lastResult);
    return t("watch");
  }
  function practice(r: StudyRecord) {
    const k = r.lastPracticeType;
    return k === "match" ||
      k === "manual" ||
      k === "oldDictation" ||
      k === "print"
      ? t(k)
      : t("animate");
  }
  function row(r: StudyRecord) {
    return [
      r.text,
      py(r.text),
      sourceLessons(r.text).join("、") || "—",
      r.errCount ?? "—",
      r.count,
      r.firstAt,
      r.lastAt,
      result(r),
      practice(r),
      nextDate(r) ?? "—",
      status(r),
      t(r.kind === "word" ? "words" : "chars"),
      t(
        r.cycle === "correct"
          ? "easyDays"
          : r.cycle === "wrong"
            ? "errorDays"
            : "noCycle",
      ),
    ];
  }
  const headers = [
    t("item"),
    t("pinyin"),
    t("source"),
    t("errors"),
    t("times"),
    t("first"),
    t("last"),
    t("result"),
    t("typeLabel"),
    t("nextDue"),
    t("status"),
    t("kind"),
    t("rhythm"),
  ];
  function tools(rows: StudyRecord[]) {
    if (!parent || !rows.length) return null;
    const title = t(review ? "allErrors" : "records");
    return (
      <div className="hz-row">
        <button
          onClick={() =>
            download(
              title,
              [headers, ...rows.map(row)]
                .map((line) =>
                  line
                    .map(
                      (v) =>
                        '"' +
                        String(v)
                          .replace(/^\s*[=+@-]/, "'$&")
                          .replaceAll('"', '""') +
                        '"',
                    )
                    .join(","),
                )
                .join("\r\n"),
            )
          }
        >
          {t("export")} CSV
        </button>
        <button
          onClick={() =>
            download(title, Object.fromEntries(rows.map((r) => [r.key, r])))
          }
        >
          {t("export")} JSON
        </button>
        <button disabled={busy} onClick={() => remove(rows)}>
          {t("clear")}
        </button>
      </div>
    );
  }
  async function load(f: File) {
    try {
      const content = JSON.parse(await f.text());
      const next: Records = recordsSchema.parse(content);
      const keys = Object.keys(next);
      if (!keys.length || keys.length > 5000) throw Error();
      setInvalid(false);
      if (
        confirm(
          t("confirmImport", {
            n: keys.length,
            w: keys.filter((k) => records[k]).length,
          }),
        )
      )
        send({ action: "import", records: next });
    } catch {
      setInvalid(true);
    }
  }
  function table(rows: StudyRecord[], canDelete = false) {
    const columns = review
      ? [0, 1, 2, 3, 9, 10]
      : [0, 1, 11, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
    return !rows.length ? (
      <p>{t("empty")}</p>
    ) : (
      <div className="hz-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((i) => (
                <th key={i}>{headers[i]}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const cells = row(r);
              return (
                <tr key={r.key}>
                  {columns.map((i) => (
                    <td key={i}>{cells[i]}</td>
                  ))}
                  <td>
                    {review && (
                      <>
                        <button
                          disabled={!dueToday(r, today)}
                          onClick={() => run("match", r.text, true)}
                        >
                          {t("match")}
                        </button>{" "}
                        <button
                          disabled={!dueToday(r, today)}
                          onClick={() => run("animate", r.text, true)}
                        >
                          {t("animate")}
                        </button>
                      </>
                    )}
                    {canDelete && parent && (
                      <button disabled={busy} onClick={() => remove([r])}>
                        {t("delete")}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }
  const start = (
    <div className="hz-row">
      <Book />
      <button
        className="hz-primary"
        disabled={!due.length}
        onClick={() => run("match", undefined, true)}
      >
        {t("today")} · {t("match")} ({due.length})
      </button>
      <button
        disabled={!due.length}
        onClick={() => run("animate", undefined, true)}
      >
        {t("animate")}
      </button>
    </div>
  );
  return (
    <>
      {invalid && <p role="alert">{t("invalid")}</p>}
      {review ? (
        <>
          {parent && (
            <form
              className="hz-row hz-entry"
              onSubmit={(e) => {
                e.preventDefault();
                const texts = [...new Set(input.trim().split(/[\s,，、;；]+/))];
                if (
                  texts.length > 200 ||
                  !texts.every((s) => textPattern.test(s)) ||
                  !date ||
                  date > today
                ) {
                  setInvalid(true);
                  return;
                }
                setInvalid(false);
                send({ action: "manual", texts, date });
                setInput("");
              }}
            >
              <label className="hz-manual">
                {t("manualHelp")}
                <input
                  placeholder={t("manualExample")}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  required
                />
              </label>
              <input
                type="date"
                required
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
                aria-label={t("date")}
              />
              <button disabled={busy}>{t("addError")}</button>
            </form>
          )}
          <p>{t("schedule")}</p>
          {start}
          {due.length ? table(due) : (
            <p role="status">
              {all.some((r) => r.lastDone === today)
                ? t("reviewComplete")
                : t("none")}
            </p>
          )}
          <details>
            <summary>
              {t("future")} · {upcoming.length}
            </summary>
            {table(upcoming)}
          </details>
          <details>
            <summary>
              {t("done")} · {done.length}
            </summary>
            {table(done)}
          </details>
          <details>
            <summary>
              {t("allErrors")} · {errors.length}
            </summary>
            {tools(errors)}
            {table(errors, true)}
          </details>
        </>
      ) : (
        <>
          {start}
          <p>
            {t("learned")} {all.length}{separator}
            {t("due")} {due.length}{separator}
            {t("easyCycle")} {all.filter((r) => r.cycle === "correct").length}
            {separator}{t("errorCycle")}{" "}
            {all.filter((r) => r.cycle === "wrong").length}
          </p>
          <div className="hz-row">
            <input
              type="search"
              placeholder={t("search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              aria-label={t("item")}
            >
              <option value="mix">{t("mix")}</option>
              <option value="char">{t("chars")}</option>
              <option value="word">{t("words")}</option>
            </select>
            {parent && (
              <FileInput
                label={t("import") + " JSON"}
                open={load}
                accept=".json,application/json"
              />
            )}
          </div>
          {tools(filter)}
          {table(filter, true)}
        </>
      )}
    </>
  );
}
