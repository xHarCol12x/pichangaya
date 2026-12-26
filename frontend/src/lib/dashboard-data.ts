import type { Booking, DashboardStats, Field, LiveField } from "@/types";

export type DateRange = "TODAY" | "WEEK" | "MONTH" | "ALL";

const isToday = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    return (
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
    );
};

const isFuture = (iso: string) => new Date(iso) >= new Date();

/** Dates to ask the API for. Weeks start on Monday. */
export function bookingsWindow(
    range: DateRange,
    refDate: Date,
): { from: string; to: string; sortOrder?: "asc" | "desc" } {
    if (range === "TODAY") {
        const start = new Date(refDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(refDate);
        end.setHours(23, 59, 59, 999);
        return { from: start.toISOString(), to: end.toISOString() };
    }

    if (range === "WEEK") {
        const day = refDate.getDay() || 7;
        const start = new Date(refDate);
        start.setHours(0, 0, 0, 0);
        start.setDate(refDate.getDate() - day + 1);

        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        end.setHours(23, 59, 59, 999);
        return { from: start.toISOString(), to: end.toISOString() };
    }

    if (range === "MONTH") {
        const start = new Date(refDate.getFullYear(), refDate.getMonth(), 1, 0, 0, 0, 0);
        const end = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0, 23, 59, 59, 999);
        return { from: start.toISOString(), to: end.toISOString() };
    }

    const ninetyDaysAgo = new Date(refDate);
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
    ninetyDaysAgo.setHours(0, 0, 0, 0);
    const thirtyDaysAhead = new Date(refDate);
    thirtyDaysAhead.setDate(thirtyDaysAhead.getDate() + 30);
    thirtyDaysAhead.setHours(23, 59, 59, 999);
    // A bounded window comes back complete, so the revenue totals are not truncated
    return {
        from: ninetyDaysAgo.toISOString(),
        to: thirtyDaysAhead.toISOString(),
        sortOrder: "desc",
    };
}

export function filterByRange(allBookings: Booking[], range: DateRange, now: Date): Booking[] {
    if (range === "ALL") return allBookings;

    return allBookings.filter((b) => {
        if (!b.startTime) return false;
        if (range === "TODAY") return isToday(b.startTime);

        if (range === "WEEK") {
            const day = now.getDay() || 7;
            const startOfWeek = new Date(now);
            startOfWeek.setHours(0, 0, 0, 0);
            startOfWeek.setDate(now.getDate() - day + 1);

            const endOfWeek = new Date(startOfWeek);
            endOfWeek.setDate(startOfWeek.getDate() + 6);
            endOfWeek.setHours(23, 59, 59, 999);
            const bDate = new Date(b.startTime);
            return bDate >= startOfWeek && bDate <= endOfWeek;
        }
        if (range === "MONTH") {
            const bDate = new Date(b.startTime);
            return bDate.getMonth() === now.getMonth() && bDate.getFullYear() === now.getFullYear();
        }
        return true;
    });
}

export function summarize(dateFilteredBookings: Booking[], allFields: Field[]): DashboardStats {
    const fieldsArray = Array.isArray(allFields) ? allFields : [];
    const confirmed = dateFilteredBookings.filter((b) => b.status?.toUpperCase() === "CONFIRMED");
    const pending = dateFilteredBookings.filter((b) => b.status?.toUpperCase() === "PENDING");
    const confirmedToday = confirmed.filter((b) => isToday(b.startTime));
    const todayBookings = dateFilteredBookings.filter((b) => isToday(b.startTime));
    const getPrice = (b: Booking) => Number(b.totalPrice || 0);

    const revenue = confirmed.reduce((s, b) => s + getPrice(b), 0);
    const todayRevenue = confirmedToday.reduce((s, b) => s + getPrice(b), 0);

    const fieldIdsWithBookingToday = new Set(
        confirmedToday.map((b) => b.fieldId || b.field?.id),
    );
    const occupancy =
        fieldsArray.length > 0 ? Math.round((fieldIdsWithBookingToday.size / fieldsArray.length) * 100) : 0;

    return { confirmed, pending, todayBookings, revenue, todayRevenue, occupancy };
}

