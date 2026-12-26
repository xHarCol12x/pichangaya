"use client";

import React, { useState } from "react";
import { AlertCircle, CalendarClock, Clock, Loader2, Lock, TrendingUp, Wallet, XCircle } from "lucide-react";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import NoVenuePlaceholder from "@/components/dashboard/NoVenuePlaceholder";
import { useVenue } from "@/context/VenueContext";
import { useAnalyticsSummary } from "@/hooks/useAnalyticsSummary";
import { useCurrentUser } from "@/hooks/useQueries";
import { formatDay, formatGrowth, formatHour, formatPeak } from "@/lib/analytics-format";
import type { AnalyticsDays } from "@/lib/api";

// Checked for color blindness against the light and dark surfaces
const EXPECTED_COLOR = "#6366f1";
const BOOKED_COLOR = "#65a30d";
const PERIODS: AnalyticsDays[] = [7, 30];

const axisProps = { stroke: "#64748b", fontSize: 11, axisLine: false, tickLine: false } as const;
const tooltipProps = {
    cursor: { fill: "#94a3b81a" },
    contentStyle: { backgroundColor: "#0f172a", border: "1px solid #334155", borderRadius: 12 },
    labelStyle: { color: "#f8fafc" },
    itemStyle: { color: "#e2e8f0" },
} as const;

