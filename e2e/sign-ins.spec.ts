import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { hasSidebar, loaded, press, signInAs, smallTapTargets } from "./helpers";

test("[F-094] an admin sees when each person last signed in and was active", async ({ page }, info) => {
  await signInAs(page, "admin");
  if (!hasSidebar(info)) await press(page, page.getByRole("button", { name: /Open menu|More/ }).first(), info);
  await press(page, page.getByRole("link", { name: "Sign-ins" }).first(), info);
  await expect(page.getByRole("heading", { name: "Sign-ins", level: 1 })).toBeVisible();

  const me = page.getByTestId("person").filter({ hasText: "Alex Admin" });
  await expect(me.getByTestId("last-sign-in")).toContainText("Today");
  await expect(me.getByTestId("last-active")).toHaveText("Today");
  await expect(page.getByTestId("person").filter({ hasText: "Vic Viewer" })).toContainText("Viewer");
});

test("[F-094] the history can be filtered by person and include app opens", async ({ page }, info) => {
  await signInAs(page, "admin");
  await page.goto("/sign-ins");
  const history = page.getByRole("region", { name: "History" });
  await expect(history.getByTestId("sign-in-event").first()).toContainText("Signed in with Test sign-in");

  await history.getByLabel("Person").selectOption({ label: "Alex Admin" });
  await press(page, history.getByRole("button", { name: "Show" }), info);
  await expect(page).toHaveURL(/person=10000000-0000-0000-0000-000000000001/);
  await expect(history.getByTestId("sign-in-event").first()).toContainText("Alex Admin");
  await expect(history.getByTestId("sign-in-event").filter({ hasNotText: "Alex Admin" })).toHaveCount(0);

  await press(page, history.getByText("Include app opens"), info);
  await press(page, history.getByRole("button", { name: "Show" }), info);
  await expect(history.getByTestId("sign-in-event").filter({ hasText: "Opened the app" }).first()).toBeVisible();
});

test("[F-094] [F-071] the Sales people list shows when each person last signed in", async ({ page }) => {
  await signInAs(page, "rep");
  await signInAs(page, "admin");
  await page.goto("/options#sales-people");
  await expect(page.getByTestId("sales-person").filter({ hasText: "Dan Rep" }).getByTestId("last-signed-in")).toContainText("Today");
});

test("[F-094] [F-003] only admins can see sign-ins", async ({ page }, info) => {
  await signInAs(page, "manager");
  if (!hasSidebar(info)) await press(page, page.getByRole("button", { name: /Open menu|More/ }).first(), info);
  await expect(page.getByRole("link", { name: "Sign-ins" })).toHaveCount(0);
  await page.goto("/sign-ins");
  await expect(page.getByText("Today at a glance")).toBeVisible();
});

test("[F-094] [F-061] [F-063] the Sign-ins page is accessible and touch-friendly", async ({ page }) => {
  await signInAs(page, "admin");
  await page.goto("/sign-ins");
  await loaded(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
  expect(await smallTapTargets(page)).toEqual([]);
});
