import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { isTouch, press, signInAs, smallTapTargets, recordUrl, loaded } from "./helpers";

const tag = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Adds a lead through the form and returns its page URL. */
async function addLead(page: Page, info: TestInfo, fields: { first: string; email?: string; phone?: string; newCompany?: string; source?: string }) {
  await page.goto("/leads/new");
  await page.getByLabel("First name").fill(fields.first);
  await page.getByLabel("Last name").fill("Lead");
  if (fields.email) await page.getByLabel("Email").fill(fields.email);
  if (fields.phone) await page.getByLabel("Phone").fill(fields.phone);
  if (fields.source) await page.getByLabel("Source").selectOption({ label: fields.source });
  if (fields.newCompany) await page.getByLabel("Or a new company").fill(fields.newCompany);
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  await expect(page.getByText("Lead added.")).toBeVisible();
  return recordUrl(page);
}

test("[F-014] [F-003] the Leads list shows my leads in tabs by status", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/leads");
  await expect(page.getByRole("heading", { name: "Leads", level: 1 })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Lead status" });
  await expect(tabs.getByRole("link", { name: /New/ })).toHaveAttribute("aria-current", "page");
  const visible = page.locator("[data-testid=lead-row], [data-testid=lead-card]").filter({ visible: true });
  await expect(visible.filter({ hasText: "Avery Chen" })).toHaveCount(1);
  await expect(visible.filter({ hasText: "Leo Park" })).toHaveCount(0); // Sam's lead

  await press(page, tabs.getByRole("link", { name: /Unqualified/ }), info);
  await expect(visible.filter({ hasText: "Priya Shah" })).toContainText("No budget");
  await expect(Number(await page.getByTestId("count-unqualified").textContent())).toBeGreaterThanOrEqual(1);
});

test("[F-014] leads can be searched and filtered by source", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/leads?status=contacted");
  await page.getByLabel("Source").selectOption({ label: "Referral" });
  await press(page, page.getByRole("button", { name: "Filter" }), info);
  const visible = page.locator("[data-testid=lead-row], [data-testid=lead-card]").filter({ visible: true });
  await expect(visible.filter({ hasText: "Sofia Ramos" })).toHaveCount(1);
  await page.goto("/leads?status=contacted&q=nobody-matches-this");
  await expect(page.getByText("No leads match these filters.")).toBeVisible();
});

test("[F-010] [F-015] [F-020] a rep adds a lead with a new company", async ({ page }, info) => {
  await signInAs(page, "rep");
  const t = tag();
  const company = `Lead Co ${t}`;
  await addLead(page, info, { first: `Nia${t}`, email: `nia-${t}@example.test`, newCompany: company, source: "Event" });
  await expect(page.getByTestId("party-badge").first()).toHaveText("Prospect");
  await expect(page.getByTestId("lead-status-badge")).toHaveText("New");
  await expect(page.getByRole("region", { name: "Contact details" })).toContainText("Dan Rep");
  await expect(page.getByRole("region", { name: "Contact details" })).toContainText("Event");
  await press(page, page.getByRole("region", { name: "Company" }).getByRole("link", { name: company }), info);
  await expect(page.getByRole("heading", { name: company, level: 1 })).toBeVisible();
  await expect(page.getByTestId("party-badge").first()).toHaveText("Prospect");

  await page.goto(`/leads?q=Nia${t}`);
  await expect(page.locator("[data-testid=lead-row], [data-testid=lead-card]").filter({ visible: true })).toHaveCount(1);
});

test("[F-010] a lead needs an email or phone, and what was typed is kept", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/leads/new");
  await page.getByLabel("First name").fill("Kept");
  await page.getByLabel("Job title").fill("Buyer");
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  await expect(page.getByText("Add an email or a phone number")).toBeVisible();
  await expect(page.getByLabel("First name")).toHaveValue("Kept");
  await expect(page.getByLabel("Job title")).toHaveValue("Buyer");
});

test("[F-013] a duplicate email is flagged, and can still be saved", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/leads/new");
  await page.getByLabel("First name").fill("Avery");
  await page.getByLabel("Email").fill("AVERY@northwind.example");
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  const warning = page.getByTestId("duplicate-warning");
  await expect(warning).toContainText("Avery Chen");
  await expect(warning.getByRole("link", { name: "Avery Chen" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("AVERY@northwind.example");
  await press(page, warning.getByText("It's a different person. Save anyway."), info);
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  await expect(page.getByText("Lead added.")).toBeVisible();
});

test("[F-013] [F-003] a duplicate owned by another rep is named but not opened", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/leads/new");
  await page.getByLabel("First name").fill("Leo");
  await page.getByLabel("Email").fill("leo@park.example");
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  const warning = page.getByTestId("duplicate-warning");
  await expect(warning).toContainText("Leo Park");
  await expect(warning).toContainText("Sam Second");
  await expect(warning.getByRole("link")).toHaveCount(0);
});

test("[F-012] [F-020] a company name we already have is caught", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/leads/new");
  await page.getByLabel("First name").fill(`Dup${tag()}`);
  await page.getByLabel("Phone").fill("+1 415 555 0199");
  await page.getByLabel("Or a new company").fill("Acme Logistics Inc.");
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  await expect(page.getByText('We already have "Acme Logistics"')).toBeVisible();
  await page.getByLabel("Or a new company").fill("");
  await page.getByLabel("Existing company").selectOption({ label: "Acme Logistics" });
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  await expect(page.getByText("Lead added.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Company" })).toContainText("Acme Logistics");
});

