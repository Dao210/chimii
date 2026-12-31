import { test, expect } from "@playwright/test";
import { loginAsDefault } from "./helpers";

test("retired bookmarks return to the default learning app", async ({
  page,
}) => {
  const slug = await loginAsDefault(page);
  await page.goto(`/${slug}/issues/old?draft=deleted`);
  await expect(page).toHaveURL(new RegExp(`/${slug}/hanzi$`));
  await page.getByRole("link", { name: "Settings" }).first().click();
  await expect(page).toHaveURL(new RegExp(`/${slug}/settings$`));
});

test("family navigation opens practice without collaboration requests", async ({
  page,
}) => {
  const retired: string[] = [];
  page.on("request", (req) => {
    const { pathname } = new URL(req.url());
    if (
      /^\/api\/(agents|runtimes|issues|squads|chat|projects|inbox|skills|autopilots)(\/|$)/.test(
        pathname,
      )
    )
      retired.push(pathname);
  });
  const slug = await loginAsDefault(page);
  const start = page.locator(".hz-hero .hz-primary");
  await expect(start).toBeVisible();
  await start.click();
  await expect(page).toHaveURL(new RegExp(`/${slug}/hanzi/match`));
  await page.goBack();
  await expect(start).toBeVisible();
  expect(retired).toEqual([]);
});
