import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { loaded, press, signInAs, recordUrl } from "./helpers";

const unique = (prefix: string) => `${prefix} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function createCompany(page: Page, info: TestInfo, name: string, size?: string) {
  await page.goto("/companies/new");
  await page.getByLabel("Company name").fill(name);
  if (size) await page.getByLabel("Company size").selectOption({ label: size });
  await press(page, page.getByRole("button", { name: "Create company" }), info);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  return recordUrl(page);
}

async function addContactFromCompany(page: Page, info: TestInfo, firstName: string) {
  await press(page, page.getByRole("link", { name: "New contact" }), info);
  await page.getByLabel("First name").fill(firstName);
  await page.getByLabel("Last name").fill("Tester");
  await press(page, page.getByRole("button", { name: "Create contact" }), info);
  await expect(page.getByText("Contact linked.")).toBeVisible();
}

test("[F-020] [F-025] [F-024] the Companies list shows size, Sales Contact and primary contact", async ({ page }) => {
  await signInAs(page, "rep");
  await page.goto("/companies?q=Acme");
  const row = page.locator("tr, li").filter({ hasText: "Acme Logistics" }).filter({ visible: true }).first();
  await expect(row).toContainText("51–200");
  await expect(row).toContainText("Dan Rep");
  await expect(row).toContainText("Pat Lee");
});

test("[F-020] [F-070] [F-025] a rep creates a company and is its Sales Contact", async ({ page }, info) => {
  await signInAs(page, "rep");
  const name = unique("Rep Co");
  await page.goto("/companies/new");
  await expect(page.getByLabel("Sales Contact")).toHaveValue("Dan Rep");
  await page.getByLabel("Company name").fill(name);
  await page.getByLabel("Company size").selectOption({ label: "11–50" });
  await page.getByLabel("Website").fill("example.com");
  await press(page, page.getByRole("button", { name: "Create company" }), info);
  await expect(page.getByText("Company created.")).toBeVisible();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  const details = page.getByRole("region", { name: "Details" });
  await expect(details).toContainText("11–50 people");
  await expect(details).toContainText("Dan Rep");
  await expect(details.getByRole("link", { name: "example.com" })).toHaveAttribute("href", "https://example.com");
});

test("[F-020] a company needs a name", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/companies/new");
  await press(page, page.getByRole("button", { name: "Create company" }), info);
  await expect(page.getByText("Company name is required")).toBeVisible();
});

test("[F-023] [F-024] add a contact, make them primary, then unlink them", async ({ page }, info) => {
  await signInAs(page, "rep");
  await createCompany(page, info, unique("Link Co"));
  const first = unique("Alex").replace(" ", "");
  await addContactFromCompany(page, info, first);

  const contact = page.getByTestId("company-contact").filter({ hasText: first });
  await press(page, contact.getByRole("button", { name: "Make primary" }), info);
  await expect(page.getByText("Primary contact updated.")).toBeVisible();
  await expect(page.getByTestId("company-contact").filter({ hasText: first })).toContainText("Primary");
  await expect(page.getByRole("region", { name: "Details" })).toContainText(`${first} Tester`);

  await press(page, page.getByTestId("company-contact").filter({ hasText: first }).getByRole("button", { name: "Unlink" }), info);
  await expect(page.getByText("Contact unlinked. Their record is kept.")).toBeVisible();
  await expect(page.getByTestId("company-contact")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Details" })).toContainText("Not set"); // primary cleared

  await page.goto(`/contacts?q=${first}`);
  await expect(page.getByText(`${first} Tester`).filter({ visible: true })).toBeVisible(); // record kept
});

test("[F-023] linking a contact from another company asks before moving them", async ({ page }, info) => {
  await signInAs(page, "rep");
  const from = unique("From Co");
  await createCompany(page, info, from);
  const first = unique("Sky").replace(" ", "");
  await addContactFromCompany(page, info, first);

  const to = unique("To Co");
  await createCompany(page, info, to);
  await page.getByLabel("Link an existing contact").selectOption({ label: `${first} Tester (at ${from})` });
  await press(page, page.getByRole("button", { name: "Link contact" }), info);
  await expect(page.getByRole("alertdialog")).toContainText(`${first} Tester is a contact of ${from}. Move them to ${to}?`);
  await press(page, page.getByRole("button", { name: `Move to ${to}` }), info);
  await expect(page.getByText("Contact linked.")).toBeVisible();
  await expect(page.getByTestId("company-contact").filter({ hasText: first })).toBeVisible();
});

test("[F-025] [F-022] a manager picks the Sales Contact from their own team", async ({ page }) => {
  await signInAs(page, "manager");
  await page.goto("/companies/new");
  await loaded(page);
  const options = await page.getByLabel("Sales Contact").locator("option").allTextContents();
  expect(options.join("|")).toContain("Dan Rep · Sales Rep");
  expect(options.join("|")).toContain("Sam Second · Sales Rep");
  expect(options.join("|")).not.toContain("Wes West"); // other team
  expect(options.join("|")).not.toContain("Vic Viewer"); // not a sales role
});

test("[F-021] contacts can be found by company name", async ({ page }) => {
  await signInAs(page, "rep");
  await page.goto("/contacts?q=Acme");
  await expect(page.getByText("Chris Moreno").filter({ visible: true })).toBeVisible();
  await page.getByText("Chris Moreno").filter({ visible: true }).click();
  await expect(page.getByRole("region", { name: "Company" })).toContainText("Acme Logistics");
});

test("[F-070] only admins can open Miscellaneous options", async ({ page }) => {
  await signInAs(page, "rep");
  await page.goto("/options");
  await expect(page).toHaveURL(/\/$/);
});

test("[F-070] Miscellaneous options is a menu that opens one section at a time", async ({ page }, info) => {
  await signInAs(page, "admin");
  await page.goto("/options");
  const menu = page.getByRole("navigation", { name: "Options" });
  await expect(menu.getByTestId("options-menu-item")).toHaveCount(7);
  await expect(page.getByRole("region", { name: "Company size" })).toHaveCount(0);
  await press(page, menu.getByRole("link", { name: /Going cold/ }), info);
  await expect(page.getByRole("heading", { name: "Going cold", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sales people" })).toHaveCount(0);
  await press(page, page.getByRole("link", { name: /Miscellaneous options/ }).last(), info);
  await expect(menu).toBeVisible();
});

test("[F-070] an admin adds and retires a company size", async ({ page }, info) => {
  await signInAs(page, "admin");
  await page.goto("/options?section=company_size");
  const sizes = page.getByRole("region", { name: "Company size" });
  const label = unique("Size");
  await sizes.getByLabel("New option").fill(label);
  await press(page, sizes.getByRole("button", { name: "Add option" }), info);
  await expect(page.getByText(`Added "${label}".`)).toBeVisible();

  const row = page.getByTestId("option-row").filter({ has: page.locator(`input[value="${label}"]`) });
  await press(page, row.getByRole("button", { name: "Retire" }), info);
  await expect(page.getByText(`"${label}" is retired.`)).toBeVisible();
  await expect(page.getByTestId("option-row").filter({ has: page.locator(`input[value="${label}"]`) })).toContainText("Retired");

  await page.goto("/companies/new");
  await expect(page.getByLabel("Company size").locator("option", { hasText: label })).toHaveCount(0);
});

test("[F-071] an admin adds a sales person, who shows as invited", async ({ page }, info) => {
  await signInAs(page, "admin");
  await page.goto("/options?section=sales-people");
  const email = `${unique("new").replace(" ", "")}@example.test`;
  await page.getByLabel("Full name").fill("Jordan Newhire");
  await page.getByLabel("Google email").fill(email);
  await page.getByLabel("Role").selectOption("rep");
  await page.getByLabel("Team").selectOption({ label: "East" });
  await press(page, page.getByRole("button", { name: "Send invitation" }), info);
  await expect(page.getByText(`Jordan Newhire is invited.`)).toBeVisible();
  await expect(page.getByTestId("sales-person").filter({ hasText: email })).toContainText("Invited");
});

test("[F-063] form fields and dropdowns on the company page are big enough to tap", async ({ page }, info) => {
  test.skip(info.project.name === "laptop", "touch devices only");
  await signInAs(page, "rep");
  await page.goto("/companies/view/?id=20000000-0000-0000-0000-000000000001");
  const box = await page.getByLabel("Link an existing contact").boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await page.goto("/companies/new");
  for (const label of ["Company name", "Company size"]) {
    expect((await page.getByLabel(label).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});
