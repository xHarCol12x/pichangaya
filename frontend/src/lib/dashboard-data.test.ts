import assert from "node:assert/strict";
import { test } from "node:test";
import type { Booking } from "@/types";
import { bookingsWindow, fieldsNow, filterByRange, revenueSeries, summarize } from "./dashboard-data.ts";

const booking = (start: Date, extra: Partial<Booking> = {}) =>
    ({
        id: start.toISOString(),
        fieldId: "f1",
        status: "CONFIRMED",
        totalPrice: 90,
        startTime: start.toISOString(),
        endTime: new Date(start.getTime() + 3_600_000).toISOString(),
        ...extra,
    }) as Booking;
const field = { id: "f1", name: "F1" } as Parameters<typeof fieldsNow>[0][number];

test("a Sunday belongs to the week that started on Monday", () => {
    const sunday = new Date(2026, 2, 15, 10);
    const { from, to } = bookingsWindow("WEEK", sunday);
    assert.equal(new Date(from).getTime(), new Date(2026, 2, 9).getTime());
    assert.equal(new Date(to).getTime(), new Date(2026, 2, 15, 23, 59, 59, 999).getTime());
    const list = [booking(new Date(2026, 2, 8, 20)), booking(new Date(2026, 2, 9, 8)), booking(new Date(2026, 2, 15, 22))];
    assert.equal(filterByRange(list, "WEEK", sunday).length, 2);
});

test("the month window covers its last day", () => {
    const { from, to } = bookingsWindow("MONTH", new Date(2028, 1, 10));
    assert.equal(new Date(from).getDate(), 1);
    assert.equal(new Date(to).getDate(), 29);
});

test("only confirmed bookings count as revenue", () => {
    const now = new Date(2026, 2, 11, 12);
    const list = [booking(now), booking(now, { status: "PENDING" }), booking(now, { status: "CANCELLED" })];
    assert.equal(summarize(list, [field]).revenue, 90);
    assert.equal(revenueSeries(list, "WEEK", now).reduce((sum, day) => sum + day.revenue, 0), 90);
    assert.deepEqual(revenueSeries(list, "WEEK", now).map((day) => day.name)[0], "Lun");
});

test("a field is busy until the minute its booking ends", () => {
    const start = new Date(2026, 2, 11, 18);
    const at = (minutes: number) => fieldsNow([field], [booking(start)], new Date(start.getTime() + minutes * 60_000))[0];
    assert.deepEqual([at(-1).isOccupied, at(0).isOccupied, at(59).isOccupied, at(60).isOccupied], [false, true, true, false]);
    assert.equal(at(30).remainingMins, 30);
});
