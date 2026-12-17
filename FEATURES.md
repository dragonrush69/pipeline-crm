# Feature Log — Sales Pipeline & CRM

The source of truth for what the system does. **Every feature has an ID, and every test names the IDs it covers.**

**Status:** `Planned` → `In progress` → `Done` (a feature is Done only when all its acceptance criteria are tested and passing) → `Changed` / `Retired` (never delete an entry; record what changed and when).

**Phase:** 1 = version 1, 2 = later.

**Roles** (used throughout):

| Role | Can do |
|------|--------|
| **Admin** | Everything. Manages users, roles, teams and pipeline stages. Sees all records. |
| **Sales Manager** | Sees and edits every record owned by their team. Reassigns records within their team. |
| **Sales Rep** | Creates records. Sees and edits only the records they own. |
| **Viewer** | Read-only access to the records of their team. |

---

## Area 0 — Access & users

### F-001 Sign in with Google · Phase 1 · In progress
- A user signs in with a Google account through Supabase Auth.
- Only invited users get in. An uninvited Google account sees an "access not granted" message, and no user record is created.
- Signing out ends the session on that device.

### F-002 Invite and manage users · Phase 1 · Planned
- An admin invites a user by email and gives them a role and a team.
- An admin can change a user's role or team, or deactivate them.
- A deactivated user can no longer sign in, and any session they already have stops working.
- Only admins can see this screen or call these actions.

### F-003 Role-based permissions · Phase 1 · In progress
- The permissions in the Roles table above are enforced **in the database** (Row Level Security) for every table.
- The UI hides actions the user can't perform, but security doesn't depend on it.
- A user can't change their own role.

### F-004 Teams · Phase 1 · In progress
- An admin creates teams and assigns users to them. A user belongs to one team.
- Sales managers and viewers can see only their own team's records (see open question O-5).

---

## Area 1 — Prospects & leads

> D-024: a lead isn't a separate record. It's a **Prospect contact** at an early stage. The same record carries the person from first enquiry to customer, so nothing is copied on conversion.

### F-010 Add a lead · Phase 1 · In progress
- From the Leads screen, a user adds a lead: name, company (pick an existing company, or type a new company name), email, phone, source (F-072), Sales Contact and notes.
- Name is required, plus an email or a phone number. Email and phone are validated.
- This creates a **contact** with type **Prospect** and lead status **New**. Whoever creates it is the Sales Contact by default (F-025 rules).

### F-011 Lead status · Phase 1 · In progress
- Lead statuses are fixed (D-026): **New → Contacted → Qualified**, or **Unqualified**.
- Marking a lead Unqualified needs a reason picked from an admin-managed list (F-073), plus optional notes.
- An Unqualified lead can be reopened (back to Contacted).
- Every status change appears on the contact's timeline (F-041) with who and when.

### F-012 Qualify and open a deal · Phase 1 · Planned
- *Previously "Convert a lead", which copied the lead into new records (D-024).*
- When a lead is Qualified, an **Open a deal** action appears.
- The contact must belong to a company. If they don't yet, the user picks an existing company or creates one; a company with a similar name is suggested to avoid duplicates.
- A deal is created in the first stage, with this contact as its primary contact (F-031). The user gives it a name and an estimated value.
- The contact stays a **Prospect** until a deal is won (F-036). All their history stays on the same record.

### F-013 Duplicate warning · Phase 1 · In progress
- Adding a lead or contact whose email matches an existing contact (ignoring case) shows a warning with a link to the existing record. The user can still save.
- The check covers contacts the user can't open (for example another rep's). For those it shows only the name and Sales Contact, with no link (S-25).

### F-014 Leads list · Phase 1 · In progress
- Lists **Prospect** contacts at a lead stage, in tabs by status with counts: **New · Contacted · Qualified · Unqualified**.
- Search by name, company or email; filter by source and Sales Contact.
- Each lead shows its **last contact** (e.g. "3 days ago") and **next step** (e.g. "Call back · Fri"), and a **Going cold** flag where it applies (F-044). *Built in step 2.*
- A table on laptop and iPad, cards on a phone. Shows only the leads the user may see (F-003).

### F-015 Prospect or Customer · Phase 1 · In progress
- Every contact and every company is labelled **Prospect** (the default) or **Customer**, shown as a badge on lists and pages and usable as a filter.
- They become **Customer automatically when a deal is won** (F-036, D-023): the deal's company and all its contacts.
- An admin can correct the label by hand; the change is audited (F-090).

## Area 2 — Companies & contacts