function Card({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
    return (
        <section className="glass rounded-[2rem] border border-border bg-foreground/[0.02] p-6 sm:p-8">
            <h2 className="text-lg font-bold tracking-tight text-foreground">{title}</h2>
            <p className="mb-6 text-xs text-foreground/60">{hint}</p>
            {children}
        </section>
    );
}

function StatTile({ icon: Icon, label, value, hint }: {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    value: string;
    hint: string;
}) {
    return (
        <div className="glass rounded-3xl border border-border bg-foreground/[0.02] p-5">
            <Icon className="mb-3 h-5 w-5 text-accent" />
            <p className="text-xs font-semibold text-foreground/60">{label}</p>
            <p className="mt-1 text-2xl font-black text-foreground first-letter:uppercase">{value}</p>
            <p className="mt-1 text-xs text-foreground/60">{hint}</p>
        </div>
    );
}

function EmptyChart({ children }: { children: React.ReactNode }) {
    return (
        <p className="flex h-[240px] items-center justify-center px-6 text-center text-sm text-foreground/60">
            {children}
        </p>
    );
}

export default function AnalyticsPage() {
    const [days, setDays] = useState<AnalyticsDays>(30);
    const { venues, selectedVenueId, isLoadingVenues } = useVenue();
    const { data: user, isLoading: isLoadingUser } = useCurrentUser();

    const plan = String(user?.plan ?? "").toUpperCase();
    const overrides = typeof user?.featureOverrides === "object" ? user.featureOverrides : undefined;
    const hasAccess =
        plan === "PRO" ||
        plan === "ENTERPRISE" ||
        Boolean(overrides?.canUsePredictiveAI) ||
        Boolean(user?.planPermissions?.canUsePredictiveAI);
    const { data, isError, refetch } = useAnalyticsSummary(days, selectedVenueId, hasAccess);

    if (isLoadingUser || isLoadingVenues) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-accent" />
            </div>
        );
    }

    if (venues.length === 0) {
        return <NoVenuePlaceholder message="Para analizar tus reservas, primero registra tu sede y tus canchas." />;
    }

    if (!hasAccess) {
        return (
            <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center space-y-4 text-center">
                <Lock className="h-10 w-10 text-accent" />
                <h1 className="text-3xl font-black tracking-tight text-foreground">Análisis de demanda</h1>
                <p className="text-foreground/60">
                    Conoce tus horas pico, tu crecimiento y las reservas que puedes esperar la próxima semana. Disponible
                    desde el plan PRO.
                </p>
                <a href="/dashboard/billing?apply_plan=PRO" className="rounded-xl bg-accent px-5 py-3 text-sm font-bold text-slate-950">
                    Ver planes
                </a>
            </div>
        );
    }

    return (
        <div className="w-full space-y-6">
            <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">Análisis de demanda</h1>
                    <p className="mt-1 text-sm text-foreground/60">Calculado con las reservas de la sede seleccionada.</p>
                </div>
                <div className="flex rounded-xl border border-border bg-foreground/5 p-1" role="group" aria-label="Periodo">
                    {PERIODS.map((period) => (
                        <button
                            key={period}
                            type="button"
                            aria-pressed={days === period}
                            onClick={() => setDays(period)}
                            className={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                                days === period
                                    ? "bg-foreground/10 text-foreground"
                                    : "text-foreground/60 hover:text-foreground"
                            }`}
                        >
                            {period} días
                        </button>
                    ))}
                </div>
            </header>

            {isError ? (
                <div role="alert" className="flex flex-col items-center gap-4 rounded-3xl border border-border p-10 text-center">
                    <AlertCircle className="h-8 w-8 text-red-500" />
                    <p className="text-sm text-foreground/60">No pudimos cargar el análisis.</p>
                    <button type="button" onClick={() => refetch()} className="rounded-xl bg-accent px-4 py-2 text-sm font-bold text-slate-950">
                        Reintentar
                    </button>
                </div>
            ) : !data ? (
                <div className="flex h-[40vh] items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-accent" />
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <StatTile
                            icon={TrendingUp}
                            label="Crecimiento de reservas"
                            value={formatGrowth(data.growthPct)}
                            hint={
                                data.growthPct === null
                                    ? "No hay reservas en el periodo anterior para comparar"
                                    : `Frente a los ${data.days} días anteriores`
                            }
                        />
                        <StatTile
                            icon={Wallet}
                            label="Ingresos confirmados"
                            value={`S/ ${data.totals.revenue.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`}
                            hint={`${data.totals.bookings} reservas en los últimos ${data.days} días`}
                        />
                        <StatTile
                            icon={Clock}
                            label="Horario más pedido"
                            value={formatPeak(data.peak) ?? "—"}
                            hint={data.peak ? `${data.peak.bookings} reservas en el periodo` : "Aún no hay reservas"}
                        />
                        <StatTile
                            icon={XCircle}
                            label="Reservas canceladas"
                            value={String(data.totals.cancelled)}
                            hint={`En los últimos ${data.days} días`}
                        />
                    </div>

                    <Card
                        title="Próximos 7 días"
                        hint="Reservas esperadas según el promedio de cada día de la semana (hasta 8 semanas), y las que ya tienes."
                    >
                        {data.forecast ? (
                            <ResponsiveContainer width="100%" height={280}>
                                <BarChart data={data.forecast} barGap={2}>
                                    <CartesianGrid stroke="#94a3b81f" vertical={false} />
                                    <XAxis
                                        dataKey="date"
                                        tickFormatter={(date) => formatDay(date, { weekday: "short", day: "numeric" })}
                                        {...axisProps}
                                    />
                                    <YAxis width={32} {...axisProps} />
                                    <Tooltip
                                        labelFormatter={(date) => formatDay(String(date), { weekday: "long", day: "numeric", month: "long" })}
                                        {...tooltipProps}
                                    />
                                    <Legend formatter={(name) => <span className="text-xs text-foreground/70">{name}</span>} />
                                    <Bar dataKey="expected" name="Esperadas" fill={EXPECTED_COLOR} radius={[4, 4, 0, 0]} maxBarSize={24} />
                                    <Bar dataKey="booked" name="Ya reservadas" fill={BOOKED_COLOR} radius={[4, 4, 0, 0]} maxBarSize={24} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <EmptyChart>
                                <span>
                                    <CalendarClock className="mx-auto mb-3 h-6 w-6" />
                                    Necesitamos al menos dos semanas de reservas para estimar tu demanda.
                                </span>
                            </EmptyChart>
                        )}
                    </Card>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <Card title="Reservas por día" hint={`Últimos ${data.days} días, sin contar hoy.`}>
                            <ResponsiveContainer width="100%" height={240}>
                                <BarChart data={data.daily}>
                                    <CartesianGrid stroke="#94a3b81f" vertical={false} />
                                    <XAxis
                                        dataKey="date"
                                        minTickGap={16}
                                        tickFormatter={(date) => formatDay(date, { day: "numeric", month: "short" })}
                                        {...axisProps}
                                    />
                                    <YAxis width={32} allowDecimals={false} {...axisProps} />
                                    <Tooltip
                                        labelFormatter={(date) => formatDay(String(date), { weekday: "long", day: "numeric", month: "long" })}
                                        {...tooltipProps}
                                    />
                                    <Bar dataKey="bookings" name="Reservas" fill={EXPECTED_COLOR} radius={[4, 4, 0, 0]} maxBarSize={24} />
                                </BarChart>
                            </ResponsiveContainer>
                        </Card>

                        <Card title="Reservas por hora de inicio" hint="Te muestra dónde ajustar precios o promociones.">
                            {data.hourly.length > 0 ? (
                                <ResponsiveContainer width="100%" height={240}>
                                    <BarChart data={data.hourly}>
                                        <CartesianGrid stroke="#94a3b81f" vertical={false} />
                                        <XAxis dataKey="hour" tickFormatter={formatHour} {...axisProps} />
                                        <YAxis width={32} allowDecimals={false} {...axisProps} />
                                        <Tooltip labelFormatter={(hour) => formatHour(Number(hour))} {...tooltipProps} />
                                        <Bar dataKey="bookings" name="Reservas" fill={EXPECTED_COLOR} radius={[4, 4, 0, 0]} maxBarSize={24} />
                                    </BarChart>
                                </ResponsiveContainer>
                            ) : (
                                <EmptyChart>Aún no hay reservas en este periodo.</EmptyChart>
                            )}
                        </Card>
                    </div>
                </>
            )}
        </div>
    );
}
