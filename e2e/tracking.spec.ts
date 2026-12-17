import { expect, test, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { isTouch, press, signInAs, smallTapTargets, loaded } from "./helpers";

const tag = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const SOFIA = "/contacts/view/?id=60000000-0000-0000-0000-000000000002";
const BEN = "/contacts/view/?id=60000000-0000-0000-0000-000000000003";
const BLUEBIRD = "/companies/view/?id=20000000-0000-0000-0000-000000000002";

/** Adds a lead; lands on "What's the next step?". */
async function addLead(page: Page, info: TestInfo, first: string) {
  await page.goto("/leads/new");
  await page.getByLabel("First name").fill(first);
  await page.getByLabel("Phone").fill("+1 646 555 0123");
  await press(page, page.getByRole("button", { name: "Add lead" }), info);
  await expect(page.getByText("Lead added.")).toBeVisible();
}

test("[F-043] [F-040] [F-041] a new lead gets a next step, then a logged call", async ({ page }, info) => {
  await signInAs(page, "rep");
  const first = `Trk${tag()}`;
  await addLead(page, info, first);

  const prompt = page.getByRole("region", { name: "What's the next step?" });
  await expect(prompt.getByLabel("Task")).toHaveValue(`First contact with ${first}`);
  await expect(prompt.getByLabel("Due date")).not.toHaveValue("");
  await press(page, prompt.getByRole("button", { name: "Add next step" }), info);
  await expect(page.getByText("Task added.")).toBeVisible();
  const tasks = page.getByRole("region", { name: /^Tasks/ });
  await expect(tasks.getByTestId("task")).toContainText(`First contact with ${first}`);

  const log = page.getByRole("region", { name: "Log activity" });
  await press(page, log.getByRole("link", { name: "Call" }), info);
  await expect(log.getByLabel("Subject")).toHaveValue(`Call with ${first} Lead`.replace(" Lead", ""));
  await log.getByLabel("Duration (minutes)").fill("15");
  await log.getByLabel("Outcome").fill("Left voicemail");
  await log.getByLabel("Details").fill("Will try again Monday.");
  await press(page, log.getByRole("button", { name: "Save call" }), info);
  await expect(page.getByText("Activity logged.")).toBeVisible();
  await expect(page.getByRole("region", { name: "What's the next step?" }).getByLabel("Task")).toHaveValue(`Follow up with ${first}`);
  await press(page, page.getByRole("link", { name: "Skip" }), info);
  await expect(page.getByRole("region", { name: "What's the next step?" })).toHaveCount(0);

  const timeline = page.getByRole("region", { name: "Timeline" });
  await expect(timeline.getByTestId("timeline-activity").first()).toContainText(`Call with ${first}`);
  await expect(timeline.getByTestId("timeline-activity").first()).toContainText("Left voicemail");
  await expect(timeline.getByTestId("timeline-activity").first()).toContainText("15 min");
  await expect(timeline.getByTestId("timeline-activity").first()).toContainText("Dan Rep");
  await expect(timeline.getByTestId("timeline-event")).toContainText(["Added as a lead"]);
});

test("[F-040] an activity needs a subject, and what was typed is kept", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto(`${SOFIA}&log=meeting#log`);
  const log = page.getByRole("region", { name: "Log activity" });
  await log.getByLabel("Subject").fill("");
  await log.getByLabel("Details").fill("Talked through pricing tiers.");
  await press(page, log.getByRole("button", { name: "Save meeting" }), info);
  await expect(log.getByText("Add a subject")).toBeVisible();
  await expect(log.getByLabel("Details")).toHaveValue("Talked through pricing tiers.");
});

test("[F-041] [F-011] a status change appears on the timeline", async ({ page }, info) => {
  await signInAs(page, "rep");
  const first = `Tl${tag()}`;
  await addLead(page, info, first);
  await press(page, page.getByRole("region", { name: "Lead status" }).getByRole("button", { name: "Move to Contacted" }), info);
  await expect(page.getByRole("region", { name: "Timeline" }).getByTestId("timeline-event").first()).toContainText("Lead status: New → Contacted");
});

