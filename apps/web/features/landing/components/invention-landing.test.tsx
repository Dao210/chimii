import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InventionLanding, InventionHeader } from "./invention-landing";
import { localeLabels, locales, type Locale } from "../i18n";

const state = vi.hoisted(() => ({
  locale: "zh-Hans" as Locale,
  loggedIn: false,
}));
vi.mock("../i18n", async () => ({
  ...(await import("../i18n/types")),
  useLocale: () => ({ locale: state.locale, setLocale: vi.fn() }),
}));
vi.mock("@chimii/core/auth", () => ({
  useAuthStore: () => (state.loggedIn ? { id: "member" } : null),
}));
vi.mock("../utils/use-dashboard-cta", () => ({
  useDashboardCtaHref: () => (state.loggedIn ? "/family/creations" : "/login"),
}));

afterEach(() => {
  cleanup();
  state.locale = "zh-Hans";
  state.loggedIn = false;
});

describe("Hands-on learning home", () => {
  it("lets a visitor correct a wrong piece and start over", async () => {
    const user = userEvent.setup();
    render(<InventionLanding />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /拼个字，搭辆车，\s*点亮一盏灯。/,
    );
    expect(screen.getByRole("link", { name: "开始体验" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("link", { name: "趣味拼字" })).toHaveAttribute(
      "href",
      "#how-it-works",
    );
    expect(screen.getByRole("status")).toHaveTextContent("「可」的上面");
    await user.click(screen.getByRole("button", { name: "人" }));
    expect(screen.getByRole("status")).toHaveTextContent("少了一横");
    await user.click(screen.getByRole("button", { name: "木" }));
    expect(screen.getByRole("status")).toHaveTextContent("多了一竖");
    await user.click(screen.getByRole("button", { name: "大" }));
    expect(screen.getByRole("status")).toHaveTextContent("合起来就是「奇」");
    expect(screen.getByRole("button", { name: "木" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "重来" }));
    expect(screen.getByRole("button", { name: "木" })).toBeEnabled();
  });

  it("steps through the car, turns it and returns to the previous step", async () => {
    const user = userEvent.setup();
    render(<InventionLanding />);
    await user.click(screen.getByRole("button", { name: "搭积木" }));
    expect(screen.getByRole("button", { name: "上一步" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "下一步" }));
    await user.click(screen.getByRole("button", { name: "下一步" }));
    await user.click(screen.getByRole("button", { name: "转个方向" }));
    expect(screen.getByRole("status")).toHaveTextContent("朝右");
    await user.click(screen.getByRole("button", { name: "上一步" }));
    expect(screen.getByRole("status")).toHaveTextContent("车窗");
  });

  it("requires both power and a pressed button to light the lamp", async () => {
    const user = userEvent.setup();
    render(<InventionLanding />);
    await user.click(screen.getByRole("link", { name: "电子搭建" }));
    expect(screen.getByRole("status")).toHaveTextContent("灯亮了");
    await user.click(screen.getByRole("button", { name: "松开按钮" }));
    expect(screen.getByRole("status")).toHaveTextContent("灯灭");
    await user.click(screen.getByRole("button", { name: "关掉电源" }));
    await user.click(screen.getByRole("button", { name: "按下按钮" }));
    expect(screen.getByRole("status")).toHaveTextContent("不亮");
    await user.click(screen.getByRole("button", { name: "打开电源" }));
    expect(screen.getByRole("status")).toHaveTextContent("灯亮了");
    await user.click(screen.getByRole("link", { name: "体验趣味拼字" }));
    expect(screen.getByRole("button", { name: "大" })).toBeEnabled();
  });

  it("guides parents from dictation mistakes to paper practice", async () => {
    const user = userEvent.setup();
    render(<InventionLanding />);
    expect(screen.getByText(/把听写里总写错的字/)).toBeVisible();
    expect(screen.getByText(/干燥/)).toBeVisible();
    await user.click(screen.getByText(/学校听写和作业里的错字/));
    expect(screen.getByText(/录入「错字复习」/)).toBeVisible();
    await user.click(screen.getByText(/孩子在屏幕上会拼/));
    expect(screen.getByText(/再试着独立默写/)).toBeVisible();
  });

  it.each(locales)(
    "keeps the workspace destination and locale controls in %s",
    (locale) => {
      state.locale = locale;
      state.loggedIn = true;
      render(<InventionLanding />);
      expect(screen.getByRole("combobox")).toHaveDisplayValue(
        localeLabels[locale],
      );
      expect(document.querySelectorAll("#for-parents details")).toHaveLength(6);
      expect(document.querySelectorAll("#for-parents details[open]")).toHaveLength(1);
      expect(
        screen.getByRole("heading", { level: 1 }),
      ).not.toBeEmptyDOMElement();
      expect(
        screen.getByRole("banner").querySelector('a[href="/family/creations"]'),
      ).toBeInTheDocument();
    },
  );

  it("links home from login without a workspace query", () => {
    render(<InventionHeader auth />);
    expect(screen.getByRole("link", { name: "返回首页" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
