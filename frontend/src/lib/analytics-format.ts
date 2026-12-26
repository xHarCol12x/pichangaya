import type { AnalyticsSummary } from "@/lib/api";

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** The API sends Lima calendar days: read as UTC so the browser's time zone does not shift them. */
export function formatDay(date: string, options: Intl.DateTimeFormatOptions): string {
    return new Date(`${date}T00:00:00Z`).toLocaleDateString("es-PE", { ...options, timeZone: "UTC" });
}

export function formatHour(hour: number): string {
    return `${String(hour).padStart(2, "0")}:00`;
}

export function formatPeak(peak: AnalyticsSummary["peak"]): string | null {
    return peak ? `${WEEKDAYS[peak.weekday]} a las ${formatHour(peak.hour)}` : null;
}

export function formatGrowth(growthPct: number | null): string {
    if (growthPct === null) return "—";
    return `${growthPct > 0 ? "+" : ""}${growthPct.toLocaleString("es-PE")}%`;
}
