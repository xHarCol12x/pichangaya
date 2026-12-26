"use client";

import { Eye, Edit2, Play, Pause, Key, LogIn } from "lucide-react";
import { LiveCountdown } from "@/components/super-admin/LiveCountdown";
import { PLAN_LABELS, type Tenant } from "@/components/super-admin/types";

interface TenantRowProps {
    tenant: Tenant;
    onPermissions: () => void;
    onImpersonate: () => void;
    onDetail: () => void;
    onEdit: () => void;
    onToggleStatus: () => void;
}

export function TenantRow({
    tenant,
    onPermissions,
    onImpersonate,
    onDetail,
    onEdit,
    onToggleStatus,
}: TenantRowProps) {
    const isExpired = tenant.subscriptionEndsAt && new Date(tenant.subscriptionEndsAt) <= new Date();
    const [statusText, statusClass, dotClass] = !tenant.isActive
        ? ["Suspendido", "bg-red-500/10 text-red-400 border-red-500/20", "bg-red-500"]
        : isExpired
            ? ["Expirado", "bg-orange-500/10 text-orange-400 border-orange-500/20", "bg-orange-500"]
            : ["Activo", "bg-green-500/10 text-green-400 border-green-500/20", "bg-green-400"];

    return (
        <tr className="border-b border-slate-200 dark:border-white/5 hover:bg-slate-100 dark:bg-white/5 transition-colors group">
            <td className="p-4 pl-6">
                <div className="font-bold text-slate-900 dark:text-white text-base">{tenant.name || "Sin nombre"}</div>
                <div className="text-xs text-slate-400 dark:text-slate-500 dark:text-slate-400">{tenant.email}</div>
                <div className="text-[10px] text-slate-600 font-mono mt-1">ID: {tenant.id.split("-")[0]}...</div>
            </td>
            <td className="p-4">
                <span className="px-2.5 py-1 rounded-full text-[10px] uppercase font-black tracking-widest bg-accent/10 text-accent border border-accent/20">
                    {PLAN_LABELS[tenant.plan] ?? tenant.plan}
                </span>
            </td>
            <td className="p-4">
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 ${statusClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                    {statusText}
                </span>
            </td>
            <td className="p-4 text-slate-700 dark:text-slate-300">
                {tenant.subscriptionEndsAt ? (
                    <div className="flex flex-col">
                        <span>{new Date(tenant.subscriptionEndsAt).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" })}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {new Date(tenant.subscriptionEndsAt) <= new Date()
                                ? <span className="text-red-400 font-bold">Expirado</span>
                                : <LiveCountdown targetDate={tenant.subscriptionEndsAt} compact />}
                        </span>
                    </div>
                ) : (
                    <span className="text-accent/60 italic text-xs">No expira (Ilimitado)</span>
                )}
            </td>
            <td className="p-4 pr-6 text-right">
                <div className="flex items-center justify-end gap-2 transition-opacity">
                    <button onClick={onPermissions} className="p-2 text-cyan-400 hover:text-slate-900 dark:text-white bg-cyan-400/10 hover:bg-cyan-400/20 rounded-xl transition-colors" title="Gestionar Reglas y Permisos Especiales"><Key className="w-4 h-4" /></button>
                    <button onClick={onImpersonate} className="p-2 text-indigo-400 hover:text-slate-900 dark:text-white bg-indigo-400/10 hover:bg-indigo-400/20 rounded-xl transition-colors" title="Entrar como este cliente (Impersonate)"><LogIn className="w-4 h-4" /></button>
                    <button onClick={onDetail} className="p-2 text-slate-400 dark:text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors" title="Ver detalles"><Eye className="w-4 h-4" /></button>
                    <button onClick={onEdit} className="p-2 text-accent hover:text-slate-900 dark:text-white bg-accent/10 hover:bg-accent/20 rounded-xl transition-colors" title="Editar plan y suscripción"><Edit2 className="w-4 h-4" /></button>
                    <button
                        onClick={onToggleStatus}
                        className={`p-2 rounded-xl transition-colors ${tenant.isActive ? "text-orange-400 hover:text-slate-900 dark:text-white bg-orange-400/10 hover:bg-orange-400/20" : "text-green-400 hover:text-slate-900 dark:text-white bg-green-400/10 hover:bg-green-400/20"}`}
                        title={tenant.isActive ? "Suspender cuenta" : "Activar cuenta"}
                    >
                        {tenant.isActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                </div>
            </td>
        </tr>
    );
}
