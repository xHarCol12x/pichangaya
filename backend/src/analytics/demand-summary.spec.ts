import { addDays } from '../common/lima-time.util';
import { DemandRow, summarizeDemand } from './demand-summary';

describe('summarizeDemand', () => {
    const today = '2026-06-22'; // Monday
    const row = (date: string, over: Partial<DemandRow> = {}): DemandRow => ({
        date, hour: 19, bookings: 1, cancelled: 0, revenue: 50, ...over,
    });

    it('returns zeros and no conclusions without bookings', () => {
        const result = summarizeDemand([], today, 7);
        expect(result.daily).toHaveLength(7);
        expect(result.totals).toEqual({ bookings: 0, revenue: 0, cancelled: 0 });
        expect(result.growthPct).toBeNull();
        expect(result.peak).toBeNull();
        expect(result.forecast).toBeNull();
    });

    it('counts finished days only and compares them with the period before', () => {
        const result = summarizeDemand([
            row(today, { bookings: 9 }),
            row(addDays(today, -1), { bookings: 3, cancelled: 1, revenue: 150 }),
            row(addDays(today, -7), { bookings: 3, revenue: 150 }),
            row(addDays(today, -8), { bookings: 4, revenue: 200 }),
        ], today, 7);
        expect(result.totals).toEqual({ bookings: 6, revenue: 300, cancelled: 1 });
        expect(result.growthPct).toBe(50);
        expect(result.daily[0].date).toBe(addDays(today, -7));
        expect(result.daily[6]).toEqual({ date: addDays(today, -1), bookings: 3, revenue: 150 });
    });

    it('finds the busiest weekday and hour', () => {
        const result = summarizeDemand([
            row('2026-06-18', { bookings: 5 }),
            row('2026-06-19', { hour: 20, bookings: 2 }),
        ], today, 7);
        expect(result.peak).toEqual({ weekday: 4, hour: 19, bookings: 5 });
        expect(result.hourly).toEqual([{ hour: 19, bookings: 5 }, { hour: 20, bookings: 2 }]);
    });

    it('expects the average of the same weekday, counting weeks without bookings', () => {
        const result = summarizeDemand([
            row(addDays(today, -28), { bookings: 8 }),
            row(addDays(today, -14), { bookings: 4 }),
            row(today, { bookings: 2 }),
        ], today, 7);
        expect(result.forecast).toHaveLength(7);
        expect(result.forecast![0]).toEqual({ date: today, expected: 3, booked: 2 });
        expect(result.forecast![1]).toEqual({ date: addDays(today, 1), expected: 0, booked: 0 });
    });

    it('gives no forecast with less than two weeks of history', () => {
        expect(summarizeDemand([row(addDays(today, -13))], today, 7).forecast).toBeNull();
    });
});