> D-022: people at a company are **Contacts**, each labelled Prospect or Customer (F-015). This replaces the on-screen name "Customers" (D-018). In the database they're the `contacts` table.

### F-020 Companies · Phase 1 · In progress
- A company has: name (required), website, industry, **company size** (dropdown, F-070), address, **Sales Contact** (F-025), **Primary contact** (F-024), **Prospect/Customer** label (F-015) and notes.
- The Companies list can be searched by name and shows each company's size, Sales Contact, primary contact and label. On a phone, the list shows as cards.
- The company page shows its details, its contacts, its deals, and its timeline and tasks (F-041, F-050).
- Anyone who can write the company can edit it (F-003).

### F-021 Contacts · Phase 1 · In progress
- A contact has: first name (required), last name, job title, email, phone, company, Sales Contact, **Prospect/Customer** label (F-015), **lead status** while a prospect is at a lead stage (F-011), source (F-072) and notes. Email and phone are validated.
- The Contacts list can be searched by name, email or company and filtered by Prospect/Customer. The contact page shows their details, company, deals, timeline and tasks.
- A contact belongs to **at most one company at a time** (D-020).

### F-023 Link and unlink contacts · Phase 1 · In progress
- From a company page, a user can **link** an existing contact or **add a new contact** straight to the company.
- A user can **unlink** a contact from the company. The contact record is kept; it just no longer belongs to that company.
- Linking a contact who already belongs to another company moves them, after a confirmation that names the other company.
- You can only link contacts and companies you're allowed to edit, and you can't link to a company you can't see.

### F-024 Primary contact · Phase 1 · In progress
- A company can have one **Primary contact**, picked from the contacts linked to it. It's shown first, with a "Primary" badge.
- Only a contact linked to that company can be primary (the database enforces this).
- Unlinking or deleting the primary contact clears the company's primary contact.

### F-025 Sales Contact · Phase 1 · In progress
- Every company, contact and deal has a **Sales Contact**: the sales person responsible for it (D-019).
- The Sales Contact is picked from active users with the Sales Rep or Sales Manager role (managed under Miscellaneous Options, F-071).
- The Sales Contact is the record's owner, so it decides who can see and edit it (F-003). Whoever creates a record is its Sales Contact by default.
- Changing the Sales Contact follows the reassignment rules in F-022.

### F-022 Reassign owner · Phase 1 · Planned
- *Note (D-027): when a contact or company changes Sales Contact, its activities must move to the new Sales Contact too, so they stay visible with the record.*
- A manager (within their team) or an admin can change the owner of a lead, company, contact or deal.
- The change is recorded in the audit log (F-090).

---

## Area 3 — Deals & pipeline

### F-030 Pipeline stages · Phase 1 · In progress
- *Built: the default stages and their probabilities. Not built yet: admin editing of stages.*
- One pipeline. The default stages are Qualification, Discovery, Proposal, Negotiation, Closed Won and Closed Lost.
- An admin can add, rename and reorder stages and give each one a win probability (%).
- A stage that still has deals in it can't be deleted.

### F-031 Create and edit deals · Phase 1 · Built
- A deal has: name, company, primary contact, value (USD), expected close date, stage, Sales Contact, and notes.
- Deals are usually opened from a qualified lead (F-012), but can also be created directly from a company page.
- The value can't be negative.

### F-037 Expected close date and confidence · Phase 1 · Built
- Every open deal has an **expected close date** and a **confidence** that it will land then: High, Medium or Low (D-030).
- Both can be changed on the deal page as the date gets closer; each change is shown on the timeline.
- Moving the date later counts as a **push**. Two or more pushes flag the deal as **Slipping**; a date in the past flags it as **Overdue**.
- The board can be filtered by close date (this month, next 30 / 90 days, overdue).

### F-032 Pipeline board · Phase 1 · Built
- A board view (kanban) with one column per stage. Deals are moved by dragging them.
- Each column shows how many deals it holds and their total value.
- The board can be filtered by owner and by expected close date.

### F-033 Win and loss · Phase 1 · Built
- Moving a deal to Closed Lost needs a loss reason.
- Closed deals record the date they closed.

### F-034 Weighted pipeline value · Phase 1 · Built
- The weighted value is the deal value times the stage probability, shown on each deal and as a total on the board.

---

