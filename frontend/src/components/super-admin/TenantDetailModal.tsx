"use client";

import React, { useEffect, useState } from "react";
import { Calendar, Edit2, Loader2, X, MapPin, BrainCircuit } from "lucide-react";
import api from "@/lib/api";
import { PLAN_LABELS, type Tenant, type TenantStats } from "./types";

interface TenantDetailModalProps {
    tenant: Tenant;
    onClose: () => void;
    onEdit: () => void;
}

export function TenantDetailModal({ tenant, onClose, onEdit }: TenantDetailModalProps) {
    const [stats, setStats] = useState<TenantStats | null>(null);
    const [details, setDetails] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<"OVERVIEW" | "VENUES" | "ACTIVITY">("OVERVIEW");

    useEffect(() => {
        Promise.all([
            api.get(`/users/tenants/${tenant.id}/stats`),
            api.get(`/users/tenants/${tenant.id}`),
        ])
            .then(([resStats, resDetails]) => {
                setStats(resStats.data);
                setDetails(resDetails.data);
            })
            .catch((err) => console.error("Error fetching stats/details", err))
            .finally(() => setLoading(false));
    }, [tenant.id]);

    const overrides = details?.featureOverrides || {};

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl w-full max-w-3xl relative z-10 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                {/* HEADER */}
                <div className="p-6 border-b border-slate-200 dark:border-white/10 flex justify-between items-start bg-slate-100 dark:bg-white/5 shrink-0">
                    <div className="flex gap-4 items-center">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xl font-black shadow-lg">
                            {tenant.name ? tenant.name.substring(0, 2).toUpperCase() : "US"}
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">{tenant.name || "Sin nombre"}</h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">{tenant.email}</p>
                            {details?.createdAt && (
                                <p className="text-[10px] uppercase tracking-wider text-slate-400 mt-1 font-bold">
                                    Miembro desde: {new Date(details.createdAt).toLocaleDateString("es-PE", { month: "long", year: "numeric" })}
                                </p>
                            )}
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-200/50 dark:bg-slate-800 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* TABS */}
                <div className="flex border-b border-slate-200 dark:border-white/10 px-6 shrink-0 bg-slate-50 dark:bg-slate-950">
                    {[
                        { id: "OVERVIEW" as const, label: "Resumen" },
                        { id: "VENUES" as const, label: "Sedes Comerciales" },
                        { id: "ACTIVITY" as const, label: "Actividad Reciente" },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`px-5 py-3.5 text-sm font-bold border-b-2 transition-colors ${
                                activeTab === tab.id
                                    ? "border-accent text-accent"
                                    : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* CONTENT AREA */}
                <div className="p-6 overflow-y-auto bg-white dark:bg-slate-900 flex-1">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                            <Loader2 className="w-8 h-8 animate-spin mb-3 text-accent" />
                            <span className="text-sm font-medium">Cargando radiografía del cliente...</span>
                        </div>
                    ) : activeTab === "OVERVIEW" ? (
                        <div className="space-y-6 animate-in fade-in duration-300">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-slate-50 dark:bg-slate-950 rounded-2xl p-5 border border-slate-200 dark:border-white/5">
                                    <p className="text-[10px] uppercase tracking-widest text-slate-500 font-black mb-2">Plan Suscrito</p>
                                    <span className="px-3 py-1.5 rounded-lg text-xs uppercase font-black tracking-widest bg-accent text-slate-950 shadow-[0_0_15px_rgba(56,189,248,0.3)]">
                                        {PLAN_LABELS[tenant.plan] ?? tenant.plan}
                                    </span>
                                    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/5">
                                        <p className="text-[10px] uppercase tracking-widest text-slate-500 font-black mb-1">Vencimiento</p>
                                        <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                            <Calendar className="w-4 h-4 text-slate-400" />
                                            {tenant.subscriptionEndsAt
                                                ? new Date(tenant.subscriptionEndsAt).toLocaleDateString("es-PE", { year: "numeric", month: "long", day: "numeric" })
                                                : "Ilimitado (Lifetime)"}
                                        </p>
                                    </div>
                                </div>

                                <div className="bg-slate-50 dark:bg-slate-950 rounded-2xl p-5 border border-slate-200 dark:border-white/5">
                                    <p className="text-[10px] uppercase tracking-widest text-slate-500 font-black mb-2">Estado Activo</p>
                                    {(() => {
                                        const isExpired = tenant.subscriptionEndsAt && new Date(tenant.subscriptionEndsAt) <= new Date();
                                        let statusText = "Operativo";
                                        let bg = "bg-emerald-500/10 text-emerald-500";
                                        let dot = "bg-emerald-500";

                                        if (!tenant.isActive) {
                                            statusText = "Suspendido Manual";
                                            bg = "bg-red-500/10 text-red-500";
                                            dot = "bg-red-500";
                                        } else if (isExpired) {
                                            statusText = "Pago Vencido (Corte)";
                                            bg = "bg-orange-500/10 text-orange-500";
                                            dot = "bg-orange-500";
                                        }

                                        return (
                                            <div className={`w-fit px-3 py-1.5 rounded-lg text-sm font-black flex items-center gap-2 ${bg}`}>
                                                <span className={`w-2 h-2 rounded-full animate-pulse ${dot}`} />
                                                {statusText}
                                            </div>
                                        );
                                    })()}

                                    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/5">
                                        <p className="text-[10px] uppercase tracking-widest text-slate-500 font-black mb-1">Última Actualización</p>
                                        <p className="text-xs font-medium text-slate-500">
                                            {details?.updatedAt ? new Date(details.updatedAt).toLocaleString("es-PE") : "-"}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {stats && (
                                <div className="grid grid-cols-4 gap-3">
                                    {[
                                        { label: "Sedes", val: stats.venues },
                                        { label: "Canchas", val: stats.fields },
                                        { label: "Reservas", val: stats.bookings },
                                        { label: "Clientes", val: stats.clients },
                                    ].map((m) => (
                                        <div key={m.label} className="bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/5 rounded-xl p-3 text-center">
                                            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-black">{m.label}</p>
                                            <p className="text-xl font-black text-slate-900 dark:text-white mt-1">{m.val}</p>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-2xl p-5">
                                <p className="text-xs uppercase tracking-widest text-indigo-500 dark:text-indigo-400 font-black mb-3 flex items-center gap-2">
                                    <BrainCircuit className="w-4 h-4" /> Beneficios Excepcionales Activos (Overrides)
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {Object.keys(overrides).length > 0 && Object.values(overrides).some((v) => v === true) ? (
                                        Object.entries(overrides).map(([key, value]) => {
                                            if (!value) return null;
                                            return (
                                                <span
                                                    key={key}
                                                    className="px-2.5 py-1 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-md text-[10px] font-black uppercase tracking-wider border border-indigo-500/20 shadow-sm"
                                                >
                                                    {key.replace("can", "")}
                                                </span>
                                            );
                                        })
                                    ) : (
                                        <p className="text-sm text-slate-500 italic">No hay excepciones configuradas. Se rige estrictamente por su Plan.</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : activeTab === "VENUES" ? (
                        <div className="space-y-4 animate-in fade-in duration-300">
                            {details?.venues?.length > 0 ? (
                                details.venues.map((v: any, idx: number) => (
                                    <div key={v.id} className="glass p-4 rounded-2xl flex items-center gap-4 border border-slate-200 dark:border-white/10 hover:border-accent/40 transition-colors">
                                        <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                            <span className="font-black text-slate-400">{idx + 1}</span>
                                        </div>
                                        <div className="flex-1">
                                            <p className="font-black text-slate-900 dark:text-white text-lg">{v.name}</p>
                                            <p className="text-sm text-slate-500 flex items-center gap-1 mt-0.5">
                                                <MapPin className="w-3.5 h-3.5" /> {v.address || "Sin dirección"}
                                            </p>
                                        </div>
                                        <div className="text-center px-4">
                                            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black">Canchas</p>
                                            <p className="text-xl font-black text-accent">{v._count?.fields || 0}</p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="text-center py-10 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/5">
                                    <MapPin className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                                    <p className="text-slate-500 font-medium text-sm">Este cliente aún no ha creado ninguna Sede.</p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-4 animate-in fade-in duration-300">
                            <p className="text-xs text-slate-500 uppercase tracking-widest font-black mb-4">Últimas 5 Reservas en Canchas de este Cliente</p>
                            {details?.bookings?.length > 0 ? (
                                details.bookings.map((b: any) => (
                                    <div key={b.id} className="flex justify-between items-center p-4 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/5 rounded-2xl">
                                        <div>
                                            <p className="text-sm font-bold text-slate-900 dark:text-white">ID: {b.id.substring(0, 8)}...</p>
                                            <p className="text-xs text-slate-500 mt-1">{new Date(b.createdAt).toLocaleString("es-PE")}</p>
                                        </div>
                                        <div className="text-right">
                                            <p
                                                className={`text-xs font-black uppercase tracking-widest px-2 py-1 rounded-md mb-1 inline-block ${
                                                    b.status === "CONFIRMED"
                                                        ? "bg-emerald-500/10 text-emerald-500"
                                                        : b.status === "CANCELLED"
                                                            ? "bg-red-500/10 text-red-500"
                                                            : "bg-amber-500/10 text-amber-500"
                                                }`}
                                            >
                                                {b.status}
                                            </p>
                                            <p className="text-lg font-black text-slate-900 dark:text-white block">S/ {b.totalPrice}</p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="text-center py-10 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/5">
                                    <Calendar className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                                    <p className="text-slate-500 font-medium text-sm">Aún no registran transacciones operativas.</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* FOOTER ACTIONS */}
                <div className="p-5 bg-slate-50 dark:bg-slate-950/50 border-t border-slate-200 dark:border-white/10 flex justify-end gap-3 rounded-b-3xl shrink-0">
                    <button
                        onClick={onClose}
                        className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-colors"
                    >
                        Volver
                    </button>
                    <button
                        onClick={onEdit}
                        className="px-6 py-2.5 bg-accent hover:bg-accent/90 text-slate-950 font-black rounded-xl transition-all shadow-[0_0_20px_rgba(56,189,248,0.2)] hover:scale-105 active:scale-95 flex items-center gap-2"
                    >
                        <Edit2 className="w-4 h-4" />
                        Ajustar Membresía / Plan
                    </button>
                </div>
            </div>
        </div>
    );
}
