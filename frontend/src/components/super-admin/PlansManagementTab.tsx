"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Edit2, Plus } from "lucide-react";
import { PlanFormModal } from "./PlanFormModal";

interface PlansManagementTabProps {
    plans: any[];
    onPlanUpdate: () => void;
    loading: boolean;
}

export function PlansManagementTab({ plans, onPlanUpdate, loading }: PlansManagementTabProps) {
    const [editingPlan, setEditingPlan] = useState<any>(null);
    const [isCreating, setIsCreating] = useState(false);

    if (loading) {
        return <div className="text-center py-10 text-slate-400 dark:text-slate-500 dark:text-slate-400">Cargando planes...</div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center bg-slate-100/50 dark:bg-slate-900/50 p-6 rounded-3xl border border-slate-200 dark:border-white/5">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">Estrategia de Precios (B2B)</h2>
                    <p className="text-sm text-slate-400 dark:text-slate-500 dark:text-slate-400">Configura los límites y precios de los planes disponibles comercialmente.</p>
                </div>
                <button
                    onClick={() => setIsCreating(true)}
                    className="bg-accent hover:bg-accent/90 text-slate-950 font-bold rounded-xl py-2 px-4 focus:outline-none transition-colors flex items-center gap-2 h-[38px] shadow-[0_0_15px_rgba(56,189,248,0.2)]"
                >
                    <Plus className="w-4 h-4" />
                    Nuevo Plan
                </button>
            </div>

            {plans.length === 0 ? (
                <div className="text-center py-12 bg-slate-100/50 dark:bg-slate-900/50 rounded-3xl border border-slate-200 dark:border-white/5">
                    <AlertCircle className="w-12 h-12 text-slate-400 dark:text-slate-500 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">No hay planes configurados</h3>
                    <p className="text-slate-400 dark:text-slate-500 dark:text-slate-400 text-sm mb-4">Crea tu primer plan comercial para que los clientes puedan suscribirse.</p>
                    <button
                        onClick={() => setIsCreating(true)}
                        className="bg-accent text-slate-950 font-bold rounded-xl py-2 px-6 focus:outline-none transition-colors"
                    >
                        Crear Primer Plan
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
                    {plans.map((plan) => (
                        <div key={plan.id} className="glass border border-slate-200 dark:border-white/10 rounded-3xl p-6 relative flex flex-col transition-all hover:border-accent/50 group">
                            {!plan.isActive && (
                                <div className="absolute top-4 right-4 bg-red-500/20 text-red-400 text-[10px] font-bold px-2 py-0.5 rounded-full border border-red-500/20">
                                    Inactivo
                                </div>
                            )}
                            {plan.isPopular && (
                                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-accent to-sky-400 text-slate-950 text-[10px] font-bold px-3 py-1 rounded-full whitespace-nowrap shadow-[0_0_15px_rgba(56,189,248,0.3)]">
                                    MÁS POPULAR
                                </div>
                            )}
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">{plan.name}</h3>
                            <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mb-2 uppercase">Código: {plan.code}</p>
                            <p className="text-xs text-slate-400 dark:text-slate-500 dark:text-slate-400 mb-6 min-h-[32px]">{plan.description}</p>

                            <div className="mb-6 flex items-baseline gap-1">
                                <span className="text-slate-400 dark:text-slate-500 dark:text-slate-400 font-medium">S/</span>
                                <span className="text-4xl font-extrabold text-slate-900 dark:text-white">{plan.priceMensual}</span>
                                <span className="text-slate-400 dark:text-slate-500 text-sm">/mes</span>
                            </div>

                            <div className="space-y-3 flex-1 mb-6">
                                <div className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                                    <Check className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                                    <span>Hasta <strong>{plan.limitVenues}</strong> Complejos (Sedes)</span>
                                </div>
                                <div className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                                    <Check className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                                    <span>Hasta <strong>{plan.limitFields}</strong> Canchas Totales</span>
                                </div>
                            </div>

                            <button
                                onClick={() => setEditingPlan(plan)}
                                className="w-full py-2.5 rounded-xl border-2 border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-100 dark:bg-slate-800 hover:text-slate-900 dark:text-white transition-colors flex items-center justify-center gap-2 group-hover:border-accent/40 group-hover:bg-accent/10 group-hover:text-accent"
                            >
                                <Edit2 className="w-4 h-4" /> Editar Plan
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {(editingPlan || isCreating) && (
                <PlanFormModal
                    plan={editingPlan}
                    onClose={() => {
                        setEditingPlan(null);
                        setIsCreating(false);
                    }}
                    onUpdated={() => {
                        setEditingPlan(null);
                        setIsCreating(false);
                        onPlanUpdate();
                    }}
                />
            )}
        </div>
    );
}