### F-035 Sales steps (stage checklists) · Phase 1 · Built
- Each deal stage can have a **checklist of sales steps**, set up by admins (F-074). Example: Discovery: *Arrange discovery meeting · Meeting held · Needs confirmed*; Proposal: *Proposal drafted · Proposal sent · Proposal reviewed with client*.
- On a deal, the current stage's steps show as a checklist. Ticking a step records **who and when**, and it appears on the timeline (F-041), e.g. "Proposal sent · Dan · 17 Dec".
- A step can be given a **due date** and an assignee. It then appears in My Tasks (F-051) and shows as overdue if missed.
- Each deal shows its progress, e.g. "Proposal · 2 of 3 steps". Steps don't block moving to the next stage, but unticked steps are listed when a deal moves on.
- Changing a stage's steps doesn't change deals that already have ticked steps.

### F-036 Winning a deal makes a customer · Phase 1 · Built
- When a deal moves to **Won**, its company and all of that company's contacts become **Customers** (F-015), and the change appears on their timelines.
- Moving a won deal back to an open stage doesn't turn customers back into prospects; an admin can correct the label by hand.

## Area 4 — Activities & timeline

### F-040 Log an activity · Phase 1 · In progress
- Activity types: Call, Email (logged by hand), Meeting, Note.
- An activity has: type, subject, details, date and time, duration (calls and meetings only), and outcome.
- An activity is linked to a contact, a company or a deal (a lead is a contact, D-024). An activity on a contact also shows on their company.
- An activity belongs to its record's Sales Contact, so everyone who can see the record sees its history (D-027). Who logged it is kept separately and can't be changed.
- Dates and times are entered and shown in each user's own time zone.
- The **quick log** buttons (Call, Email, Meeting, Note) appear on lead/contact, company and deal pages, and are large enough to tap (F-063).

### F-041 Timeline · Phase 1 · In progress
- Every lead, contact, company and deal has a timeline of its activities and key changes (status, stage, owner), newest first.
- Key changes recorded so far: added as a lead, lead status (with the unqualified reason), Prospect/Customer, Sales Contact, linked to or unlinked from a company, company added. Nobody can add or edit these by hand.
- The latest 50 items are shown.

### F-042 My activities · Phase 1 · In progress
- Users see a list of their own recent activities, which can be filtered by type and date.
- Managers and admins can switch to their team's (or everyone's) activities.

---

### F-043 Next step prompt · Phase 1 · In progress
- After logging an activity, the user is asked **"What's the next step?"**, with a task title and due date pre-filled with sensible defaults. They can skip it.
- The record's next step (its earliest open task) is shown on lists and on its page.
- A new lead goes straight to the prompt ("First contact with …"). Suggested due dates skip weekends.

### F-044 Going cold · Phase 1 · In progress
- A lead or open deal is **Going cold** when it has no open task due within the next **14 days** (an admin setting, F-075), or its last activity was more than 14 days ago.
- Going-cold records are flagged on the Leads list and the Deals board, and listed on the Summary screen (F-052).
- The Leads list has a **Going cold** filter. Unqualified leads never go cold. The Deals board part comes with Deals (build step 3).

## Area 5 — Tasks

### F-050 Tasks · Phase 1 · In progress
- A task has: title, due date, priority (low, normal, high), assignee, an optional linked record, and a status (open or done).

### F-051 My tasks · Phase 1 · In progress
- A "My tasks" view grouped into Overdue, Today, Upcoming and Done (the last 14 days). "Today" is the user's own today.
- Overdue tasks are clearly highlighted.
- A big tick button marks a task done (or reopens it). Managers and admins can switch to their team's tasks and assign tasks to their sales people.

### F-052 Home screen ("Today at a glance") · Phase 1 · In progress
- After signing in, users land on a **Summary** page with a "Welcome <first name>" header and the subtitle "Today at a glance". The style follows D-013.
- A row of stat tiles, each opening the matching list when clicked: **Tasks due today**, **Overdue tasks** (number in red when above 0), **Open deals** (count and total value) and **New leads** (this week).
- **Next up**: the user's next tasks and follow-ups in date order, each showing what it's linked to and its due time.
- **Recent activity**: the user's last 10 activities.
- A prominent **+ Quick add** button to log an activity or create a lead, task or deal from anywhere.
- Managers get a **My team** toggle (segmented tabs) that switches every tile to show their team's figures.

---

## Area 6 — Usability

### F-060 Global search · Phase 1 · Planned
- One search box finds leads, contacts, companies and deals by name, email or company, and respects permissions.

