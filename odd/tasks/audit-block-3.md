# Audit block 3: production Docker, CI, monitoring and large pages

Engram mirror: pending (Engram server unavailable in this session).

## Objective
Run the product from production images, catch regressions on every push, see failures when they happen, and make
the largest pages maintainable.

## Constraints
- Page splitting must not change behavior or appearance.
- `.env*` files stay unread and unedited; new variables are documented in README.
- No paid or external service is contracted; anything that needs an account stays with the user.
- Work-unit commits on `harcol`; push, PR and deploy stay with the user. Route: inline.

## Tasks
- [x] T1 Health endpoints, structured logs with request id, and metrics for API and worker
- [x] T2 Production images (API, worker, migrations, frontend, AI service) and production Compose
- [x] T3 Prometheus configuration with alert rules
- [x] T4 GitHub Actions: tests, typecheck, lint without new problems, migrations, images, advisories
- [x] T5 Split dashboard, clients, calendar, bookings, fields, super-admin and settings pages
- [x] T6 Full verification: jest, builds, images running together, browser

## Out of scope
Hosted error tracking and alert delivery (need an account), PgBouncer, existing lint debt.

## Decisions
- Debian images instead of Alpine: `pnpm install` crashed there (exit 139).
- The API stays ready without Redis because it can still serve requests; the worker does not.
- Existing lint problems are recorded in `eslint-suppressions.json`, so only new ones fail.
- Advisories run in their own workflow: a new one must not block an unrelated change.

## Evidence
- Backend: typecheck, 190 unit tests, 4 end-to-end tests; migrations apply and match the schema.
- Frontend: typecheck, 4 tests on the dashboard calculations, production build inside the image.
- Page split: every class and visible text of the seven pages is still present. In the browser: dates, layout
  editing, calendar drag (allowed and rejected), client and field forms, deletion refusal, booking actions,
  settings tabs, tenant dialogs.
- Production stack: all services healthy. Redis stopped: API degraded, worker down. Postgres stopped: API down.
  Both recover. Prometheus scrapes API and worker and raises ServiceDown (pending) when the worker stops.
- The tests for health and metrics were written with the code; no failing run was observed first.

## Not verified
- The workflows on GitHub (they run after a push); their commands were run locally, except the audit in CI.
- A real deployment behind HTTPS, alert delivery, and the service worker, which the test browser refuses to register.
