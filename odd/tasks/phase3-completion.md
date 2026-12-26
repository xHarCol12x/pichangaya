# Phase 3 completion

Engram mirror: pending (Engram server unavailable in this session).

## Objective
Finish the frontend decompression phase another agent left in progress, and close the
backend defects that phase depends on.

## Problem
Data fetching, cookies and component splitting are in place, but lists are still unbounded,
calendar days are computed in UTC, finishing a booking early lowers its price, and five
backend specs fail.

## Scope
Backend bookings, clients, ai-tools, auth sessions, specs. Frontend dashboard pages and data layer.
Out of scope: phase 4 (Docker hardening, PgBouncer, observability), plan permission guard.

## Constraints
- Uncommitted work by the user and another agent shares this tree: no commits without the user's approval.
- Only throwaway local databases may be used for verification.

## Tasks
- [x] T1 Repair the five failing backend specs (inline)
- [x] T2 Lima business day for bot availability and monthly counters (inline, test first)
- [x] T3 Keep the charged price when a booking is finished early (inline, test first)
- [x] T4 Bound GET /bookings and GET /clients when `page` is omitted (inline, test first)
- [x] T5 Session refresh race and revocation on password reset (inline, test first)
- [x] T6 Frontend leftovers: proxy convention, dead cache code, broken API calls (inline)
- [x] T7 Verify migrations, overlap constraint and concurrency on a real Postgres; run builds

## Acceptance criteria
- Jest, both typechecks, `nest build` and `next build` pass.
- 100 concurrent attempts at one slot produce 1 booking, 99 conflicts and no 5xx.

## Evidence
- T1-T5: RED observed on 11 tests (plus the missing time util suite), then 18 suites / 86 tests green.
- T4: complete reads are allowed only for windows of up to 124 days; anything else is capped at 200 rows.
- T7, first run: 100 concurrent attempts at one slot gave 100x 500 (Postgres 40P01 deadlocks through the
  exclusion constraint, and P2028). Fixed with a per-field advisory lock under READ COMMITTED.
- T7, second run: 1x 201, 99x 409, 0 5xx in 447 ms; 50 distinct slots all created.
- Both migrations apply to an empty Postgres 15 with no schema drift.
- `nest build`, `next build` and both typechecks pass. Browser check on local throwaway services:
  login, dashboard, bookings, edit in progress, client search, fields, calendar.

## Not verified
- Migrations against a database that already holds data (overlaps or duplicates make them fail).
- Service worker registration (script fetch error in the embedded browser; the file is served with 200).
- Real MercadoPago, email, push and WhatsApp traffic.
- ESLint still reports existing errors (mostly `no-explicit-any`).

## Open
- `/pagar/:id`, the link the bot sends, has no page.
- Plan permissions are enforced only in the UI.
- Work is uncommitted, pending the user's approval.
