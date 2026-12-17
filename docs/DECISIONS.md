# Decision Record — Sales Pipeline & CRM

Each decision has an ID so later changes can reference it. To change one, add a new entry that supersedes it. Don't edit the old one.

| ID | Date | Decision | Status |
|----|------|----------|--------|
| D-001 | 2026-12-17 | **Access is role-based**: Admin, Sales Manager, Sales Rep, Viewer. The database enforces it with Row Level Security, not only the UI. | Agreed |
| D-002 | 2026-12-17 | **Version 1 scope**: Leads, Companies, Contacts, Deals (one pipeline, stages the admin can configure), Activities and Tasks. **Phase 2**: integrations such as email and calendar sync, forecasting, dashboards and custom fields. | Agreed |
| D-003 | 2026-12-17 | **No data migration**. The system starts empty. | Agreed |
| D-004 | 2026-12-17 | **Frontend**: Next.js (App Router) and TypeScript, with Tailwind CSS and shadcn/ui components for a clean, accessible, user-friendly interface. Hosted on Vercel. | Proposed (Claude's choice, as delegated) |
| D-005 | 2026-12-17 | **Sign-in**: Google only, through Supabase Auth. Users get in by invitation, so a Google account on its own isn't enough. | Agreed |
| D-006 | 2026-12-17 | **Environments**: local, staging and production. Staging and production are separate Supabase projects. Every schema change goes through migration files in Git. | Agreed |
| D-007 | 2026-12-17 | **Feature log**: `FEATURES.md` in the repo is the source of truth. Every feature has an ID (`F-xxx`) and acceptance criteria. | Agreed |
| D-008 | 2026-12-17 | **Tests**: Vitest for unit tests, pgTAP for database and security tests, Playwright for end-to-end regression tests. Every test name includes the feature ID it covers, e.g. `[F-020]`. | Agreed |
| D-009 | 2026-12-17 | **CI**: GitHub Actions runs every test layer on every pull request. The main branch is protected, so nothing merges while a test fails. | Agreed |
| D-010 | 2026-12-17 | **Hosting region**: United States. Supabase and Vercel both run in a US region. | Agreed |
| D-011 | 2026-12-17 | **Supabase plan**: Pro for production (backups, no pausing). Free is fine for staging. | Agreed |
| D-012 | 2026-12-17 | **Security is a first-class requirement**. See `docs/SECURITY.md`. Security controls get their own feature IDs and tests. | Agreed |

| D-013 | 2026-12-17 | **Visual style** follows `docs/design/reference-summary-mobile.webp`: light grey page, white rounded cards, large bold headings with a soft subtitle, big-number stat tiles (red for anything overdue), one dark full-width primary button, segmented tabs, and generous spacing. **Desktop and laptop first**, fully usable on a phone. | Agreed |
| D-014 | 2026-12-17 | **iPad and touch are fully supported**: every feature works by touch, including dragging deals between stages. For drag and drop we'll use the dnd-kit library, which handles touch as well as the mouse. The regression tests run on laptop, iPad (landscape and portrait) and phone, with the iPad and phone runs using the Safari engine. | Agreed |
| D-015 | 2026-12-17 | **Local development** uses Colima (a free, lightweight Docker runtime) to run Supabase locally. Node.js 22 is installed with Homebrew. | Agreed |
| D-016 | 2026-12-17 | **GitHub**: the repo is `dragonrush69/pipeline-crm` (private, personal account). It can move to an organisation later with GitHub's "Transfer ownership". | Agreed |
| D-017 | 2026-12-17 | **Branch protection deferred**: it needs GitHub Pro on a private personal repo. Until then, CI still runs on every push and pull request, but merging with failing checks isn't blocked. **Revisit before go-live** or when a second developer joins. | Agreed |
| D-018 | 2026-12-17 | ~~**"Customers"** is the on-screen name for people at a company.~~ Superseded by D-022. | Superseded |
| D-019 | 2026-12-17 | **Sales people sign in to the CRM.** A company's Sales Contact is its owner, so it also decides who can see the company. Adding a sales person under Miscellaneous Options invites them as a user. | Agreed |
| D-020 | 2026-12-17 | **A customer belongs to at most one company at a time.** Moving a customer means unlinking and relinking. | Agreed |
| D-021 | 2026-12-17 | **Dropdown choices are data, not code.** One `option_values` table holds every admin-managed list, starting with company size. | Agreed |
| D-022 | 2026-12-17 | **People are "Contacts"**, each labelled **Prospect** or **Customer**. Companies carry the same label. Supersedes D-018. | Agreed |
| D-023 | 2026-12-17 | **A Prospect becomes a Customer when a deal is won**: the deal's company and all its contacts change automatically. | Agreed |
| D-024 | 2026-12-17 | **Leads are merged into contacts.** A lead is a Prospect contact at an early stage (New, Contacted, Qualified, Unqualified). The Leads screen lists them. No records are copied on conversion. The unused `leads` table will be retired. | Agreed |
| D-025 | 2026-12-17 | **Steps within a qualified lead are tracked as stage checklists on its deal** ("sales steps"), set up by admins. Ticking a step records who and when; steps can have due dates and become tasks. | Agreed |
| D-026 | 2026-12-17 | **Defaults accepted for**: lead sources and unqualified/loss reasons as admin-managed lists; "Going cold" after 14 days (admin setting); lead statuses fixed for now. | Agreed |
| D-027 | 2026-12-17 | **Activities belong to the record they're about** (its Sales Contact), not to whoever logged them, so the whole team handling a record sees its history. Who logged it is kept separately. Reassigning a record (F-022) must move its activities too. | Agreed |
| D-028 | 2026-12-17 | **Times are entered and shown in each user's own time zone**, which their browser reports; US Eastern if unknown. | Agreed |
| D-029 | 2026-12-17 | **Hosted free on GitHub Pages** (supersedes the hosting part of D-004). The app is built as plain files and runs entirely in the browser, which talks straight to Supabase as the signed-in user. There is no app server, so **all rules and security live in the database** (RLS, constraints, triggers and functions); screen checks are for usability only. Record pages use `?id=` addresses (`/deals/view/?id=…`). Pages needs the repository to be public; it holds no secrets and only made-up seed data. | Agreed |
| D-030 | 2026-12-17 | **Expected close date with a confidence level** (High / Medium / Low) on every open deal. Each time the date moves later it counts as a push; two or more pushes flag the deal as slipping. | Agreed |
| D-031 | 2026-12-17 | **Staging has made-up sample data** so the app can be tried out: 8 companies, 14 contacts and leads, 8 deals, tasks and activities, owned by the first admin. Not tagged in names; every sample record's id starts with `dddd`, and `supabase/sample/remove_staging_sample_data.sql` removes it all. Never loaded into production. | Agreed |

## Traceability: how you see the impact of a change

1. Every feature in `FEATURES.md` has an ID.
2. Every test names the feature IDs it covers, e.g. `test("[F-020] rep cannot see another rep's deal", ...)`.
3. A CI script builds a **feature-to-test report** on every pull request:
   - which features a failing test belongs to (impact);
   - which features have no tests (a coverage gap, which fails the build for features marked *Done*).
4. Pull request descriptions list the feature IDs they touch.

## Still open

| # | Question | Owner |
|---|----------|-------|
| O-1 | ~~GitHub account~~ (decided: D-016). Who reviews pull requests? | Kirsty |
| O-2 | Supabase and Vercel accounts to be created and shared with the project. | Kirsty |
| O-3 | Which Google Workspace domain(s) may sign in, if you want a domain allowlist on top of invitations? | Kirsty |
| O-4 | Will you hold data on California residents? If so, the CCPA applies: right to delete and export, which F-091 covers. | Kirsty |
| O-5 | Teams: should managers see only their own team, or every rep? Version 1 assumes their own team. | Kirsty |
