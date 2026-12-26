# Audit block 2: sessions, limits, Redis, validation and broken features

Engram mirror: pending (Engram server unavailable in this session).

## Objective
Close the medium findings of the 2026-12-25 audit: revocable sessions, login limits, Redis exposure, unvalidated
admin input, vulnerable dependencies and screens that call missing endpoints or show invented numbers.

## Constraints
- Test first where a deterministic test exists; HTTP checks only on throwaway local databases.
- No schema migration: every change must deploy on the current database.
- `.env*` files stay unread and unedited; new variables are documented in README.
- Work-unit commits on `harcol`; push and PR stay with the user. Route: inline.

## Tasks
- [x] T1 Revocable access tokens (session id checked per request), no token in bodies or query strings
- [x] T2 Login: one generic error, equal timing, limit per account, configurable proxy trust
- [x] T3 Queues never block a response; reset links never stored in Redis or in clear text in Postgres
- [x] T4 Compose: Redis password, internal services on loopback; seed without fixed passwords
- [x] T5 Validate plans and subscriptions; tenant lock, transaction and audit on manual changes
- [x] T6 n8n webhook token; bot finds venues by itself; no dead payment link
- [x] T7 Clean 403 for accounts without a tenant; create customers by hand; tenant stats
- [x] T8 Refuse to delete fields or venues with upcoming bookings, and say why in the UI
- [x] T9 Real analytics instead of hardcoded figures
- [x] T10 Dependency upgrades
- [x] T11 Full verification: jest, typechecks, builds, HTTP and browser checks

## Out of scope (block 3)
Production Docker images, CI, monitoring, splitting large pages.

## Decisions
- Access tokens carry the session id. Tokens issued before this change get a 401 and the client refreshes them.
- The login limit counts per account (10 attempts per 15 minutes), so anyone can block an account for that time;
  a password reset lifts the block. Registration still reveals that an email exists.
- The bot no longer sends a payment link: the page it pointed to does not exist.
- The forecast is the average of each weekday over up to 8 weeks, and is hidden with less than 2 weeks of history.
- Three moderate advisories stay in production packages (cron-parser, semver, uuid), plus development-only ones:
  their fixes were not reached by updating within the current versions.

## Evidence
- RED was observed first only for field and venue removal. The other tests were written with their code; the
  failures reproduced over HTTP during the audit served as the earlier evidence.
- Backend: typecheck, `nest build`, Jest 30 suites / 176 tests. Frontend: typecheck and `next build`.
- ESLint (frontend): 130 problems, 106 errors; it was 136 / 106 before the block.
- `pnpm audit`: no critical advisories left; no high ones in production packages. Two high ones remain in backend
  development tooling (deepmerge-ts, effect).
- HTTP on throwaway Postgres and Redis: revocation on logout and password change, refresh rotation, account limit
  with rotating addresses, registration and reset with Redis stopped, single-use hashed reset tokens, plan and
  subscription validation, 5 parallel extensions, 20 delete/book races, 403 without a tenant, bot booking, seed.
- Browser: analytics (30 days), dashboard widget, blocked field removal, manual customer, tenant detail and page.

## Not verified
- The n8n workflow was only checked as valid JSON, not run against n8n or Evolution API.
- A manual subscription change at the same time as a Mercado Pago payment was not run; both take the tenant lock.
- Venue removal was checked over HTTP, not in the browser.
- `docker compose up` was not run; only its configuration was validated.
- The browser logged that the service worker script could not be fetched; the cause was not investigated.
- Native review: `gentle-ai` is not on PATH.

## Next step
Push `harcol` when the user decides.
