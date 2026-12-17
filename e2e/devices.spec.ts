import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { hasSidebar, isPhone, isTouch, press, signInAs, loaded } from "./helpers";

test("[F-061] [F-064] navigation fits the device", async ({ page }, info) => {
  await signInAs(page, "rep");
  const sidebar = page.getByRole("complementary", { name: "Main navigation" });
  const tabs = page.getByRole("navigation", { name: "Tabs" });
  const menu = page.getByRole("button", { name: "Open menu" });

  if (hasSidebar(info)) {
    await expect(sidebar).toBeVisible();
    await expect(menu).toBeHidden();
  } else {
    await expect(sidebar).toBeHidden();
    await expect(menu).toBeVisible();
  }
  if (isPhone(info)) await expect(tabs).toBeVisible();
  else await expect(tabs).toBeHidden();
});

test("[F-061] [F-063] pages can be reached by touch or mouse", async ({ page }, info) => {
  await signInAs(page, "rep");
  if (isPhone(info)) {
    await press(page, page.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name: "Deals" }), info);
  } else if (hasSidebar(info)) {
    await press(page, page.getByRole("complementary").getByRole("link", { name: "Deals" }), info);
  } else {
    await press(page, page.getByRole("button", { name: "Open menu" }), info);
    await press(page, page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Deals" }), info);
  }
  await expect(page.getByRole("heading", { name: "Deals" })).toBeVisible();
});

test("[F-063] buttons and links are at least 44×44px on touch devices", async ({ page }, info) => {
  test.skip(!isTouch(info), "touch devices only");
  await signInAs(page, "rep");
  const small = await page
    .locator("nav a:visible, nav button:visible, header button:visible, main a:visible, main button:visible, main summary:visible, main select:visible, main input:not([type=hidden]):visible")
    .evaluateAll((els) =>
      els
        .map((el) => ({ el: el.textContent?.trim() || el.getAttribute("aria-label") || el.tagName, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 44 || r.height < 44)
        .map(({ el, r }) => `${el} (${Math.round(r.width)}×${Math.round(r.height)})`),
    );
  expect(small).toEqual([]);
});

test("[F-061] the sidebar collapses to icons on laptop and iPad landscape", async ({ page }, info) => {
  test.skip(!hasSidebar(info), "sidebar layouts only");
  await signInAs(page, "rep");
  await press(page, page.getByRole("button", { name: "Collapse sidebar" }), info);
  await expect(page.getByRole("complementary").getByText("Pipeline CRM")).toBeHidden();
  await press(page, page.getByRole("button", { name: "Expand sidebar" }), info);
  await expect(page.getByRole("complementary").getByText("Pipeline CRM")).toBeVisible();
});

for (const [name, path] of [["sign-in", "/login"], ["Summary", "/"]] as const) {
  test(`[F-061] the ${name} page has no serious accessibility problems`, async ({ page }) => {
    if (path === "/") await signInAs(page, "rep");
    else await page.goto(path);
    await loaded(page);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}
