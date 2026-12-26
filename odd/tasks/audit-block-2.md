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
- [ ] T1 Revocable access tokens (session id checked per request), no token in bodies or query strings
- [ ] T2 Login: one generic error, equal timing, limit per account, configurable proxy trust
- [ ] T3 Queues never block a response; reset links never stored in Redis or in clear text in Postgres
- [ ] T4 Compose: Redis password, internal services on loopback; seed without fixed passwords
- [ ] T5 Validate plans and subscriptions; tenant lock, transaction and audit on manual changes
- [ ] T6 n8n webhook token; bot finds venues by itself; no dead payment link
- [ ] T7 Clean 403 for accounts without a tenant; create customers by hand; tenant stats
- [ ] T8 Refuse to delete fields or venues with upcoming bookings, and say why in the UI
- [ ] T9 Real analytics instead of hardcoded figures
- [ ] T10 Dependency upgrades
- [ ] T11 Full verification: jest, typechecks, builds, HTTP and browser checks

## Out of scope (block 3)
Production Docker images, CI, monitoring, splitting large pages.
