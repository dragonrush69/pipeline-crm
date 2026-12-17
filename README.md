# Pipeline CRM

A sales pipeline and CRM built with Next.js, Supabase and GitHub.

| Document | What it is |
|---|---|
| [FEATURES.md](FEATURES.md) | **Feature log**: every feature, with an ID and acceptance criteria. This is the source of truth. |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Decisions made, and questions still open |
| [docs/SECURITY.md](docs/SECURITY.md) | Security requirements and how each one is checked |

## Run it locally

Needs Node 22+, the Supabase CLI and Docker (or Colima).

```bash
npm install
supabase start            # local database, with the schema and made-up test data
cp .env.example .env.local
# then set NEXT_PUBLIC_SUPABASE_ANON_KEY to ANON_KEY from `supabase status`
npm run dev               # http://localhost:3000
# or test the static build exactly as GitHub Pages serves it:
npm run build && npm run start
```

Locally you can sign in as a seeded test user, e.g. `rep@example.test`, `manager@example.test` or `admin@example.test`. The password is `E2E_TEST_PASSWORD` in `.env.example`. Google sign-in needs a Google OAuth client (see below).

## Tests

Every test name includes the feature ID(s) it checks, e.g. `[F-012]`.

| Command | Layer | What it covers |
|---|---|---|
| `npm test` | Unit (Vitest) | Business rules: weighted values, task grouping, lead validation |
| `npm run test:db` | Database (pgTAP) | Security rules for each role, data rules, audit log, lead conversion |
| `npm run test:e2e` | End-to-end (Playwright) | Real user journeys on a laptop, iPad (landscape and portrait) and a phone |
| `npm run trace` | Traceability | Which features each test covers, and **which features a failing test affects** |

CI (`.github/workflows/ci.yml`) runs all of these on every pull request and publishes the traceability report in the job summary.

## Making a change

1. Add or update the feature in `FEATURES.md` first.
2. Write the tests, tagged with the feature ID.
3. Database changes go in a new file: `supabase migration new <name>`. Never edit a migration that has already been applied.
4. Open a pull request and fill in "Features affected". Everything must pass before it can merge.

## Environments

| | Database | App |
|---|---|---|
| Local | `supabase start` | `npm run dev` |
| Staging | Supabase project (US region, Free plan) | GitHub Pages (see docs/PUBLISHING.md) |
| Production | Supabase project (US region, plan to be decided) | GitHub Pages |

Never set `ENABLE_TEST_LOGIN` in staging or production. The email/password provider must stay **off** in hosted Supabase projects, so only Google sign-in works there.
