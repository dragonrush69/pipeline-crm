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

/** F-063: visible controls smaller than 44×44px (checkboxes count by their label). */
export async function smallTapTargets(page: Page): Promise<string[]> {
  return page
    .locator("main a:visible, main button:visible, main summary:visible, main select:visible, main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):visible, main label:has(input[type=checkbox]):visible, main label:has(input[type=radio]):visible")
    .evaluateAll((els) =>
      els
        .map((el) => ({ el: el.textContent?.trim() || el.getAttribute("aria-label") || el.tagName, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 44 || r.height < 44)
        .map(({ el, r }) => `${el} (${Math.round(r.width)}×${Math.round(r.height)})`),
    );
}

/** A record page's address without notices like ?ok=saved (records live at /contacts/view/?id=…). */
export function recordUrl(page: Page): string {
  const url = new URL(page.url());
  const id = url.searchParams.get("id");
  return `${url.pathname}${id ? `?id=${id}` : ""}`;
}

/** Waits until the screen has finished loading its data. */
export async function loaded(page: Page) {
  await expect(page.getByTestId("loading")).toHaveCount(0);
}
