import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { press, signInAs, smallTapTargets, recordUrl, loaded } from "./helpers";

// Tests run in parallel against one database: deals made here are worth $0 so seeded totals stay put.
const tag = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const BLUEBIRD_DEAL = "/deals/view/?id=70000000-0000-0000-0000-000000000002";

async function newCompany(page: Page, info: TestInfo, name: string) {
  await page.goto("/companies/new");
  await page.getByLabel("Company name").fill(name);
  await press(page, page.getByRole("button", { name: "Create company" }), info);
  await expect(page.getByText("Company created.")).toBeVisible();
}

/** From the company page just created: New deal → deal page. */
async function newDeal(page: Page, info: TestInfo, name: string) {
  await press(page, page.getByRole("region", { name: /^Deals/ }).getByRole("link", { name: "New deal" }), info);
  await page.getByLabel("Deal name").fill(name);
  await press(page, page.getByRole("button", { name: "Create deal" }), info);
  await expect(page.getByText("Deal created.")).toBeVisible();
}

test("[F-032] [F-034] [F-037] [F-044] the board shows stages, totals, confidence and warnings", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/deals");
  await expect(page.getByTestId("pipeline-totals")).toContainText("$66,500 · $28,625 weighted");
  for (const stage of ["Qualification", "Discovery", "Proposal", "Negotiation", "Closed Won", "Closed Lost"]) {
    await expect(page.getByRole("region", { name: `${stage} column` })).toBeVisible();
  }
  const bluebird = page.getByTestId("deal-card").filter({ hasText: "Bluebird clinic scheduling" });
  await expect(bluebird).toContainText("$18,500");
  await expect(bluebird.getByTestId("confidence-badge")).toHaveText("Low");
  await expect(bluebird.getByTestId("flag-slipping")).toBeVisible();
  await expect(bluebird.getByTestId("flag-cold")).toBeVisible();
  const acme = page.getByTestId("deal-card").filter({ hasText: "Acme fleet tracking" });
  await expect(acme.getByTestId("confidence-badge")).toHaveText("High");
  await expect(acme).toContainText("1 of 3 steps");
  await expect(acme).toContainText("Next: Proposal sent");

  await press(page, page.getByTestId("deal-cold-filter"), info);
  await expect(page).toHaveURL(/cold=1/);
  await expect(page.getByTestId("deal-card").filter({ hasText: "Bluebird clinic scheduling" })).toBeVisible();
  await expect(page.getByTestId("deal-card").filter({ hasText: "Acme fleet tracking" })).toHaveCount(0);

  await press(page, page.getByRole("link", { name: "Closing in 30 days" }), info);
  await expect(page).toHaveURL(/close=30/);
  await expect(page.getByTestId("deal-card").filter({ hasText: "Bluebird clinic scheduling" })).toHaveCount(0);
});

test("[F-037] [F-041] a deal shows how sure we are of its close date and how often it slipped", async ({ page }) => {
  await signInAs(page, "rep");
  await page.goto(BLUEBIRD_DEAL);
  const forecast = page.getByRole("region", { name: "Forecast" });
  await expect(forecast.getByTestId("expected-close")).toContainText("Low confidence");
  await expect(forecast).toContainText("Pushed back 3 times");
  await expect(page.getByRole("region", { name: "Timeline" })).toContainText("(pushed back)");
  await expect(page.getByRole("region", { name: "Timeline" })).toContainText("Close date confidence: Medium → Low");
});