### F-061 Responsive, accessible UI · Phase 1 · In progress
- **Designed for desktop and laptop first**, with full functionality on a phone.
- **Desktop:** a left sidebar for navigation (Summary, Leads, Deals, Contacts, Companies, Tasks, Activities, plus Settings for admins), with tables and the pipeline board using the full width.
- **Phone:** the same pages, with a bottom tab bar (Summary, Leads, Deals, Tasks, More). Tables become stacked cards, the pipeline board scrolls sideways one stage at a time, and the stat tiles wrap.
- **iPad:** full functionality in landscape and portrait. Landscape uses the desktop layout with a sidebar that can be collapsed. Portrait collapses the sidebar into a menu button.
- Everyday tasks work on a phone: logging an activity, adding a lead, completing a task and moving a deal's stage.

### F-063 Touch support · Phase 1 · In progress
- Everything works by touch as well as with a mouse and keyboard, on iPad, phones and touch-screen laptops.
- On the pipeline board, deals can be dragged between stages with a finger (press and hold, then drag). There's also a "Move to stage…" option on every deal for anyone who finds dragging awkward.
- Buttons, links and other tap targets are at least 44×44 px.
- Nothing depends on hovering: any action or information shown on hover can also be reached by tapping.
- Form fields open the right on-screen keyboard (email, phone, number or date).
- Swipe left on a task or activity card to complete or delete it (phone and iPad).

### F-064 Device test matrix · Phase 1 · In progress
- The end-to-end regression tests run on four profiles:
  - laptop, 1440×900, mouse;
  - iPad landscape, 1180×820, touch, Safari (WebKit);
  - iPad portrait, 820×1180, touch, Safari (WebKit);
  - phone, 390×844, touch, Safari (WebKit).
- Touch profiles test the drag between pipeline stages and the swipe gestures with real touch events.
- Meets WCAG 2.1 AA for contrast, keyboard navigation and form labels, checked automatically in the end-to-end tests.

### F-062 Export to CSV · Phase 1 · Planned
- Managers and admins can export list views to CSV. Reps and viewers can't.
- Every export is recorded in the audit log.

---

## Area 7 — Miscellaneous Options (admins only)

### F-070 Dropdown options · Phase 1 · In progress
- A **Miscellaneous Options** page, visible only to admins, manages the choices in the system's dropdowns. The first list is **Company size**; more lists (e.g. industry, lead source, loss reasons) can be added the same way.
- Admins can add an option, rename it, change its order, and **retire** it. A retired option stays on records that already use it but can't be picked for new ones.
- Options can't be deleted once in use, so history isn't lost.
- Only admins can change options; the database enforces this. Everyone can see the active options.
- Default company sizes: 1–10, 11–50, 51–200, 201–500, 501–1,000, 1,001+ people.

### F-071 Sales people · Phase 1 · In progress
- Under Miscellaneous Options, admins see a **Sales people** list: every user with the Sales Rep or Sales Manager role, their team, and whether they're active or invited.
- An admin adds a sales person by entering their name, email (their Google account), role and team. This sends an invitation (F-002); they appear as "Invited" until they first sign in.
- An admin can deactivate a sales person (F-002). Their companies keep them as Sales Contact until reassigned, and they no longer appear in the Sales Contact picker.

### F-072 Lead sources · Phase 1 · In progress
- The lead **Source** dropdown is an admin-managed list under Miscellaneous Options (same rules as F-070). Defaults: Website, Referral, Event, Outbound, Other.

### F-073 Unqualified and loss reasons · Phase 1 · In progress
- **Unqualified reasons** (F-011) and **deal loss reasons** (F-033) are admin-managed lists (same rules as F-070). Defaults: No budget, No need, Wrong contact, Went with a competitor, No response, Other.

### F-074 Sales steps setup · Phase 1 · Planned
- Under Miscellaneous Options, admins set the checklist steps for each deal stage (F-035): add, rename, reorder and retire steps.

### F-075 Going cold setting · Phase 1 · In progress
- Admins set the number of days after which a lead or deal is **Going cold** (F-044). Default 14.

## Area 9 — Security & compliance (see docs/SECURITY.md)

### F-090 Audit log · Phase 1 · In progress
- These are recorded with who, what, when and the before/after values: create, update and delete on every business record; role, team and user-status changes; exports; and sign-ins.
- Only admins can read the audit log. Nobody can edit or delete it through the app.

### F-091 Delete or export a person's data · Phase 1 · Planned
- An admin can export everything held about one contact or lead, and permanently erase them (CCPA-style requests).
- The erasure itself is recorded in the audit log without the personal details.

### F-092 Soft delete and restore · Phase 1 · In progress
- Deleting a record hides it for 30 days, during which an admin can restore it. After that it is purged.

### F-093 Session security · Phase 1 · In progress
- Sessions expire after 12 hours of inactivity.
- Deactivating a user ends their sessions within 5 minutes.

