import {test,expect} from "@playwright/test";
import {loginAsDefault} from "./helpers";

test("retired bookmarks return to the default learning app",async({page})=>{
  const slug=await loginAsDefault(page);
  await page.goto(`/${slug}/issues/old?draft=deleted`);
  await expect(page).toHaveURL(new RegExp(`/${slug}/hanzi$`));
  await page.getByRole("link",{name:"Settings"}).first().click();
  await expect(page).toHaveURL(new RegExp(`/${slug}/settings$`));
});