test("[F-031] [F-037] [F-043] create a deal from a company, then update its forecast", async ({ page }, info) => {
  await signInAs(page, "rep");
  const company = `Fcst ${tag()}`;
  await newCompany(page, info, company);
  await newDeal(page, info, `${company} rollout`);

  await expect(page.getByTestId("stage-badge")).toHaveText("Qualification");
  await expect(page.getByRole("region", { name: "What's the next step?" }).getByLabel("Task")).toHaveValue(/^Book a discovery meeting with /);
  const forecast = page.getByRole("region", { name: "Forecast" });
  await expect(forecast.getByTestId("expected-close")).toContainText("Medium confidence");

  await forecast.getByLabel("Expected close date").fill("2030-03-01");
  await press(page, forecast.getByText("High", { exact: true }), info);
  await press(page, forecast.getByRole("button", { name: "Update forecast" }), info);
  await expect(page.getByText("Close date and confidence updated.")).toBeVisible();
  await page.getByRole("region", { name: "Forecast" }).getByLabel("Expected close date").fill("2030-06-01");
  await press(page, page.getByRole("region", { name: "Forecast" }).getByText("Low", { exact: true }), info);
  await press(page, page.getByRole("region", { name: "Forecast" }).getByRole("button", { name: "Update forecast" }), info);
  await expect(page.getByText("Close date and confidence updated.")).toBeVisible();

  const after = page.getByRole("region", { name: "Forecast" });
  await expect(after.getByTestId("expected-close")).toContainText("Jun 1, 2030");
  await expect(after.getByTestId("expected-close")).toContainText("Low confidence");
  await expect(after).toContainText("Pushed back once");
  await expect(page.getByRole("region", { name: "Timeline" })).toContainText("Mar 1, 2030 → Jun 1, 2030 (pushed back)");
});

