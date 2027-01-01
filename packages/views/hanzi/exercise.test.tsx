import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { I18nProvider } from "@chimii/core/i18n/react";
import {
  pool,
  whole,
  type Library,
  type StudyRecord,
} from "@chimii/core/hanzi";
import hanzi from "../locales/zh-Hans/hanzi.json";
import { Exercise } from "./exercise";
import { History } from "./history";
import { Worksheets } from "./print";

// The real mask data is tested in core. Label the canvases here so the
// interaction tests can identify individual instances after a shuffle.
vi.mock("./ink", () => ({
  Animation: ({ text }: { text: string }) => (
    <span data-testid="animation">{text}</span>
  ),
  Ink: ({ parts, crop }: { parts: { label: string }[]; crop: boolean }) =>
    crop ? <span>{parts[0]?.label}</span> : null,
}));

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="zh-Hans" resources={{ "zh-Hans": { hanzi } }}>
      {children}
    </I18nProvider>
  );
}
afterEach(cleanup);
const library: Library = {
  驰: {
    ch: "驰",
    whole: false,
    instances: ["马", "也"].map((ch) => whole(ch).instances[0]!),
  },
};
function start(mode: "animate" | "match", review = false) {
  const send = vi.fn(),
    startReview = vi.fn(),
    exit = vi.fn();
  render(
    <Exercise
      mode={mode}
      initial={1}
      review={review}
      due={["驰", "低", "貌"]}
      library={library}
      custom={[]}
      busy={false}
      send={send}
      exit={exit}
      remember={vi.fn()}
      startReview={startReview}
    />,
    { wrapper: Wrapper },
  );
  return { send, exit, startReview };
}
const click = (name: string) => fireEvent.click(screen.getByText(name));

it("starts the new lesson at its first item and disables empty word lists", async () => {
  const { send } = start("animate");
  expect(screen.getByTestId("animation")).toHaveTextContent("驰");
  fireEvent.change(screen.getByLabelText("按课学习"), {
    target: { value: "12" },
  });
  expect(screen.getByTestId("animation")).toHaveTextContent("抱");
  await waitFor(() =>
    expect(send).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: "watch", texts: ["抱"] }),
    ),
  );
  fireEvent.change(screen.getByLabelText("按课学习"), {
    target: { value: "3" },
  });
  expect(screen.getByRole("option", { name: "词语" })).toBeDisabled();
});
it("keeps placed pieces through a hint and records one clean result for the whole item", () => {
  const { send } = start("match", true);
  click("马");
  click("看动画提示");
  expect(screen.getByTestId("animation")).toHaveTextContent("驰");
  click("返回拼字");
  expect(screen.getByText("马").closest("button")).toBeDisabled();
  expect(send).not.toHaveBeenCalled();
  click("也");
  expect(screen.getByRole("status")).toHaveTextContent("真棒，拼对了！");
  expect(send).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ action: "correct", review: true, texts: ["驰"] }),
  );
});
it("counts one error per attempt and puts errors and skips at the tail in order", () => {
  const { send } = start("match", true);
  click("也");
  expect(screen.getByRole("status")).toHaveTextContent("差一点！");
  click("也");
  click("马");
  click("也");
  expect(screen.getByRole("status")).toHaveTextContent("待会儿再挑战一次");
  expect(send).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ action: "wrong", review: true, texts: ["驰"] }),
  );
  click("下一个 →");
  expect(screen.getByText("低")).toBeInTheDocument();
  click("下一个 →");
  expect(screen.getByText("貌")).toBeInTheDocument();
  click("下一个 →");
  expect(screen.getByText("马")).toBeInTheDocument();
  expect(send).toHaveBeenCalledTimes(1);
});
it.each(["animate", "match"] as const)(
  "starts today's queue from the %s filters",
  (mode) => {
    const { startReview } = start(mode);
    click("今日复习 · 3");
    expect(startReview).toHaveBeenCalledOnce();
  },
);

it("watches the review queue one item at a time without marking items correct", async () => {
  const { send, exit } = start("animate", true);
  for (const [i, word] of ["驰", "低", "貌"].entries()) {
    expect(screen.getByTestId("animation")).toHaveTextContent(word);
    await waitFor(() => expect(send).toHaveBeenCalledTimes(i + 1));
    expect(send).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "watch",
        review: true,
        texts: [word],
      }),
    );
    click(i === 2 ? "完成本轮 →" : "下一个 →");
  }
  expect(exit).toHaveBeenCalledOnce();
});

it("submits only the tested items and unique mistakes for the chosen date", () => {
  const send = vi.fn();
  render(
    <History
      initial={1}
      remember={vi.fn()}
      review
      parent
      library={library}
      busy={false}
      run={vi.fn()}
      send={send}
      progress={{ today: "2027-01-07", zone: "Asia/Shanghai", records: {} }}
    />,
    { wrapper: Wrapper },
  );
  const date = screen.getByLabelText(hanzi.dictationDate);
  expect(date).toHaveValue("2027-01-07");
  expect(date).toHaveAttribute("max", "2027-01-07");
  fireEvent.change(date, { target: { value: "2026-12-31" } });
  fireEvent.change(screen.getByLabelText("字词"), {
    target: { value: "word" },
  });
  fireEvent.click(screen.getByText(/核对听写范围/));
  click("柔美");
  fireEvent.change(screen.getByLabelText(hanzi.manualHelp), {
    target: { value: "礼貌、参差 礼貌" },
  });
  click(hanzi.addError);
  expect(send.mock.calls[0]?.[0]).toEqual({
    action: "dictation",
    scope: pool(1, "word").filter((w) => w !== "柔美"),
    texts: ["礼貌", "参差"],
    date: "2026-12-31",
  });
  fireEvent.change(screen.getByLabelText("按课学习"), {
    target: { value: "-1" },
  });
  fireEvent.change(screen.getByLabelText(hanzi.manualHelp), {
    target: { value: "" },
  });
  fireEvent.change(screen.getByLabelText(hanzi.customScope), {
    target: { value: "驰 礼貌" },
  });
  click(hanzi.allCorrect);
  expect(send.mock.calls[1]?.[0]).toEqual({
    action: "dictation",
    scope: ["驰", "礼貌"],
    texts: [],
    date: "2026-12-31",
  });
});