export function upcomingBookings(dateFilteredBookings: Booking[], allFields: Field[], bookingFilter: string): Booking[] {
    const fieldsArray = Array.isArray(allFields) ? allFields : [];
    let base = dateFilteredBookings
        .filter((b) => isFuture(b.startTime) && b.status?.toUpperCase() !== "CANCELLED")
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
        .map((b) => ({
            ...b,
            field: b.field || fieldsArray.find((f) => f.id === (b.fieldId || b.field?.id)) || ({ name: "Cancha" } as Field),
        }));

    if (bookingFilter !== "ALL") {
        base = base.filter((b) => b.status?.toUpperCase() === bookingFilter);
    }
    return base;
}

/** Confirmed revenue per hour, day or week, depending on the range. */
export function revenueSeries(dateFilteredBookings: Booking[], range: DateRange, now: Date) {
    const dataMap: Record<string, { name: string; revenue: number; reservas: number }> = {};
    if (range === "TODAY") {
        for (let i = 8; i <= 23; i++) dataMap[i] = { name: `${i}:00`, revenue: 0, reservas: 0 };
        dateFilteredBookings
            .filter((b) => b.status === "CONFIRMED")
            .forEach((b) => {
                const hour = new Date(b.startTime).getHours();
                if (dataMap[hour]) {
                    dataMap[hour].revenue += Number(b.totalPrice || 0);
                    dataMap[hour].reservas += 1;
                }
            });
    } else if (range === "MONTH") {
        [1, 2, 3, 4].forEach((w) => (dataMap[w] = { name: `Semana ${w}`, revenue: 0, reservas: 0 }));
        dateFilteredBookings
            .filter((b) => b.status === "CONFIRMED")
            .forEach((b) => {
                const day = new Date(b.startTime).getDate();
                const week = day <= 7 ? 1 : day <= 14 ? 2 : day <= 21 ? 3 : 4;
                dataMap[week].revenue += Number(b.totalPrice || 0);
                dataMap[week].reservas += 1;
            });
    } else {
        const labels = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
        const startD = new Date(now);
        if (range === "WEEK") {
            startD.setDate(now.getDate() - (now.getDay() || 7) + 1);
            for (let i = 0; i < 7; i++) {
                const d = new Date(startD);
                d.setDate(startD.getDate() + i);
                dataMap[d.toDateString()] = { name: labels[d.getDay()], revenue: 0, reservas: 0 };
            }
        } else {
            for (let i = 6; i >= 0; i--) {
                const d = new Date(now);
                d.setDate(d.getDate() - i);
                dataMap[d.toDateString()] = { name: labels[d.getDay()], revenue: 0, reservas: 0 };
            }
        }
        dateFilteredBookings
            .filter((b) => b.status === "CONFIRMED")
            .forEach((b) => {
                const key = new Date(b.startTime).toDateString();
                if (dataMap[key]) {
                    dataMap[key].revenue += Number(b.totalPrice || 0);
                    dataMap[key].reservas += 1;
                }
            });
    }
    return Object.values(dataMap);
}

/** Each field with the booking being played right now, if any. */
export function fieldsNow(allFields: Field[], allBookings: Booking[], now: Date): LiveField[] {
    const fieldsArray = Array.isArray(allFields) ? allFields : [];
    return fieldsArray.map((field) => {
        const activeBooking = allBookings.find((b) => {
            if (b.status?.toUpperCase() === "CANCELLED") return false;
            const matchesField = b.fieldId === field.id || b.field?.id === field.id;
            if (!matchesField) return false;
            const start = new Date(b.startTime).getTime();
            const end = b.endTime ? new Date(b.endTime).getTime() : start + 60 * 60000;
            return now.getTime() >= start && now.getTime() < end;
        });
        if (activeBooking) {
            const start = new Date(activeBooking.startTime).getTime();
            const end = activeBooking.endTime ? new Date(activeBooking.endTime).getTime() : start + 60 * 60000;
            const progress = Math.min(100, Math.max(0, ((now.getTime() - start) / (end - start)) * 100));
            return {
                ...field,
                isOccupied: true,
                booking: activeBooking,
                progress,
                remainingMins: Math.max(0, Math.round((end - now.getTime()) / 60000)),
            };
        }
        return { ...field, isOccupied: false, booking: null, progress: 0, remainingMins: 0 };
    });
}