test("[F-035] tick sales steps, give one a due date, and see what's left when moving on", async ({ page }, info) => {
  await signInAs(page, "rep");
  const company = `Step ${tag()}`;
  await newCompany(page, info, company);
  await newDeal(page, info, `${company} deal`);

  const steps = page.getByRole("region", { name: "Sales steps · Qualification" });
  await expect(page.getByTestId("step-progress")).toHaveText("0 of 2 done");
  await press(page, steps.getByRole("button", { name: 'Tick "Confirm budget"' }), info);
  await expect(page.getByText("Step ticked.")).toBeVisible();
  await expect(page.getByTestId("step-progress")).toHaveText("1 of 2 done");
  await expect(page.getByRole("button", { name: 'Untick "Confirm budget"' })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", { name: "Timeline" })).toContainText("Confirm budget ✓");

  const who = page.getByTestId("sales-step").filter({ hasText: "Confirm who decides" });
  await press(page, who.getByText("Set a due date"), info);
  await who.getByLabel("Due date").fill("2030-01-15");
  await press(page, who.getByRole("button", { name: "Add to tasks" }), info);
  await expect(page.getByText("Task added.")).toBeVisible();
  await expect(page.getByTestId("sales-step").filter({ hasText: "Confirm who decides" })).toContainText("in Tasks");
  // Ticking the task ticks the step.
  await press(page, page.getByRole("region", { name: /^Tasks/ }).getByRole("button", { name: 'Mark "Confirm who decides" done' }), info);
  await expect(page.getByTestId("step-progress")).toHaveText("2 of 2 done");

  await press(page, page.getByRole("button", { name: 'Untick "Confirm budget"' }), info);
  await expect(page.getByText("Step unticked.")).toBeVisible();
  await press(page, page.getByRole("button", { name: "Move to Discovery" }), info);
  await expect(page.getByRole("status").filter({ hasText: "Moved to Discovery. Not ticked: Confirm budget." })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sales steps · Discovery" })).toBeVisible();
});

test("[F-032] [F-033] move a deal on the board with the Move button, then lose it with a reason", async ({ page }, info) => {
  await signInAs(page, "rep");
  const company = `Move ${tag()}`;
  const name = `${company} deal`;
  await newCompany(page, info, company);
  await newDeal(page, info, name);

  await page.goto("/deals");
  await press(page, page.getByRole("button", { name: `Move "${name}"` }), info);
  const dialog = page.getByRole("dialog", { name: `Move "${name}"` });
  await expect(dialog.getByRole("button", { name: /Qualification/ })).toBeDisabled();
  await press(page, dialog.getByRole("button", { name: /^Proposal/ }), info);
  await expect(page.getByTestId("board-message")).toContainText("Moved to Proposal. Not ticked: Confirm budget, Confirm who decides.");
  await expect(page.getByRole("region", { name: "Proposal column" }).getByTestId("deal-card").filter({ hasText: name })).toBeVisible();

  await press(page, page.getByRole("button", { name: `Move "${name}"` }), info);
  await press(page, page.getByRole("dialog").getByRole("button", { name: /^Closed Lost/ }), info);
  const lost = page.getByRole("dialog", { name: "Mark as lost" });
  await press(page, lost.getByRole("button", { name: "Mark as lost" }), info);
  await expect(lost.getByText("Pick why the deal was lost.")).toBeVisible();
  await lost.getByLabel("Why was it lost?").selectOption({ label: "Went with a competitor" });
  await press(page, lost.getByRole("button", { name: "Mark as lost" }), info);
  await expect(page.getByTestId("board-message")).toContainText("Marked as lost.");
  await expect(page.getByRole("region", { name: "Closed Lost column" }).getByRole("link", { name })).toBeVisible();

  await press(page, page.getByRole("region", { name: "Closed Lost column" }).getByRole("link", { name }), info);
  await expect(page.getByRole("region", { name: "Stage" })).toContainText("Lost: Went with a competitor");
  await expect(page.getByRole("region", { name: "Timeline" })).toContainText(`${name} lost (Went with a competitor)`);
});

test("[F-032] a deal can be dragged to another stage", async ({ page }, info) => {
  test.skip(info.project.name !== "laptop", "Dragging with a mouse; touch devices use the Move button.");
  await signInAs(page, "rep");
  const company = `Drag ${tag()}`;
  const name = `${company} deal`;
  await newCompany(page, info, company);
  await newDeal(page, info, name);
  await page.goto("/deals");
  await loaded(page);

  const handle = page.getByRole("button", { name: `Drag "${name}"` });
  await expect(handle).toBeVisible();
  const target = page.getByRole("region", { name: "Negotiation column" });
  // Start mid-screen: near an edge the page scrolls while dragging.
  await handle.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" }));
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 20, { steps: 5 });
  // The page can still scroll while dragging, so re-measure the column and keep the pointer inside it.
  for (let i = 0; i < 4; i++) {
    const to = (await target.boundingBox())!;
    const y = Math.min(Math.max(from.y + from.height / 2, to.y + 40), to.y + to.height - 40);
    await page.mouse.move(to.x + to.width / 2, y, { steps: 10 });
  }
  await page.mouse.up();
  await expect(page.getByTestId("board-message")).toContainText("Moved to Negotiation.");
  await expect(target.getByTestId("deal-card").filter({ hasText: name })).toBeVisible();
});

test("[F-036] winning a deal makes the company and its contacts Customers", async ({ page }, info) => {
  await signInAs(page, "rep");
  const company = `Win ${tag()}`;
  await newCompany(page, info, company);
  const companyUrl = recordUrl(page);
  await page.goto("/contacts/new");
  await page.getByLabel("First name").fill("Wendy");
  await page.getByLabel("Last name").fill(company);
  await page.getByLabel("Company", { exact: true }).selectOption({ label: company });
  await press(page, page.getByRole("button", { name: "Create contact" }), info);
  await expect(page.getByText("Contact created.")).toBeVisible();
  const contactUrl = recordUrl(page);
  await expect(page.getByTestId("party-badge")).toHaveText("Prospect");

  await page.goto(companyUrl);
  await newDeal(page, info, `${company} deal`);
  const stage = page.getByRole("region", { name: "Stage" });
  await expect(stage).toContainText(`${company} and its contacts will become Customers.`);
  await press(page, stage.getByRole("button", { name: "Mark as won" }), info);
  await expect(page.getByText(`Won! ${company} and its contacts are now a Customer.`)).toBeVisible();
  await expect(page.getByTestId("stage-badge")).toHaveText("Closed Won");

  await page.goto(contactUrl);
  await expect(page.getByTestId("party-badge")).toHaveText("Customer");
  await expect(page.getByRole("region", { name: "Timeline" })).toContainText("Customer");
  await page.goto(companyUrl);
  await expect(page.getByTestId("party-badge")).toHaveText("Customer");
  await expect(page.getByRole("region", { name: /^Deals/ })).toContainText("Closed Won");
});

test("[F-012] a qualified lead becomes a deal and leaves the Leads list", async ({ page }, info) => {
  await signInAs(page, "rep");
  const company = `Lead ${tag()}`;
  await newCompany(page, info, company);
  const first = `Opn${tag()}`;
  await page.goto("/leads/new");
  await page.getByLabel("First name").fill(first);
  await page.getByLabel("Phone").fill("+1 646 555 0177");
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  await expect(page.getByText("Lead added.")).toBeVisible();
  const leadUrl = recordUrl(page);

  await expect(page.getByRole("link", { name: "Open a deal" })).toHaveCount(0);
  await press(page, page.getByRole("button", { name: "Move to Qualified" }), info);
  await press(page, page.getByRole("link", { name: "Open a deal" }), info);
  await expect(page.getByRole("heading", { name: "Open a deal" })).toBeVisible();
  await expect(page.getByLabel("Deal name")).toHaveValue(`${first} – new deal`);
  await press(page, page.getByRole("button", { name: "Open deal" }), info);
  await expect(page.getByText("Pick a company for this deal.").first()).toBeVisible();
  await expect(page.getByLabel("Deal name")).toHaveValue(`${first} – new deal`);
  await page.getByLabel("Company").selectOption({ label: company });
  await press(page, page.getByRole("button", { name: "Open deal" }), info);

  await expect(page.getByText("Deal opened.")).toBeVisible();
  await expect(page.getByTestId("stage-badge")).toHaveText("Qualification");
  await expect(page.getByRole("region", { name: "What's the next step?" }).getByLabel("Task")).toHaveValue(`Book a discovery meeting with ${first}`);
  await expect(page.getByRole("region", { name: "Details" })).toContainText(first);

  await page.goto(leadUrl);
  await expect(page.getByTestId("lead-status-badge")).toHaveCount(0);
  await expect(page.getByTestId("party-badge")).toHaveText("Prospect");
  await expect(page.getByRole("region", { name: /^Deals/ })).toContainText(`${first} – new deal`);
  await page.goto(`/leads?status=qualified&q=${first}`);
  await expect(page.getByRole("link", { name: new RegExp(first) })).toHaveCount(0);
});

test("[F-074] admins set up the sales steps for each stage", async ({ page }, info) => {
  await signInAs(page, "admin");
  await page.goto("/options#sales-steps");
  const negotiation = page.getByRole("region", { name: "Negotiation steps" });
  await expect(negotiation.getByTestId("step-row").first()).toBeVisible();
  const before = await negotiation.getByTestId("step-row").count(); // includes steps retired by earlier runs
  const label = `Legal review ${tag()}`;
  await negotiation.getByLabel("New step for Negotiation").fill(label);
  await press(page, negotiation.getByRole("button", { name: "Add step" }), info);
  await expect(page.getByText(`Added "${label}".`)).toBeVisible();
  await expect(negotiation.getByTestId("step-row")).toHaveCount(before + 1);
  const row = page.getByRole("region", { name: "Negotiation steps" }).getByTestId("step-row").filter({ has: page.locator(`input[value="${label}"]`) });
  await press(page, row.getByRole("button", { name: "Retire" }), info);
  await expect(page.getByText(`"${label}" is retired.`)).toBeVisible();
});

test("[F-003] a viewer can see the board but not change it", async ({ page }) => {
  await signInAs(page, "viewer");
  await page.goto("/deals");
  await expect(page.getByTestId("deal-card").filter({ hasText: "Acme fleet tracking" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New deal", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Move "/ })).toHaveCount(0);
  await page.goto(BLUEBIRD_DEAL);
  await expect(page.getByRole("button", { name: "Mark as won" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Update forecast" })).toHaveCount(0);
});

for (const [name, path] of [
  ["board", "/deals"],
  ["deal page", BLUEBIRD_DEAL],
  ["new deal", "/deals/new"],
] as const) {
  test(`[F-062] [F-063] the ${name} is accessible and touch-friendly`, async ({ page }) => {
    await signInAs(page, "rep");
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    await loaded(page);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
    expect(await smallTapTargets(page)).toEqual([]);
  });
}