it("expands only due words for this book, with both review modes and no child entry form", () => {
  const today = "2027-01-07";
  const run = vi.fn();
  const item = (text: string, cycle: string, d = today): StudyRecord => ({
    text,
    cycle,
    key: "word:" + text,
    kind: "word",
    count: 1,
    firstAt: "2026-12-31",
    lastAt: "2026-12-31",
    gradeIds: ["g6s1"],
    nodes: [{ d, done: false }],
    events: [],
  });
  const records = [
    item("柔美", "correct"),
    item("礼貌", "wrong"),
    item("骏马", "wrong", "2027-01-08"),
    { ...item("轻灵", "wrong"), lastDone: today },
    { ...item("干燥", "wrong"), gradeIds: ["other"] },
  ];
  render(
    <History
      initial={1}
      remember={vi.fn()}
      review
      parent={false}
      library={library}
      busy={false}
      run={run}
      send={vi.fn()}
      progress={{
        today,
        zone: "Asia/Shanghai",
        records: Object.fromEntries(records.map((r) => [r.key, r])),
      }}
    />,
    { wrapper: Wrapper },
  );
  expect(screen.queryByLabelText(hanzi.manualHelp)).not.toBeInTheDocument();
  const toggle = screen.getByRole("button", { name: "今日复习 · 2" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  expect(
    screen
      .getAllByRole("listitem")
      .map((el) => el.querySelector("b")?.textContent),
  ).toEqual(["礼貌", "柔美"]);
  fireEvent.click(toggle);
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  click(hanzi.reviewAnimation);
  click(hanzi.reviewGame);
  expect(run.mock.calls).toEqual([
    ["animate", undefined, true],
    ["match", undefined, true],
  ]);
});

it("celebrates a finished review only when a child practiced today", () => {
  const today = "2026-12-31";
  const history = (lastDone?: string) => (
    <History
      initial={1}
      remember={vi.fn()}
      review
      parent
      library={library}
      busy={false}
      run={vi.fn()}
      send={vi.fn()}
      progress={{
        today,
        zone: "Asia/Shanghai",
        records: {
          "char:驰": {
            key: "char:驰",
            text: "驰",
            kind: "char",
            count: 2,
            firstAt: "2026-12-30",
            lastAt: lastDone ?? "2026-12-30",
            lastDone,
            cycle: "wrong",
            gradeIds: ["g6s1"],
            nodes: [{ d: "2027-01-01", done: false }],
            events: [],
          },
        },
      }}
    />
  );
  const { rerender } = render(history("2026-12-30"), { wrapper: Wrapper });
  expect(screen.getByText(hanzi.none)).toBeVisible();
  expect(screen.queryByText(hanzi.reviewComplete)).not.toBeInTheDocument();
  rerender(history(today));
  expect(screen.getByText(hanzi.reviewComplete)).toBeVisible();
  expect(screen.getByLabelText(hanzi.manualHelp)).toBeVisible();
});
it("prints lesson 12 as exactly one page plus one matching answer key", () => {
  render(
    <Worksheets
      initial={12}
      remember={vi.fn()}
      custom={[]}
      library={{
        抱: {
          ch: "抱",
          whole: false,
          instances: ["扌", "包"].map((ch) => whole(ch).instances[0]!),
        },
      }}
    />,
    { wrapper: Wrapper },
  );
  fireEvent.change(screen.getByLabelText("字词"), {
    target: { value: "char" },
  });
  const pages = document.querySelectorAll(".hz-output .hz-sheet");
  expect(pages).toHaveLength(2);
  const blanks = Array.from(pages, (page) =>
    Array.from(page.querySelectorAll("[data-blank]"), (node) => [
      node.textContent,
      node.getAttribute("data-blank"),
    ]),
  );
  expect(blanks[0]).toHaveLength(40);
  expect(blanks[0]?.some((cell) => cell[1] !== "-1")).toBe(true);
  expect(blanks[1]).toEqual(blanks[0]);
});
it("prints 40 words on a single sheet with an optional matching answer page", () => {
  render(
    <Worksheets initial={0} remember={vi.fn()} custom={[]} library={library} />,
    { wrapper: Wrapper },
  );
  fireEvent.change(screen.getByLabelText("字词"), {
    target: { value: "word" },
  });
  for (const container of [".hz-preview", ".hz-output"]) {
    const pages = document.querySelectorAll(`${container} .hz-sheet`);
    expect(pages).toHaveLength(2);
    expect(pages[0]!.querySelectorAll(".hz-unit")).toHaveLength(40);
    const rows = Array.from(pages, (page) =>
      Array.from(page.querySelectorAll(".hz-line"), (line) => line.textContent),
    );
    expect(rows[1]).toEqual(rows[0]);
  }
  fireEvent.click(screen.getByLabelText("附答案页"));
  expect(document.querySelectorAll(".hz-output .hz-sheet")).toHaveLength(1);
  expect(document.querySelectorAll(".hz-output .hz-unit")).toHaveLength(40);
});
