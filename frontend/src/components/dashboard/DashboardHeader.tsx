"use client";

import { Check, X, Plus, Edit2 } from "lucide-react";
import type { DateRange } from "@/lib/dashboard-data";
import type { PlanType } from "@/types";

const RANGES: Array<{ id: DateRange; label: string }> = [
    { id: "TODAY", label: "Hoy" },
    { id: "WEEK", label: "Sem." },
    { id: "MONTH", label: "Mes" },
    { id: "ALL", label: "90 días" },
];

interface DashboardHeaderProps {
    userName: string;
    plan: PlanType;
    venueName: string | undefined;
    dateRange: DateRange;
    setDateRange: (range: DateRange) => void;
    onQuickBooking: () => void;
    isEditMode: boolean;
    onSaveLayout: () => void;
    onCancelLayout: () => void;
    onEditLayout: () => void;
}

export function DashboardHeader({
    userName,
    plan,
    venueName,
    dateRange,
    setDateRange,
    onQuickBooking,
    isEditMode,
    onSaveLayout,
    onCancelLayout,
    onEditLayout,
}: DashboardHeaderProps) {
    return (
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-2 border-b border-white/5 md:border-none">
            <div className="space-y-1">
                <div className="flex items-center gap-3">
                    <h1 className="text-3xl sm:text-5xl font-black text-white font-space-grotesk tracking-tighter uppercase truncate max-w-[260px] xs:max-w-none">
                        HOLA, {userName}
                    </h1>
                    <div className="px-2 py-0.5 rounded-md bg-[#cafd00]/10 border border-[#cafd00]/30 text-[#cafd00] text-[10px] font-black uppercase tracking-widest animate-pulse hidden xs:block">
                        {plan}
                    </div>
                </div>
                <p className="text-foreground/40 flex items-center gap-2 text-xs sm:text-sm font-space-grotesk uppercase tracking-widest overflow-hidden">
                    <span className="w-2 h-2 bg-[#cafd00] rounded-full animate-pulse shadow-[0_0_10px_#cafd00] flex-shrink-0" />
                    <span className="truncate">
                        Centro de Comando // {venueName || "ACTIVO"}
                    </span>
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between sm:justify-start">
                <div className="flex items-center gap-1 bg-foreground/5 p-1 rounded-xl border border-border overflow-x-auto no-scrollbar max-w-[220px] xs:max-w-none">
                    {RANGES.map((r) => (
                        <button
                            key={r.id}
                            onClick={() => setDateRange(r.id)}
                            className={`px-3 sm:px-4 py-1.5 rounded-lg text-[10px] sm:text-xs font-bold transition-all whitespace-nowrap ${
                                dateRange === r.id
                                    ? "bg-accent text-accent-foreground shadow-md"
                                    : "text-foreground/50 hover:text-foreground hover:bg-foreground/5"
                            }`}
                        >
                            {r.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={onQuickBooking}
                        className="bg-foreground text-background px-3 sm:px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 hover:scale-105 transition-transform text-xs sm:text-sm"
                    >
                        <Plus className="w-4 h-4" /> <span className="hidden xs:inline">Reserva</span> Rápida
                    </button>
                    {isEditMode ? (
                        <div className="flex items-center gap-2 animate-in fade-in zoom-in duration-300">
                            <button onClick={onSaveLayout} className="bg-emerald-500 hover:bg-emerald-600 text-white p-2.5 rounded-xl shadow-lg shadow-emerald-500/20 transition-all active:scale-95">
                                <Check className="w-5 h-5" />
                            </button>
                            <button onClick={onCancelLayout} className="bg-red-500 hover:bg-red-600 text-white p-2.5 rounded-xl shadow-lg shadow-red-500/20 transition-all active:scale-95">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    ) : (
                        <button
                            onClick={onEditLayout}
                            className={`p-2.5 rounded-xl border border-border bg-foreground/5 text-foreground/40 hover:text-foreground hover:bg-foreground/10 transition-all ${
                                (plan as string) !== "pro" &&
                                (plan as string) !== "enterprise" &&
                                (plan as string) !== "super_admin" &&
                                (plan as string) !== "admin"
                                    ? "opacity-50 grayscale cursor-not-allowed"
                                    : ""
                            }`}
                            title="Personalizar Tablero"
                        >
                            <Edit2 className="w-5 h-5" />
                        </button>
                    )}
                </div>
            </div>
        </header>
    );
}
