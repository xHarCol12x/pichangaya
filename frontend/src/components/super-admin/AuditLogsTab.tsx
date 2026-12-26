"use client";

import React from "react";
import { ClipboardList, Loader2 } from "lucide-react";

interface AuditLogsTabProps {
    auditLogs: any[];
    loading: boolean;
    onRefresh: () => void;
}

export function AuditLogsTab({ auditLogs, loading, onRefresh }: AuditLogsTabProps) {
    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex justify-between items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl p-6">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
                        <ClipboardList className="w-5 h-5 text-accent" />
                        Registro de Auditoría
                    </h2>
                    <p className="text-sm text-slate-400 dark:text-slate-500 dark:text-slate-400">
                        Monitorea las acciones críticas del sistema, como creación de cuentas y cambios en suscripciones.
                    </p>
                </div>
                <button
                    onClick={onRefresh}
                    className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                >
                    Refrescar
                </button>
            </div>

            <div className="bg-slate-100/50 dark:bg-slate-900/50 rounded-3xl border border-slate-200 dark:border-white/5 overflow-hidden backdrop-blur-sm">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-slate-200 dark:border-white/10 text-xs uppercase tracking-widest text-slate-400 dark:text-slate-500 bg-slate-50/50 dark:bg-slate-950/50">
                                <th className="px-6 py-4 font-bold">Fecha / Hora</th>
                                <th className="px-6 py-4 font-bold">Acción</th>
                                <th className="px-6 py-4 font-bold">Entidad Afectada</th>
                                <th className="px-6 py-4 font-bold">Responsable</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={4} className="px-6 py-12 text-center text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                                        Cargando registros...
                                    </td>
                                </tr>
                            ) : auditLogs.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="px-6 py-12 text-center text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900">
                                        No hay registros de auditoría disponibles.
                                    </td>
                                </tr>
                            ) : (
                                auditLogs.map((log: any) => (
                                    <tr key={log.id} className="border-b border-slate-200 dark:border-white/5 hover:bg-slate-800/50 transition-colors">
                                        <td className="px-6 py-4">
                                            <span className="text-sm font-medium text-slate-900 dark:text-white block">
                                                {new Date(log.createdAt).toLocaleDateString("es-PE")}
                                            </span>
                                            <span className="text-xs text-slate-400 dark:text-slate-500 dark:text-slate-400">
                                                {new Date(log.createdAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span
                                                className="px-2.5 py-1 rounded-full text-[10px] uppercase font-black tracking-widest bg-accent/10 text-accent border border-accent/20 break-words line-clamp-1 max-w-[200px]"
                                                title={log.action}
                                            >
                                                {log.action}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                                {log.entityType}{" "}
                                                <span className="text-xs text-slate-400 dark:text-slate-500 font-mono block">
                                                    ({log.entityId.slice(0, 8)}...)
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-sm font-mono text-slate-400 dark:text-slate-500 dark:text-slate-400 max-w-[200px] truncate">
                                            {log.userId || "Sistema"}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
