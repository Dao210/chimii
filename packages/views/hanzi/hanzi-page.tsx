"use client";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@chimii/core/api";
import { useAuthStore } from "@chimii/core/auth";
import {
  childModeOptions,
  childProfilesOptions,
} from "@chimii/core/child-mode";
import {
  dueRecords,
  hanziAccessOptions,
  lessons,
  libraryOptions,
  loadLibrary,
  progressOptions,
  textPattern,
  usePractice,
  type Command,
} from "@chimii/core/hanzi";
import { useWorkspaceId } from "@chimii/core/hooks";
import { useWorkspacePaths } from "@chimii/core/paths";
import {
  ChildModeLauncher,
  ParentUnlockButton,
} from "../common/child-mode-controls";
import { useNavigation } from "../navigation";
import { Activation } from "./activation";
import { Editor } from "./editor";
import { History } from "./history";
import type { Run } from "./review";
import { Exercise } from "./exercise";
import { Animation } from "./ink";
import { Worksheets } from "./print";
import { HanziMark, LessonPicker, useCopy } from "./shared";
import "@chimii/ui/styles/hanzi.css";

const pages = [
  "home",
  "animate",
  "match",
  "print",
  "review",
  "records",
  "parent",
] as const;
type Page = (typeof pages)[number];
export function HanziPage() {
  const ws = useWorkspaceId();
  const user = useAuthStore((s) => s.user?.id);
  const mode = useQuery(childModeOptions());
  const parent = mode.data?.mode === "parent";
  const profiles = useQuery({ ...childProfilesOptions(ws), enabled: parent });
  const nav = useNavigation();
  const t = useCopy();
  const requested = nav.searchParams.get("learner");
  const pupils = profiles.data?.profiles ?? [];
  const student = parent
    ? !requested && pupils.length === 1
      ? pupils[0]
      : pupils.find((p) => p.id === requested)
    : mode.data?.profile;
  const profile = student?.id ?? "";
  const access = useQuery(hanziAccessOptions(ws, profile));
  if (mode.isError || (parent && profiles.isError))
    return (
      <div className="hz">
        {t("loadError")}{" "}
        <button
          onClick={() => (mode.isError ? mode.refetch() : profiles.refetch())}
        >
          {t("retry")}
        </button>
      </div>
    );
  if (!mode.data || (parent && !profiles.data) || (!parent && !student))
    return <div className="hz">{t("loading")}</div>;
  const create = !pupils.length || requested === "new";
  function choose(id: string) {
    const q = new URLSearchParams(nav.searchParams.toString());
    q.set("learner", id);
    q.delete("review");
    q.delete("text");
    nav.replace(nav.pathname + "?" + q.toString());
  }
  const picker = (
    <select
      value={create ? "new" : profile}
      aria-label={t("select")}
      onChange={(e) => choose(e.target.value)}
    >
      <option value="" disabled>
        {t("select")}
      </option>
      {pupils.map((p) => (
        <option key={p.id} value={p.id}>
          {p.display_name}
        </option>
      ))}
      <option value="new">+ {t("createLearner")}</option>
    </select>
  );
  if (profile && access.isError)
    return (
      <div className="hz">
        {t("loadError")}{" "}
        <button onClick={() => access.refetch()}>{t("retry")}</button>
      </div>
    );
  if (profile && access.isPending)
    return <div className="hz">{t("loading")}</div>;
  if (!profile || !access.data) {
    return (
      <Activation
        ws={ws}
        profile={profile}
        name={student?.display_name ?? ""}
        parent={parent}
        picker={pupils.length > 0 && picker}
        create={create}
        choose={choose}
      />
    );
  }
  const owner = parent ? (user ?? "parent") : profile;
  return (
    <Studio
      key={ws + owner + profile}
      ws={ws}
      profile={profile}
      owner={owner}
      parent={parent}
      controls={
        parent ? (
          <>
            {picker}
            <ChildModeLauncher />
          </>
        ) : (
          <>
            <strong>{student?.display_name}</strong>
            <span className="hz-unlock">
              <ParentUnlockButton />
            </span>
          </>
        )
      }
    />
  );
}