test("[F-050] [F-051] a task is ticked off on the record and shows as done on the Tasks page", async ({ page }, info) => {
  await signInAs(page, "rep");
  const first = `Done${tag()}`;
  await addLead(page, info, first);
  await press(page, page.getByRole("region", { name: "What's the next step?" }).getByRole("button", { name: "Add next step" }), info);
  await press(page, page.getByRole("button", { name: `Mark "First contact with ${first}" done` }), info);
  await expect(page.getByText("Task done.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Tasks (0)" })).toBeVisible();

  await page.goto("/tasks");
  const doneGroup = page.getByTestId("group-done");
  await expect(doneGroup).toContainText(`First contact with ${first}`);
  await press(page, doneGroup.getByRole("button", { name: `Reopen "First contact with ${first}"` }), info);
  await expect(page.getByText("Task reopened.")).toBeVisible();
  await expect(page.getByTestId("group-done")).not.toContainText(`First contact with ${first}`);
});

test("[F-051] My tasks are grouped into Overdue, Today and Upcoming", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/tasks");
  await expect(page.getByTestId("group-overdue")).toContainText("Chase signed NDA");
  await expect(page.getByTestId("group-overdue")).toContainText("Overdue");
  await expect(page.getByTestId("group-upcoming")).toContainText("Send pricing to Sofia");
  await expect(page.getByTestId("group-upcoming")).toContainText("Renewal reminder for Pat");

  const title = `Today task ${tag()}`;
  const today = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  await press(page, page.getByText("New task", { exact: true }), info);
  await page.getByLabel("Task", { exact: true }).fill(title);
  await page.getByLabel("Due date").fill(today);
  await page.getByLabel("Time").fill("23:59");
  await press(page, page.getByRole("button", { name: "Add task" }), info);
  await expect(page.getByText("Task added.")).toBeVisible();
  await expect(page.getByTestId("group-today")).toContainText(title);
});

test("[F-050] [F-003] a manager can assign a task to a rep", async ({ page }, info) => {
  await signInAs(page, "manager");
  const title = `For Dan ${tag()}`;
  await page.goto("/tasks");
  await press(page, page.getByText("New task", { exact: true }), info);
  await page.getByLabel("Task", { exact: true }).fill(title);
  await page.getByLabel("Assigned to").selectOption({ label: "Dan Rep" });
  await press(page, page.getByRole("button", { name: "Add task" }), info);
  await expect(page.getByText("Task added.")).toBeVisible();
  await expect(page.getByTestId("group-upcoming")).not.toContainText(title); // not the manager's own
  await page.goto("/tasks?view=team");
  await expect(page.getByTestId("group-upcoming")).toContainText(title);
});

test("[F-014] [F-043] [F-044] the Leads list shows last contact, next step and Going cold", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/leads?status=contacted");
  const sofia = page.locator("[data-testid=lead-row], [data-testid=lead-card]").filter({ visible: true }).filter({ hasText: "Sofia Ramos" });
  await expect(sofia).toContainText("2 days ago");
  await expect(sofia).toContainText("Send pricing to Sofia");
  await expect(sofia.getByTestId("cold-badge")).toHaveCount(0);

  await page.goto("/leads?status=new");
  const avery = page.locator("[data-testid=lead-row], [data-testid=lead-card]").filter({ visible: true }).filter({ hasText: "Avery Chen" });
  await expect(avery.getByTestId("cold-badge")).toBeVisible();
  await expect(avery).toContainText("Never");

  await press(page, page.getByTestId("cold-filter"), info);
  await expect(page).toHaveURL(/cold=1/);
  await expect(page.locator("[data-testid=lead-row], [data-testid=lead-card]").filter({ visible: true }).filter({ hasText: "Avery Chen" })).toHaveCount(1);
  await page.goto("/leads?status=contacted&cold=1");
  await expect(page.locator("[data-testid=lead-row], [data-testid=lead-card]").filter({ visible: true }).filter({ hasText: "Sofia Ramos" })).toHaveCount(0);
});

