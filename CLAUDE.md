# Working on Pipeline CRM

- `FEATURES.md` is the source of truth. Before changing behaviour, find or add the feature ID, and add a row to its change history.
- Every test title starts with the IDs it covers, e.g. `test("[F-010] ...")` or `'[F-010] ...'` in pgTAP. `npm run trace` must pass.
- Security lives in the database: every table has RLS with deny-by-default policies, using `private.can_read` / `private.can_write`. A new table needs RLS, policies, explicit `grant`s to `authenticated` (hosted Supabase grants nothing by default), an audit trigger and pgTAP tests for each role.
- Schema changes go in new migrations only. Seed data is made up and for local/CI only. Staging may hold the made-up sample set in `supabase/sample/` (D-031); never production.
- The UI is desktop-first and must work by touch on iPad and phone: tap targets of at least 44px, nothing hover-only. Follow `docs/design/reference-summary-mobile.webp`.
- Before saying a change is finished, run `npm run lint && npm run typecheck && npm test && npm run test:db && npm run test:e2e && npm run trace`.