function Studio({
  ws,
  owner,
  parent,
  profile,
  controls,
}: {
  ws: string;
  owner: string;
  parent: boolean;
  profile: string;
  controls: React.ReactNode;
}) {
  const t = useCopy();
  const nav = useNavigation();
  const base = useWorkspacePaths().hanzi();
  const query = nav.searchParams;
  const page =
    pages.find(
      (p) => nav.pathname.endsWith("/" + p) && (p !== "parent" || parent),
    ) ?? "home";
  const catalog = useQuery({
    queryKey: ["hanzi-catalog", "g6s1"],
    queryFn: loadLibrary,
    staleTime: Infinity,
  });
  const overrides = useQuery(libraryOptions(ws, owner, profile));
  const progress = useQuery(progressOptions(ws, profile));
  const save = usePractice(ws, profile);
  const library = useMemo(
    () => ({ ...catalog.data, ...overrides.data?.data }),
    [catalog.data, overrides.data],
  );
  const custom = useMemo(
    () => Object.keys(overrides.data?.data ?? {}),
    [overrides.data],
  );
  const [selection, selectLesson] = useState<{
    page: Page;
    key: string;
    n: number;
  }>();
  const failed = [catalog, overrides, progress].find(
    (q) => q.isError && !q.data,
  );
  if (failed)
    return (
      <div className="hz">
        {t("loadError")}{" "}
        <button onClick={() => failed.refetch()}>{t("retry")}</button>
      </div>
    );
  if (!catalog.data || !overrides.data || (profile && !progress.data))
    return <div className="hz">{t("loading")}</div>;
  const history = progress.data?.data;
  const due = history ? dueRecords(history.records, history.today) : [];
  const last = history?.position;
  const lesson =
    lessons.find(
      (l) => l.lesson === Number(query.get("lesson") ?? last?.lesson),
    ) ?? lessons[0]!;

  const chosen =
    selection?.page === page && selection.key === query.toString()
      ? selection.n
      : lesson.lesson;
  function remember(n: number) {
    if (n > 0) selectLesson({ page, key: query.toString(), n });
  }
  const text = query.get("text") ?? "";
  const review = query.get("review") === "1";
  function go(view: Page, n = chosen, word?: string, repeat?: boolean) {
    const q = new URLSearchParams({ lesson: String(n) });
    if (profile && parent) q.set("learner", profile);
    if (word) q.set("text", word);
    if (repeat) q.set("review", "1");
    nav.push(base + (view === "home" ? "" : "/" + view) + "?" + q.toString());
  }
  const run: Run = (mode, word, repeat) => go(mode, chosen, word, repeat);
  function send(cmd: Command, onSuccess?: () => void) {
    if (progress.data && profile)
      save.mutate({ ...cmd, revision: progress.data.revision }, { onSuccess });
  }
  const conflict = save.error instanceof ApiError && save.error.status === 409;
  const busy = save.isPending || (save.isError && !conflict);
  const hero = lesson.chars[0]!;
  return (
    <div className="hz">
      <div className="hz-wrap">
        <header className="hz-top">
          <HanziMark />
          <div className="hz-row">{controls}</div>
        </header>
        <nav className="hz-nav" aria-label={t("title")}>
          {pages
            .filter((p) => parent || p !== "parent")
            .map((p) => (
              <button
                key={p}
                aria-current={p === page ? "page" : undefined}
                onClick={() => go(p)}
              >
                {t(p)}
                {p === "review" && !!due.length && <sup>{due.length}</sup>}
              </button>
            ))}
        </nav>
        {save.isError && (
          <p role="alert">
            {t(conflict ? "conflict" : "failed")}{" "}
            {!conflict && (
              <button
                onClick={() => save.variables && save.mutate(save.variables)}
              >
                {t("retry")}
              </button>
            )}
          </p>
        )}
        {profile && (
          <span className="hz-sync" role="status">
            {save.isPending
              ? t("saving")
              : save.isSuccess
                ? "✓ " + t("saved")
                : ""}
          </span>
        )}
        <div key={page + query.toString()}>
          {page === "home" ? (
            <>
              <div className="hz-hero">
                <div>
                  <div className="hz-row">
                    <LessonPicker
                      lesson={lesson.lesson}
                      onLesson={(n) => go("home", n)}
                    />
                  </div>
                  <h1>
                    {due.length ? t("dueCount", { n: due.length }) : t("new")}
                  </h1>
                  <p>{t("intro")}</p>
                  <p>
                    {t("counts", {
                      n: lesson.chars.length,
                      w: lesson.words.length,
                    })}
                    {history &&
                      "　·　" +
                        t("learned") +
                        " " +
                        Object.keys(history.records).length}
                  </p>
                  <div className="hz-row">
                    {!!due.length && (
                      <button
                        className="hz-primary"
                        onClick={() => run("match", undefined, true)}
                      >
                        {t("today")} →
                      </button>
                    )}
                    {last && (
                      <button
                        className={!due.length ? "hz-primary" : ""}
                        onClick={() => go(last.mode, last.lesson, last.text)}
                      >
                        {t("continue")} · {last.text}
                      </button>
                    )}
                    <button
                      className={due.length || last ? "" : "hz-primary"}
                      onClick={() => run("match", hero)}
                    >
                      {t("start")} →
                    </button>
                    <button onClick={() => run("animate", hero)}>
                      {t("animate")}
                    </button>
                  </div>
                </div>
                <div className="hz-demo">
                  <Animation text={hero} compact library={library} />
                </div>
              </div>
              <h2>{t("choose")}</h2>
              <div className="hz-lessons">
                {lessons.map((l) => (
                  <button
                    key={l.lesson}
                    aria-pressed={l === lesson}
                    onClick={() => go("match", l.lesson)}
                  >
                    <span>
                      {t("lesson", { n: l.lesson })} <small>↗</small>
                    </span>
                    <b>{l.chars.slice(0, 4).join(" ")}</b>
                    <small>
                      {t("counts", { n: l.chars.length, w: l.words.length })}
                    </small>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2>{t(page)}</h2>
              {page === "print" && (
                <p className="hz-guide">
                  <strong>{t("printTitle")}</strong>
                  {t("printIntro")}
                </p>
              )}
              {page === "animate" || page === "match" ? (
                <Exercise
                  mode={page}
                  initial={lesson.lesson}
                  first={textPattern.test(text) ? text : undefined}
                  review={review}
                  due={due.map((r) => r.text)}
                  library={library}
                  custom={custom}
                  busy={busy}
                  send={send}
                  remember={remember}
                  startReview={() => run(page, undefined, true)}
                  exit={() => go("review")}
                />
              ) : page === "print" ? (
                <Worksheets
                  remember={remember}
                  library={library}
                  initial={lesson.lesson}
                  custom={custom}
                />
              ) : page === "parent" ? (
                <Editor
                  ws={ws}
                  owner={owner}
                  profile={profile}
                  library={library}
                  changes={overrides.data.data}
                  revision={overrides.data.revision}
                />
              ) : history ? (
                <History
                  initial={chosen}
                  remember={remember}
                  library={library}
                  progress={history}
                  parent={parent}
                  send={send}
                  busy={busy}
                  review={page === "review"}
                  run={run}
                />
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