test("[F-044] [F-052] the Summary lists leads going cold", async ({ page }, info) => {
  await signInAs(page, "rep");
  const list = page.getByTestId("cold-list");
  await expect(list).toContainText("Ben Ortiz");
  await expect(list).toContainText("Bluebird Clinics");
  await press(page, page.getByRole("link", { name: /^See all/ }), info);
  await expect(page).toHaveURL(/\/leads\/\?cold=1/);
  await expect(page.locator("[data-testid=lead-row], [data-testid=lead-card]").filter({ visible: true }).filter({ hasText: "Ben Ortiz" })).toHaveCount(1);
});

test("[F-041] [F-040] a contact's activity shows on their company's timeline", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto(BLUEBIRD);
  const timeline = page.getByRole("region", { name: "Timeline" });
  const meeting = timeline.getByTestId("timeline-activity").filter({ hasText: "Discovery meeting" });
  await expect(meeting).toContainText("Good fit");
  await press(page, meeting.getByRole("link", { name: "Ben Ortiz" }), info);
  await expect(page).toHaveURL((u) => u.pathname + u.search === BEN);
});

test("[F-042] My activities can be filtered by type", async ({ page }, info) => {
  await signInAs(page, "rep");
  await page.goto("/activities");
  await expect(page.getByTestId("activity").filter({ hasText: "Intro call" })).toHaveCount(1);
  await press(page, page.getByRole("navigation", { name: "Activity type" }).getByRole("link", { name: "Meetings" }), info);
  await expect(page.getByTestId("activity").filter({ hasText: "Discovery meeting" })).toHaveCount(1);
  await expect(page.getByTestId("activity").filter({ hasText: "Intro call" })).toHaveCount(0);
});

test("[F-003] [F-040] a viewer sees the timeline but can't log or tick tasks", async ({ page }) => {
  await signInAs(page, "viewer");
  await page.goto(SOFIA);
  await expect(page.getByRole("region", { name: "Timeline" })).toContainText("Intro call");
  await expect(page.getByRole("region", { name: "Log activity" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: /^Tasks/ }).getByRole("button")).toHaveCount(0);
});

test("[F-075] admins set when leads go cold", async ({ page }, info) => {
  await signInAs(page, "admin");
  await page.goto("/options#going-cold");
  const card = page.getByRole("region", { name: "Going cold" });
  await card.getByLabel("Days").fill("0");
  expect(await card.getByLabel("Days").evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false); // 1–90 only
  await page.getByRole("region", { name: "Going cold" }).getByLabel("Days").fill("14"); // keep the default for other tests
  await press(page, page.getByRole("region", { name: "Going cold" }).getByRole("button", { name: "Save" }), info);
  await expect(page.getByText("Leads now go cold after 14 days.")).toBeVisible();
});

test("[F-063] tracking is big enough to tap", async ({ page }, info) => {
  test.skip(!isTouch(info), "touch devices only");
  await signInAs(page, "rep");
  for (const path of [`${SOFIA}&log=call`, "/tasks", "/activities", BLUEBIRD]) {
    await page.goto(path);
    expect(await smallTapTargets(page), path).toEqual([]);
  }
});

for (const [name, path] of [["Tasks", "/tasks"], ["Activities", "/activities"], ["contact with a log form", `${SOFIA}&log=call`], ["next step", `${SOFIA}?next=call`]] as const) {
  test(`[F-061] the ${name} page has no serious accessibility problems`, async ({ page }) => {
    await signInAs(page, "rep");
    await page.goto(path);
    await loaded(page);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  });
}
