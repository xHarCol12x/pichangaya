"use client";

import React from "react";
import { BrainCircuit, ChevronRight, Zap } from "lucide-react";
import Link from "next/link";
import { useAnalyticsSummary } from "@/hooks/useAnalyticsSummary";
import { formatGrowth, formatPeak } from "@/lib/analytics-format";
import { PlanType } from "@/types";

export function AiInsightWidget({ plan, venueId }: { plan: PlanType; venueId: string | null }) {
    const isPro = plan?.toLowerCase() === "pro" || plan?.toLowerCase() === "enterprise" || plan?.toLowerCase() === "super_admin";
    const { data } = useAnalyticsSummary(7, venueId, isPro);
    if (isPro) {
        return (
            <div className="bg-gradient-to-br from-indigo-600 to-violet-700 p-6 lg:p-8 rounded-[2.5rem] relative overflow-hidden flex flex-col justify-between group h-full">
                <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
                    <BrainCircuit className="w-32 h-32" />
                </div>
                <div className="relative z-10 space-y-4">
                    <div className="w-10 h-10 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-md">
                        <BrainCircuit className="text-white w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-lg font-black text-white mb-0.5 leading-tight">Demanda de la semana</h2>
                        <p className="text-indigo-200/60 text-[10px] sm:text-xs leading-relaxed">Últimos 7 días de esta sede.</p>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md border border-white/10 p-3 rounded-2xl space-y-1">
                        <p className="text-[10px] font-black text-indigo-200 leading-none">Crecimiento de reservas</p>
                        <span className="block text-3xl font-black text-white leading-none">{formatGrowth(data?.growthPct ?? null)}</span>
                        <p className="text-indigo-100/80 text-[10px] leading-tight">
                            {data && data.growthPct === null ? "Sin reservas la semana anterior para comparar" : "Frente a la semana anterior"}
                        </p>
                    </div>
                    <div className="bg-white/10 backdrop-blur-md border border-white/10 p-2.5 rounded-xl flex items-center justify-between gap-2">
                        <span className="text-indigo-200/80 text-[10px]">Más pedido</span>
                        <span className="text-white font-black text-xs text-right">{formatPeak(data?.peak ?? null) ?? "—"}</span>
                    </div>
                </div>
                <Link href="/dashboard/analytics" className="relative z-10 w-full bg-white text-indigo-600 py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 hover:bg-indigo-50 transition-colors mt-4 shadow-xl shrink-0">
                    Ver análisis <ChevronRight className="w-3.5 h-3.5" />
                </Link>
            </div>
        );
    }

    return (
        <div className="glass bg-foreground/[0.02] p-6 rounded-[2.5rem] relative overflow-hidden flex flex-col justify-center items-center group border border-border text-center h-full">
            <div className="absolute inset-0 backdrop-blur-[2px] z-0" />
            <div className="relative z-10 flex flex-col items-center">
                <div className="w-12 h-12 bg-accent/10 rounded-2xl flex items-center justify-center mb-3">
                    <BrainCircuit className="text-accent w-6 h-6 opacity-50" />
                </div>
                <h2 className="text-base font-black text-foreground mb-1 leading-tight">Análisis de demanda</h2>
                <p className="text-foreground/40 text-[10px] sm:text-xs max-w-[180px] mb-4 leading-tight">
                    Actualiza a Pro o Enterprise para ver tus horas pico y tu demanda esperada.
                </p>
                <a href="/dashboard/billing?apply_plan=PRO" className="bg-foreground text-background px-4 py-2 rounded-xl font-bold flex items-center gap-1.5 text-xs hover:scale-105 transition-transform shrink-0">
                    <Zap className="w-3.5 h-3.5" />
                    Mejorar Plan
                </a>
            </div>
        </div>
    );
}
