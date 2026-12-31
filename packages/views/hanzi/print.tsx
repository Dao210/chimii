import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  lessons,
  paginate,
  pool,
  shuffle,
  worksheet,
  type Library,
  type Blank,
  type Filter,
} from "@chimii/core/hanzi";
import { Ink } from "./ink";
import { LessonPicker, useCopy } from "./shared";

export function Worksheets({
  library,
  initial,
  custom,
  remember,
}: {
  remember: (l: number) => void;
  library: Library;
  initial: number;
  custom: string[];
}) {
  const t = useCopy();
  const [lesson, setLesson] = useState(initial),
    [type, setType] = useState<Filter>("mix"),
    [mode, setMode] = useState<Blank>("random"),
    [amount, setAmount] = useState(40);
  const [frame, setFrame] = useState(true),
    [answers, setAnswers] = useState(true),
    [seed, refresh] = useState(0);
  const sheet = useMemo(() => {
    const choices = shuffle(pool(lesson, type, custom));
    return {
      seed,
      questions: worksheet(choices.slice(0, amount), library, mode, lesson),
    };
  }, [lesson, type, amount, mode, library, custom, seed]);
  const pages = paginate(sheet.questions);
  const paper = (
    <>
      {(answers ? [false, true] : [false]).map((answer) =>
        pages.map((rows, index) => (
          <section
            className="hz-sheet"
            data-answer={answer}
            key={String(answer) + index}
          >
            <header>
              <b>{t(answer ? "answers" : "sheet")}</b>
              <span>
                {t("book")} ·{" "}
                {lesson === 0
                  ? t("all")
                  : lesson < 0
                    ? t("custom")
                    : t("lesson", { n: lesson })}{" "}
                · {index + 1} / {pages.length}
              </span>
              {!answer && (
                <span>
                  {t("name")} ______&#x3000;{t("date")} ______
                </span>
              )}
            </header>
            {rows.map((row, j) => (
              <div key={j} className="hz-line">
                {row.map((item) => (
                  <div
                    className="hz-unit"
                    data-frame={frame}
                    key={item.no + item.text}
                  >
                    <div>
                      {item.cells.map(({ ch, blank }, i) => (
                        <div key={i} data-blank={blank}>
                          <div>{item.py[i]}</div>
                          <div className="hz-grid">
                            <Ink
                              ch={ch}
                              parts={
                                library[ch]?.instances ?? [
                                  {
                                    label: ch,
                                    color: "#000000",
                                    bbox: [0, 0, 1, 1],
                                    mask: null,
                                    area: 0,
                                  },
                                ]
                              }
                              color={false}
                              blank={blank}
                              answer={answer}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <small>{item.no}</small>
                  </div>
                ))}
              </div>
            ))}
          </section>
        )),
      )}
    </>
  );
  return (
    <>
      <div className="hz-row">
        <LessonPicker
          lesson={lesson}
          onLesson={(l) => {
            setLesson(l);
            remember(l);
            if (
              l === -1 ||
              (type === "word" &&
                lessons.find((i) => i.lesson === l)?.words.length === 0)
            )
              setType("mix");
          }}
          kind={type}
          onKind={setType}
          all
          custom={!!custom.length}
        />
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as Blank)}
          aria-label={t("sheet")}
        >
          {(["random", "left", "right", "top", "bottom"] as const).map((k) => (
            <option key={k} value={k}>
              {t(k)}
            </option>
          ))}
        </select>
        <label>
          {t("amount")}
          <select value={amount} onChange={(e) => setAmount(+e.target.value)}>
            {[10, 15, 20, 30, 40].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={frame}
            onChange={() => setFrame(!frame)}
          />
          {t("frame")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={answers}
            onChange={() => setAnswers(!answers)}
          />
          {t("answer")}
        </label>
        <button onClick={() => refresh((n) => n + 1)}>{t("generate")}</button>
        <button
          className="hz-primary"
          disabled={!sheet.questions.length}
          onClick={() => window.print()}
        >
          {t("printNow")}
        </button>
      </div>
      {typeof document !== "undefined" && !!sheet.questions.length && (
        <>
          <div className="hz-preview">{paper}</div>
          {createPortal(
            <div className="hz-output">{paper}</div>,
            document.body,
          )}
        </>
      )}
    </>
  );
}
