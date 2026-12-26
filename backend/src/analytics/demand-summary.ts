import { addDays } from '../common/lima-time.util';

/** Bookings of one Lima day and start hour. */
export interface DemandRow {
    date: string;
    hour: number;
    /** Not cancelled. */
    bookings: number;
    cancelled: number;
    /** Confirmed bookings only. */
    revenue: number;
}

export interface DemandSummary {
    days: number;
    daily: Array<{ date: string; bookings: number; revenue: number }>;
    hourly: Array<{ hour: number; bookings: number }>;
    /** `weekday` goes from 0 (Sunday) to 6. */
    peak: { weekday: number; hour: number; bookings: number } | null;
    totals: { bookings: number; revenue: number; cancelled: number };
    /** Bookings against the previous period of the same length; null when that one had none. */
    growthPct: number | null;
    /** Null until there is enough history to compare weekdays. */
    forecast: Array<{ date: string; expected: number; booked: number }> | null;
}

export const FORECAST_DAYS = 7;
export const FORECAST_WEEKS = 8;
const MIN_HISTORY_WEEKS = 2;

const weekdayOf = (date: string) => new Date(`${date}T00:00:00.000Z`).getUTCDay();
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

function groupSum<K>(rows: DemandRow[], key: (row: DemandRow) => K): Map<K, number> {
    const sums = new Map<K, number>();
    for (const row of rows) sums.set(key(row), (sums.get(key(row)) ?? 0) + row.bookings);
    return sums;
}

function findPeak(rows: DemandRow[]): DemandSummary['peak'] {
    const slots = groupSum(rows, (row) => weekdayOf(row.date) * 24 + row.hour);
    let peak: DemandSummary['peak'] = null;
    for (const [slot, bookings] of slots) {
        if (bookings > (peak?.bookings ?? 0)) {
            peak = { weekday: Math.floor(slot / 24), hour: slot % 24, bookings };
        }
    }
    return peak;
}

function forecastDemand(rows: DemandRow[], today: string): DemandSummary['forecast'] {
    const perDay = groupSum(rows, (row) => row.date);
    const firstDay = [...perDay.keys()].sort()[0];
    // A new business is averaged over the weeks it has been open, not over empty ones
    const weeks = firstDay ? Math.min(FORECAST_WEEKS, Math.floor(daysBetween(firstDay, today) / 7)) : 0;
    if (weeks < MIN_HISTORY_WEEKS) return null;

    return Array.from({ length: FORECAST_DAYS }, (_, offset) => {
        const date = addDays(today, offset);
        let total = 0;
        for (let week = 1; week <= weeks; week++) total += perDay.get(addDays(date, -7 * week)) ?? 0;
        return {
            date,
            expected: Math.round((total / weeks) * 10) / 10,
            booked: perDay.get(date) ?? 0,
        };
    });
}

/** Today is left out of totals and comparisons because it is not over. */
export function summarizeDemand(rows: DemandRow[], today: string, days: number): DemandSummary {
    const start = addDays(today, -days);
    const previousStart = addDays(today, -2 * days);
    const current = rows.filter((row) => row.date >= start && row.date < today);
    const previous = rows.filter((row) => row.date >= previousStart && row.date < start);

    const sum = (list: DemandRow[], field: 'bookings' | 'cancelled' | 'revenue') =>
        list.reduce((total, row) => total + row[field], 0);
    const totals = {
        bookings: sum(current, 'bookings'),
        revenue: Number(sum(current, 'revenue').toFixed(2)),
        cancelled: sum(current, 'cancelled'),
    };
    const previousBookings = sum(previous, 'bookings');

    return {
        days,
        daily: Array.from({ length: days }, (_, i) => {
            const date = addDays(start, i);
            const ofDay = current.filter((row) => row.date === date);
            return {
                date,
                bookings: sum(ofDay, 'bookings'),
                revenue: Number(sum(ofDay, 'revenue').toFixed(2)),
            };
        }),
        hourly: [...groupSum(current, (row) => row.hour)]
            .map(([hour, bookings]) => ({ hour, bookings }))
            .sort((a, b) => a.hour - b.hour),
        peak: findPeak(current),
        totals,
        growthPct: previousBookings > 0
            ? Math.round(((totals.bookings - previousBookings) / previousBookings) * 1000) / 10
            : null,
        forecast: forecastDemand(rows, today),
    };
}
