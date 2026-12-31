import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { I18nProvider } from "@chimii/core/i18n/react";
import { whole, type Library } from "@chimii/core/hanzi";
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
      startReview={vi.fn()}
    />,
    { wrapper: Wrapper },
  );
  return { send, exit };
}
const click = (name: string) => fireEvent.click(screen.getByText(name));

it("starts the new lesson at its first item and disables empty word lists", () => {
  const { send } = start("animate");
  expect(screen.getByTestId("animation")).toHaveTextContent("驰");
  fireEvent.change(screen.getByLabelText("按课学习"), {
    target: { value: "12" },
  });
  expect(screen.getByTestId("animation")).toHaveTextContent("抱");
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({ action: "watch", texts: ["抱"] }),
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
it("celebrates a finished review only when a child practiced today", () => {
  const today = "2026-12-31";
  const history = (lastDone?: string) => (
    <History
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
