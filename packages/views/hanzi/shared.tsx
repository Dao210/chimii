import { useT } from "../i18n";
import type copy from "../locales/en/hanzi.json";
import { lessons, type Filter } from "@chimii/core/hanzi";
export function HanziMark() {
  const t = useCopy();
  const mark = "字";
  return (
    <div className="hz-mark">
      <i aria-hidden="true">{mark}</i>
      {t("title")}
    </div>
  );
}
export function useCopy() {
  const { t } = useT("hanzi");
  return (
    key: keyof typeof copy,
    options?: { n?: number; w?: number; name?: string },
  ) => t(($) => $[key], options);
}
export function Book() {
  const t = useCopy();
  return (
    <select aria-label={t("volume")} value="g6s1" onChange={() => {}}>
      <option value="g6s1">{t("book")}</option>
    </select>
  );
}
export function LessonPicker({
  lesson,
  onLesson,
  kind,
  onKind,
  all,
  custom,
  disabled,
}: {
  lesson: number;
  onLesson: (n: number) => void;
  kind?: Filter;
  onKind?: (k: Filter) => void;
  all?: boolean;
  custom?: boolean;
  disabled?: boolean;
}) {
  const t = useCopy();
  return (
    <>
      <Book />
      <select
        disabled={disabled}
        value={lesson}
        aria-label={t("choose")}
        onChange={(e) => onLesson(Number(e.target.value))}
      >
        {all && <option value={0}>{t("all")}</option>}
        {lessons.map((l) => (
          <option value={l.lesson} key={l.lesson}>
            {t("lesson", { n: l.lesson })}
          </option>
        ))}
        {custom && <option value={-1}>{t("custom")}</option>}
      </select>
      {onKind && (
        <select
          aria-label={t("item")}
          disabled={disabled || lesson === -1}
          value={kind}
          onChange={(e) => onKind(e.target.value as Filter)}
        >
          <option value="mix">{t("mix")}</option>
          <option value="char">{t("chars")}</option>
          <option
            disabled={
              lesson === -1 ||
              lessons.find((l) => l.lesson === lesson)?.words.length === 0
            }
            value="word"
          >
            {t("words")}
          </option>
        </select>
      )}
    </>
  );
}
export function download(name: string, data: unknown) {
  const csv = typeof data === "string";
  const url = URL.createObjectURL(
    new Blob([csv ? "\uFEFF" + data : JSON.stringify(data, null, 2)], {
      type: csv ? "text/csv;charset=utf-8" : "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + (csv ? ".csv" : ".json");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export function FileInput({
  label,
  accept,
  open,
}: {
  label: string;
  accept: string;
  open: (f: File) => void;
}) {
  return (
    <label className="hz-file">
      {label}
      <input
        aria-label={label}
        type="file"
        accept={accept}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) open(f);
          e.target.value = "";
        }}
      />
    </label>
  );
}
