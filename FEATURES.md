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

## Area 1 — Leads

### F-010 Create and edit leads · Phase 1 · Planned
- A lead has: name, company name, email, phone, source (web, referral, event, outbound, other), status, owner, and notes.
- Required: name, plus either email or phone.
- The creator becomes the owner by default.
- Emails and phone numbers are validated.

### F-011 Lead status · Phase 1 · Planned
- Statuses: New → Contacted → Qualified / Unqualified.
- Marking a lead Unqualified needs a reason.
- Every status change is recorded on the lead's timeline (F-040).

### F-012 Convert a lead · Phase 1 · Planned
- A qualified lead can be converted into a Contact, a Company (new or existing) and, optionally, a Deal.
- The lead's activities and tasks move to the new records.
- A converted lead is read-only and links to the records it became.

### F-013 Duplicate warning · Phase 1 · Planned
- Creating a lead or contact whose email matches an existing one shows a warning with a link to the existing record. The user can still save.

### F-014 Lead list · Phase 1 · Planned
- Lists leads in a table that can be sorted and filtered by status, source and owner, and searched by name, company or email.
- Shows only the leads the user is allowed to see (F-003).

---

## Area 2 — Companies & customers

> On screen, people at a company are called **Customers** (D-018). In the database they're the `contacts` table.

### F-020 Companies · Phase 1 · In progress
- A company has: name (required), website, industry, **company size** (dropdown, F-070), address, **Sales Contact** (F-025), **Primary customer** (F-024) and notes.
- The Companies list can be searched by name and shows each company's size, Sales Contact and primary customer. On a phone, the list shows as cards.
- The company page shows its details, its linked customers, and (once built) its deals, activities and tasks.
- Anyone who can write the company can edit it (F-003).

### F-021 Customers · Phase 1 · In progress
- A customer has: first name (required), last name, job title, email, phone, company, owner and notes. Email and phone are validated.
- The Customers list can be searched by name, email or company. The customer page shows their details and their company.
- A customer belongs to **at most one company at a time** (D-020).

### F-023 Link and unlink customers · Phase 1 · In progress
- From a company page, a user can **link** an existing customer (search by name or email) or **add a new customer** straight to the company.
- A user can **unlink** a customer from the company. The customer record is kept; it just no longer belongs to that company.
- Linking a customer who already belongs to another company moves them, after a confirmation that names the other company.
- You can only link customers and companies you're allowed to edit, and you can't link to a company you can't see.

### F-024 Primary customer · Phase 1 · In progress
- A company can have one **Primary customer**, picked from the customers linked to it. It's shown first, with a "Primary" badge.
- Only a customer linked to that company can be primary (the database enforces this).
- Unlinking or deleting the primary customer clears the company's primary customer.

### F-025 Sales Contact · Phase 1 · In progress
- Every company has a **Sales Contact**: the sales person responsible for it (D-019).
- The Sales Contact is picked from active users with the Sales Rep or Sales Manager role (managed under Miscellaneous Options, F-071).
- The Sales Contact is the company's owner, so it decides who can see and edit the company (F-003). Whoever creates a company is its Sales Contact by default.
- Changing the Sales Contact follows the reassignment rules in F-022.

### F-022 Reassign owner · Phase 1 · Planned
- A manager (within their team) or an admin can change the owner of a lead, company, contact or deal.
- The change is recorded in the audit log (F-090).

---

## Area 3 — Deals & pipeline

### F-030 Pipeline stages · Phase 1 · Planned
- One pipeline. The default stages are Qualification, Discovery, Proposal, Negotiation, Closed Won and Closed Lost.
- An admin can add, rename and reorder stages and give each one a win probability (%).
- A stage that still has deals in it can't be deleted.

### F-031 Create and edit deals · Phase 1 · Planned
- A deal has: name, company, primary contact, value (USD), expected close date, stage, owner, and notes.
- The value can't be negative.

### F-032 Pipeline board · Phase 1 · Planned
- A board view (kanban) with one column per stage. Deals are moved by dragging them.
- Each column shows how many deals it holds and their total value.
- The board can be filtered by owner and by expected close date.

### F-033 Win and loss · Phase 1 · Planned
- Moving a deal to Closed Lost needs a loss reason.
- Closed deals record the date they closed.

### F-034 Weighted pipeline value · Phase 1 · Planned
- The weighted value is the deal value times the stage probability, shown on each deal and as a total on the board.

---

## Area 4 — Activities & timeline

### F-040 Log an activity · Phase 1 · Planned
- Activity types: Call, Email (logged by hand), Meeting, Note.
- An activity has: type, subject, details, date and time, duration (calls and meetings only), and outcome.
- An activity is linked to a lead, a contact, a company or a deal.

### F-041 Timeline · Phase 1 · Planned
- Every lead, contact, company and deal has a timeline of its activities and key changes (status, stage, owner), newest first.

### F-042 My activities · Phase 1 · Planned
- Users see a list of their own recent activities, which can be filtered by type and date.

---

## Area 5 — Tasks

### F-050 Tasks · Phase 1 · Planned
- A task has: title, due date, priority (low, normal, high), assignee, an optional linked record, and a status (open or done).

### F-051 My tasks · Phase 1 · Planned
- A "My tasks" view grouped into Overdue, Today, Upcoming and Done.
- Overdue tasks are clearly highlighted.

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
