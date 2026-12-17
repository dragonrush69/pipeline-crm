import { expect, test } from "@playwright/test";
import { press, signInAs } from "./helpers";

test("[F-052] [F-051] the Summary shows the rep's own figures, with overdue in red", async ({ page }) => {
  await signInAs(page, "rep");
  const overdue = page.getByTestId("tile-overdue");
  await expect(overdue).toContainText("1");
  await expect(overdue.locator("span").first()).toHaveClass(/text-red-700/);
  await expect(page.getByTestId("tile-deals")).toContainText("$66,500");
  await expect(page.getByTestId("tile-deals")).toContainText("$28,625 weighted"); // F-034: Proposal 50% + Discovery 25%
});

test("[F-052] Next up lists overdue tasks first with what they relate to", async ({ page }) => {
  await signInAs(page, "rep");
  const first = page.getByRole("region", { name: "Next up" }).getByRole("listitem").first();
  await expect(first).toContainText("Chase signed NDA");
  await expect(first).toContainText("Overdue");
  await expect(first).toContainText("Acme Logistics");
});

test("[F-052] reps have no team toggle; managers can switch to their team", async ({ page }, info) => {
  await signInAs(page, "rep");
  await expect(page.getByRole("tab", { name: "My team" })).toHaveCount(0);

  await page.context().clearCookies();
  await signInAs(page, "manager");
  await expect(page.getByTestId("tile-deals")).toContainText("Open deals · $0");
  await press(page, page.getByRole("tab", { name: "My team" }), info);
  await expect(page).toHaveURL(/view=team/);
  await expect(page.getByTestId("tile-deals")).toContainText("$66,500"); // Dan's deal, via the team rule (F-003)
});

test("[F-002] [F-003] only admins can open Settings", async ({ page }) => {
  await signInAs(page, "rep");
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/$/);

  await page.context().clearCookies();
  await signInAs(page, "admin");
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
});

test("[F-052] Quick add offers the main actions", async ({ page }, info) => {
  await signInAs(page, "rep");
  await press(page, page.getByText("Quick add"), info);
  for (const label of ["Log activity", "New lead", "New task", "New deal"]) {
    await expect(page.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
});