test("[F-011] [F-073] a lead moves through its statuses and can be unqualified with a reason", async ({ page }, info) => {
  await signInAs(page, "rep");
  const t = tag();
  await addLead(page, info, { first: `Stat${t}`, phone: "+1 212 555 0101" });
  const card = page.getByRole("region", { name: "Lead status" });

  await press(page, card.getByRole("button", { name: "Move to Contacted" }), info);
  await expect(page.getByText("Lead status updated.")).toBeVisible();
  await expect(page.getByTestId("lead-status-badge")).toHaveText("Contacted");

  await press(page, card.getByRole("button", { name: "Move to Qualified" }), info);
  await expect(page.getByTestId("lead-status-badge")).toHaveText("Qualified");
  await expect(card).toContainText("The next step is to open a deal");

  await press(page, card.getByText("Mark as unqualified…"), info);
  await card.getByLabel("Reason").selectOption({ label: "Went with a competitor" });
  await card.getByLabel(/Notes/).fill("Signed with a rival in March.");
  await press(page, card.getByRole("button", { name: "Mark unqualified" }), info);
  await expect(page.getByTestId("lead-status-badge")).toHaveText("Unqualified");
  await expect(card.locator("p", { hasText: "Unqualified:" })).toHaveText("Unqualified: Went with a competitor");
  await expect(card).toContainText("Signed with a rival in March.");

  await press(page, card.getByRole("button", { name: "Reopen lead" }), info);
  await expect(page.getByTestId("lead-status-badge")).toHaveText("Contacted");
  await expect(card.getByText("Unqualified:")).toHaveCount(0);
});

test("[F-011] [F-003] a viewer sees lead status but can't change it", async ({ page }) => {
  await signInAs(page, "viewer");
  await page.goto("/contacts/view/?id=60000000-0000-0000-0000-000000000002");
  const card = page.getByRole("region", { name: "Lead status" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New lead" })).toHaveCount(0);
});

test("[F-015] [F-021] contacts can be filtered by Prospect or Customer", async ({ page }, info) => {
  await signInAs(page, "admin");
  await page.goto("/contacts");
  const nav = page.getByRole("navigation", { name: "Prospect or Customer" });
  const visible = (name: string) => page.locator("tr, li").filter({ hasText: name }).filter({ visible: true });
  await press(page, nav.getByRole("link", { name: "Customers" }), info);
  await expect(visible("Taylor Brooks")).toHaveCount(1);
  await expect(visible("Pat Lee")).toHaveCount(0);
  await press(page, nav.getByRole("link", { name: "Prospects" }), info);
  await expect(visible("Pat Lee")).toHaveCount(1);
  await expect(visible("Taylor Brooks")).toHaveCount(0);
});

test("[F-015] a rep can't mark a contact as a Customer", async ({ page }) => {
  await signInAs(page, "rep");
  await page.goto("/contacts/view/?id=60000000-0000-0000-0000-000000000001");
  await expect(page.getByRole("heading", { name: "Avery Chen", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark as Customer" })).toHaveCount(0);
});

test("[F-015] an admin marks a lead as a Customer, which takes them off the leads list", async ({ page }, info) => {
  await signInAs(page, "admin");
  const url = await addLead(page, info, { first: `Cust${tag()}`, email: `cust-${tag()}@example.test` });
  await press(page, page.getByRole("button", { name: "Mark as Customer" }), info);
  await expect(page.getByText("Prospect / Customer updated.")).toBeVisible();
  await expect(page.getByTestId("party-badge").first()).toHaveText("Customer");
  await expect(page.getByRole("region", { name: "Lead status" })).toHaveCount(0);
  expect(recordUrl(page)).toBe(url);
});

test("[F-072] [F-073] admins manage lead sources and reasons under Miscellaneous options", async ({ page }) => {
  await signInAs(page, "admin");
  for (const [key, title] of [["company_size", "Company size"], ["lead_source", "Lead sources"], ["unqualified_reason", "Unqualified reasons"], ["loss_reason", "Deal loss reasons"]]) {
    await page.goto(`/options?section=${key}`);
    await expect(page.getByRole("region", { name: title })).toBeVisible();
  }
  await page.goto("/options?section=lead_source");
  await expect(page.getByRole("region", { name: "Lead sources" }).getByTestId("option-row")).toHaveCount(5);
});

test("[F-021] old Customers links go to Contacts", async ({ page }) => {
  await signInAs(page, "rep");
  await page.goto("/customers");
  await expect(page).toHaveURL(/\/contacts\/$/);
  await expect(page.getByRole("heading", { name: "Contacts", level: 1 })).toBeVisible();
});

test("[F-063] lead screens are big enough to tap", async ({ page }, info) => {
  test.skip(!isTouch(info), "touch devices only");
  await signInAs(page, "rep");
  for (const path of ["/leads", "/leads/new", "/contacts/view/?id=60000000-0000-0000-0000-000000000002", "/contacts"]) {
    await page.goto(path);
    expect(await smallTapTargets(page), path).toEqual([]);
  }
});

for (const [name, path] of [["Leads", "/leads"], ["lead", "/contacts/view/?id=60000000-0000-0000-0000-000000000003"], ["new lead", "/leads/new"]] as const) {
  test(`[F-061] the ${name} page has no serious accessibility problems`, async ({ page }) => {
    await signInAs(page, "rep");
    await page.goto(path);
    await loaded(page);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
  });
}
