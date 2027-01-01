import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@chimii/core/api";
import { hanziAccessOptions } from "@chimii/core/hanzi";
import { I18nProvider } from "@chimii/core/i18n/react";
import hanzi from "../locales/zh-Hans/hanzi.json";
import { Activation } from "./activation";

vi.mock("@chimii/core/api", () => ({ api: { hanziAccess: vi.fn() } }));
vi.mock("../common/child-mode-controls", () => ({
  ParentUnlockButton: () => null,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("confirms the chosen child and never applies an entered code to a sibling", async () => {
  const qc = new QueryClient();
  const redeem = vi.mocked(api.hanziAccess).mockResolvedValue(true);
  const confirm = vi
    .spyOn(window, "confirm")
    .mockReturnValueOnce(false)
    .mockReturnValue(true);
  const form = (id: string, parent = true) => (
    <QueryClientProvider client={qc}>
      <I18nProvider locale="zh-Hans" resources={{ "zh-Hans": { hanzi } }}>
        <Activation
          ws="w"
          profile={id}
          name={id}
          parent={parent}
          picker={null}
          create={false}
          choose={vi.fn()}
        />
      </I18nProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(form("A"));
  const input = () => screen.getByLabelText(hanzi.code);
  const enter = () =>
    fireEvent.change(input(), { target: { value: "test code" } });
  const submit = () => fireEvent.click(screen.getByRole("button"));
  enter();
  submit();
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("A"));
  expect(redeem).not.toHaveBeenCalled();
  rerender(form("B"));
  expect(input()).toHaveValue("");
  enter();
  submit();
  await waitFor(() =>
    expect(qc.getQueryData(hanziAccessOptions("w", "B").queryKey)).toBe(true),
  );
  expect(redeem).toHaveBeenCalledExactlyOnceWith("B", "test code");
  expect(
    qc.getQueryData(hanziAccessOptions("w", "A").queryKey),
  ).toBeUndefined();
  rerender(form("A", false));
  expect(screen.queryByLabelText(hanzi.code)).not.toBeInTheDocument();
  expect(screen.getByText(hanzi.askParent)).toBeVisible();
  qc.clear();
});
