import { expect, test } from "@playwright/test";
import { press, signInAs, hasSidebar } from "./helpers";

test("[F-001] a signed-out visitor is sent to the sign-in page", async ({ page }) => {
  await page.goto("/deals");
  await expect(page).toHaveURL(/\/login\/$/);
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
});

test("[F-001] an uninvited account sees 'access not granted'", async ({ page }) => {
  await page.goto("/login?error=access");
  await expect(page.getByRole("alert").filter({ hasText: "Access not granted" })).toBeVisible();
});

test("[F-001] [F-052] an invited user signs in and lands on the Summary", async ({ page }) => {
  await signInAs(page, "rep");
  await expect(page.getByText("Today at a glance")).toBeVisible();
  await expect(page.getByText("Welcome")).toContainText("Dan");
});

test("[F-001] signing out ends the session", async ({ page }, info) => {
  await signInAs(page, "rep");
  if (!hasSidebar(info)) await press(page, page.getByRole("button", { name: "Open menu" }), info);
  await press(page, page.getByRole("button", { name: "Sign out" }).first(), info);
  await expect(page).toHaveURL(/\/login\/$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\/$/);
});
