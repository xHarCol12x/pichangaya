# Audit block 1: severe findings

Engram mirror: pending (Engram server unavailable in this session).

## Objective
Close the eight severe findings of the 2026-12-25 audit.

## Constraints
- Test first where a deterministic test exists; HTTP checks only on throwaway local databases.
- Keep what each plan can do in the UI today: no paying customer loses a feature.
- Work-unit commits on `harcol`; push and PR stay with the user. Route: inline.

## Tasks
- [x] T1 Lock the booking row before reading it, so simultaneous edits keep price and duration in sync
- [x] T2 Serialize plan activations per tenant and convert remaining time by value on plan change
- [x] T3 Enforce tenant roles on venues, fields, client deletion and checkout
- [x] T4 Enforce plan permissions and the monthly booking limit in the API
- [x] T5 Limit bot bookings (duration, dates, upcoming bookings per phone); phone comes from WhatsApp, not the model
- [x] T6 Upgrade Next past every critical and high advisory; stop tracking qr.html
- [x] T7 Full verification: jest, typechecks, builds, HTTP checks

## Decisions
- Staff (`MEMBER`) can manage bookings and create or edit clients. Venues, fields, prices, client deletion and
  payments need `OWNER` or `ADMIN`.
- Remaining time converts with the ratio of monthly prices. Time left on a free plan is kept as is.
- Bot limits: 4 hours per booking, 60 days ahead, 3 upcoming bookings per phone.
- Monthly booking limit follows the UI defaults (BASIC 200, trial 50) unless the plan sets `limitBookings`.

## Pending for the user
- Rotate the Evolution API key and relink WhatsApp: the old values remain in the remote history.
- Re-import the n8n workflow.

## Evidence
- RED: 8 failing tests plus 3 suites without their module. GREEN: 21 suites, 114 tests. Both typechecks and builds pass.
- HTTP checks on throwaway Postgres 15 and Redis 7:
  - 30 rounds of simultaneous edits left 0 bookings with a wrong price (30 of 30 before).
  - 3 simultaneous monthly payments extend 3 months (1 before); 12 months of BASIC plus 1 of PRO give 5 of PRO (13 before).
  - MEMBER gets 403 on fields, venues and checkout, and can still book. BASIC gets 403 deleting a booking; PRO gets 200.
  - Bot: a year, the past, 5 hours and 61 days ahead return 400; 10 parallel slots for one phone create 3.
  - Monthly limit of 5 with 20 parallel requests on 2 fields creates 5. 100 requests for one slot still create 1.
- Next 16.5.3: 0 critical advisories, none left against `next` itself at high or above. Login, dashboard, bookings,
  fields, calendar (locked view) and billing load in the browser.
- Native review: unavailable (`gentle-ai` not on PATH).

## Found while verifying, not fixed
- `updateTenantSubscription` does not take the tenant lock, so a manual extension can still race with a payment.

## Follow-up: session redirect loop (fixed)
- On a rejected refresh the client asks the API to clear its cookies and opens `/login?session=expired`, which the proxy
  never redirects. Before: over 1,800 requests. After: 4 requests and the login page stays.
- A 429, 5xx or network error keeps the session and shows a retry screen instead of `/login`.
- No frontend test runner exists, so this was checked in the browser and with curl against the proxy.