### F-094 Sign-in tracking · Phase 1 · Built
- Every sign-in is recorded with who, when and how (Google, or the local test sign-in). Opening the app while already signed in is recorded too, at most once per person per day (in their time zone).
- Admins have a **Sign-ins** page: everyone's role, **last signed in** and **last active**, and invited people who haven't signed in yet; then a history of sign-ins, newest first, that can be filtered by person and date and can include app opens.
- The Sales people list (F-071) shows when each person last signed in.
- Only admins can see any of this (F-090). Nobody can edit or delete the records.

---

## Phase 2 (not built yet)
- F-100 Gmail / Google Calendar sync
- F-101 Forecasting
- F-102 Dashboards & reports
- F-103 Custom fields
- F-104 Multiple pipelines
- F-105 CSV import

---

## Change history
| Date | Change | Features |
|------|--------|----------|
| 2026-12-17 | First version | F-001 – F-093 |
| 2026-12-17 | Home screen redesigned as "Today at a glance" with stat tiles; layout is desktop-first and phone-ready (D-013) | F-052, F-061 |
| 2026-12-17 | iPad support (landscape and portrait), touch support, and tests on four devices | F-061, F-063, F-064 |
| 2026-12-17 | Foundation built: database schema and access rules for every feature, sign-in, layout, Summary screen. Business rules for leads, deals, tasks and audit are enforced and tested in the database; their screens come next. | F-001, F-003, F-004, F-052, F-061, F-063, F-064, F-090, F-092, F-093 |
| 2026-12-17 | Companies reworked: size dropdown, Sales Contact, primary customer, linking customers; "Contacts" become "Customers" on screen; new Miscellaneous Options area | F-020, F-021, F-023, F-024, F-025, F-070, F-071 |
| 2026-12-17 | Leads merged into contacts (Prospect → Customer when a deal is won); "Customers" renamed "Contacts"; deals gain stage checklists (sales steps); next-step prompt and Going cold; new admin lists for sources, reasons, steps | F-010 – F-015, F-020 – F-025, F-031, F-035, F-036, F-040, F-043, F-044, F-072 – F-075 |
| 2026-12-17 | Build step 1: Leads list and New lead form, lead status with Unqualified reasons, duplicate email warning, similar company check, Prospect/Customer labels and admin correction, Contacts filter, "Customers" screens renamed "Contacts" (old links redirect), lead sources and reasons under Miscellaneous Options. Forms keep what was typed after an error. | F-010, F-011, F-013, F-014, F-015, F-020, F-021, F-072, F-073 |
| 2026-12-17 | Build step 2: quick log (Call, Email, Meeting, Note), "What's the next step?" prompt, timelines on contact and company pages, Tasks page with tick-off and assigning, Activities page with filters, Going cold on the Leads list and Summary with an admin setting. Times shown in each user's time zone. Contact links on company pages enlarged for touch. | F-014, F-040, F-041, F-042, F-043, F-044, F-050, F-051, F-052, F-063, F-075 |
| 2026-12-17 | Build step 3: deals board with drag and a Move button for touch, deal pages, sales steps with tasks, Lost reason, Won makes Customers, Open a deal from a qualified lead, expected close date with High/Medium/Low confidence and push count (new F-037), Deals cards on company and contact pages, sales steps under Miscellaneous Options | F-012, F-030 – F-037, F-074 |
| 2026-12-17 | Rebuilt to run on GitHub Pages (D-029): the app now runs in the browser and talks straight to Supabase; record addresses change to `/contacts/view/?id=…` (same for companies and deals); security policy moves into the page. No change to what users can see or do. | F-001, F-003, F-093, S-20, S-21 |
| 2026-12-17 | Fix: the GitHub Pages build now leaves the local-only test sign-in out entirely (the publish check caught it; it could never be shown, as it needs the setting to be "true") | F-001, S-12 |
| 2026-12-17 | Fix: signing in on the live site sent people straight back to sign-in. The hosted database gave signed-in users no table permissions, so the app couldn't read their profile; permissions are now granted explicitly (same locally and hosted). The sign-in page now also shows why someone was sent back. | F-001, F-093, S-03 |
| 2026-12-17 | New F-094: sign-in tracking. Daily "opened the app" record, and an admin-only Sign-ins page with last signed in, last active and a filterable history. | F-071, F-090, F-094 |
| 2026-12-17 | Miscellaneous options is now a menu; each list, Sales steps, Going cold and Sales people open on their own page. | F-070 |
