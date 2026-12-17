import { expect, type Page, type TestInfo } from "@playwright/test";

export const USERS = {
  admin: "admin@example.test",
  manager: "manager@example.test",
  rep: "rep@example.test",
  viewer: "viewer@example.test",
} as const;

/** Signs in as a seeded test user through the local-only test form. */
export async function signInAs(page: Page, who: keyof typeof USERS) {
  await page.goto("/login");
  const form = page.getByTestId("test-login");
  await form.getByLabel("Email").fill(USERS[who]);
  await form.getByLabel("Password").fill(process.env.E2E_TEST_PASSWORD ?? "LocalTest-Only-2026!");
  await form.getByRole("button", { name: "Sign in as test user" }).click();
  await expect(page.getByRole("heading", { name: "Summary" })).toBeVisible();
}

export const isTouch = (info: TestInfo) => info.project.name !== "laptop";
export const hasSidebar = (info: TestInfo) => ["laptop", "ipad-landscape"].includes(info.project.name);
export const isPhone = (info: TestInfo) => info.project.name === "phone";

/** Taps on touch devices, clicks otherwise (F-063). */
export async function press(page: Page, locator: ReturnType<Page["locator"]>, info: TestInfo) {
  if (isTouch(info)) await locator.tap();
  else await locator.click();
}
