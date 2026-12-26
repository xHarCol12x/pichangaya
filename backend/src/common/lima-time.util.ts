/**
 * Peru has a single time zone (UTC-5) and no daylight saving time, so the business
 * day can be derived with a fixed offset.
 */
const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface InstantRange {
  /** Inclusive. */
  start: Date;
  /** Exclusive. */
  end: Date;
}

/** UTC instants covering a Lima calendar day given as YYYY-MM-DD. */
export function limaDayRange(date: string): InstantRange {
  const midnightUtc = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00.000Z`)
    : new Date(NaN);
  if (Number.isNaN(midnightUtc.getTime()) || midnightUtc.toISOString().slice(0, 10) !== date) {
    throw new RangeError(`Invalid calendar date: ${date}`);
  }
  const startMs = midnightUtc.getTime() + LIMA_OFFSET_MS;
  return { start: new Date(startMs), end: new Date(startMs + DAY_MS) };
}

/** UTC instants covering the Lima calendar month that contains `now`. */
export function limaMonthRange(now: Date = new Date()): InstantRange {
  const local = new Date(now.getTime() - LIMA_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  return {
    start: new Date(Date.UTC(year, month, 1) + LIMA_OFFSET_MS),
    end: new Date(Date.UTC(year, month + 1, 1) + LIMA_OFFSET_MS),
  };
}

/** ISO 8601 string in Lima local time, e.g. 2026-07-01T20:00:00-05:00. */
export function toLimaIso(instant: Date): string {
  return `${new Date(instant.getTime() - LIMA_OFFSET_MS).toISOString().slice(0, 19)}-05:00`;
}

/** Lima calendar day of an instant, as YYYY-MM-DD. */
export function limaDate(instant: Date = new Date()): string {
  return toLimaIso(instant).slice(0, 10);
}

/** Moves a YYYY-MM-DD day by whole days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
