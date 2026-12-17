# Security Requirements — Sales Pipeline & CRM

The CRM holds personal and commercial data. These controls apply from the start of version 1. Each one names how it is checked.

## 1. Identity & access
| ID | Control | How it's checked |
|----|---------|------------------|
| S-01 | Google sign-in only, with no passwords stored by us. Invitation required (F-001). | E2E test: an uninvited account is refused. |
| S-02 | Roles are stored in a database table that only admins can change. They are never kept in data the user can edit, such as Supabase `user_metadata`. | pgTAP test: a rep can't update their own role. |
| S-03 | **Row Level Security is on for every table, and access is denied by default.** A CI check fails if any table in the app's schema has RLS turned off. Table permissions are granted explicitly, table by table, so local and hosted Supabase behave the same; signed-out visitors get none. | CI check plus pgTAP tests for each role on each table. |
| S-04 | Deactivated users lose access at once (F-093). | pgTAP and E2E tests. |
| S-05 | Multi-factor authentication is handled by Google. Recommend enforcing 2-step verification in your Google Workspace. | Policy (outside the code). |

## 2. Secrets & keys
| ID | Control |
|----|---------|
| S-10 | The Supabase **service-role key is never sent to the browser**. The app only ever uses the public anon key, which can do nothing outside Row Level Security. CI and the Pages publish both scan the built files for secrets. |
| S-11 | Secrets live in Supabase and GitHub, never in the repo (the Pages build only needs the public Supabase URL and anon key). GitHub secret scanning and push protection are on. |
| S-12 | Staging and production use separate keys and separate Supabase projects. Developers have no production database access by default. The test sign-in form only exists in builds made for local testing, and only works on localhost; the Pages build never includes it. |

## 3. Application
| ID | Control |
|----|---------|
| S-20 | The app has no server of its own (D-029), so every rule that matters is enforced in the database: RLS, check constraints, triggers and functions, each covered by pgTAP tests. Form checks (zod) are for usability only. |
| S-21 | Every page carries a Content-Security-Policy (as a `<meta>` tag, because GitHub Pages can't send headers): only this site's scripts, and data may only go to this site and the Supabase project. GitHub Pages provides HTTPS. Known gap: a meta policy can't stop other sites framing the app (`frame-ancestors`); sign-in and every change still need the user's own session. Checked by E2E tests. |
| S-22 | No raw SQL built from user input. Queries go through the Supabase client or parameterised database functions. |
| S-23 | Errors shown to users never expose internal details or stack traces. |
| S-24 | Exports are limited to managers and admins and are audited (F-062, F-090). |
| S-25 | The duplicate check (F-013) looks across all contacts, including ones the user can't open, so two reps don't chase the same person. It only reveals the name, the Sales Contact and whether the user may open the record; it needs an exact email and returns at most 5 matches. Tested in pgTAP. |
| S-27 | Timeline events are written only by database triggers and are readable only by people who can see the contact or company they're about. Who logged an activity can't be rewritten. |
| S-26 | Only admins can change Prospect / Customer by hand (F-015). The database refuses anyone else, whatever the screen sends. |

## 4. Data protection
| ID | Control |
|----|---------|
| S-30 | Data is hosted in a US region. It's encrypted in transit (TLS) and at rest (Supabase default). |
| S-31 | Production runs on the Pro plan with daily backups. A restore test happens before go-live and then every quarter. |
| S-32 | Audit log (F-090), soft delete (F-092) and right-to-delete (F-091). |
| S-33 | Seed and test data are always made up. Real customer data never goes into local or staging environments. |

## 5. Supply chain & process
| ID | Control |
|----|---------|
| S-40 | The main branch is protected: changes need a pull request, an approving review, and every check passing. Nobody can force-push. **Deferred (D-017): needs GitHub Pro. Must be on before go-live.** |
| S-41 | Dependabot keeps dependencies up to date. `npm audit` fails CI on high or critical issues. |
| S-42 | CodeQL code scanning (security-extended rules) runs on every pull request and weekly. Any finding fails the check. Results are attached to the run, because GitHub's alerts page needs a paid plan for private repos. |
| S-43 | The Supabase security advisor (`supabase db lint`) runs in CI. |
| S-44 | Before go-live: confirm S-40 is on, an internal security review against this document, plus an OWASP ZAP baseline scan of staging. |
