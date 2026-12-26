"use client";

import { Edit2, Trash2, Phone, Mail, X, MessageSquare, AlertCircle, Lock } from "lucide-react";
import { ClientAvatar } from "@/components/clients/ClientAvatar";
import type { ClientWithStats } from "@/hooks/useQueries";
import { resolveClientMetrics } from "@/lib/client-metrics";

interface ClientDetailPanelProps {
    client: ClientWithStats;
    isPremium: boolean;
    canSendWhatsapp: boolean;
    onClose: () => void;
    onEdit: () => void;
    onDelete: () => void;
}

export function ClientDetailPanel({
    client,
    isPremium,
    canSendWhatsapp,
    onClose,
    onEdit,
    onDelete,
}: ClientDetailPanelProps) {
    const stats = resolveClientMetrics(client);

    return (
        <div className="flex-1 bg-white dark:bg-slate-950/50 rounded-3xl border border-slate-200 dark:border-white/10 p-8 relative animate-in fade-in slide-in-from-right-4 duration-300 shadow-sm dark:shadow-none">
            <button
                onClick={onClose}
                className="absolute top-5 right-5 p-1.5 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
                <X className="w-4 h-4" />
            </button>

            {/* Avatar + Name */}
            <div className="flex items-start gap-5 mb-8">
                <ClientAvatar name={client.name} />
                <div className="flex-1">
                    <div className="flex items-center gap-3">
                        <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">{client.name}</h2>
                        {isPremium ? (
                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border ${stats.tier.color}`}>
                                {stats.tier.label}
                            </span>
                        ) : (
                            <div title="Disponible en Plan PRO" className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border text-slate-500 dark:text-slate-500 bg-slate-100 dark:bg-slate-500/10 border-slate-200 dark:border-slate-500/20 cursor-not-allowed">
                                <Lock className="w-3 h-3" /> VIP/Frecuente
                            </div>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-3 mt-2">
                        <div className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                            <Phone className="w-3.5 h-3.5 text-accent" /> {client.phone}
                            {canSendWhatsapp ? (
                                <button
                                    onClick={() => {
                                        const cleanPhone = client.phone.replace(/\D/g, "");
                                        window.open(`https://wa.me/${cleanPhone}`, "_blank");
                                    }}
                                    className="ml-2 flex items-center gap-1.5 px-2 py-0.5 bg-green-500/10 hover:bg-green-500/20 text-green-600 dark:text-green-400 rounded-md text-[10px] font-black uppercase tracking-widest transition-colors"
                                    title="Contactar por WhatsApp"
                                >
                                    <MessageSquare className="w-3 h-3" /> WhatsApp
                                </button>
                            ) : (
                                <button
                                    disabled
                                    className="ml-2 flex items-center gap-1.5 px-2 py-0.5 bg-slate-500/10 text-slate-400 dark:text-slate-500 rounded-md text-[10px] font-black uppercase tracking-widest cursor-not-allowed"
                                    title="WhatsApp Directo Requiere Permiso/Ad-on"
                                >
                                    <Lock className="w-3 h-3" /> WhatsApp
                                </button>
                            )}
                        </div>
                        {client.email && (
                            <span className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                                <Mail className="w-3.5 h-3.5 text-accent" /> {client.email}
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* Alertas Críticas */}
            {stats.pendingDebt > 0 && (
                isPremium ? (
                    <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-bold text-red-400">Atención: Pagos Pendientes</p>
                            <p className="text-xs text-red-400/80 mt-1">Este cliente tiene una deuda pendiente acumulada de <strong>S/ {stats.pendingDebt}</strong> por reservas no pagadas.</p>
                        </div>
                    </div>
                ) : (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-800/50 border border-slate-700/50 flex items-start gap-3 opacity-70">
                        <Lock className="w-5 h-5 text-slate-500 flex-shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-bold text-slate-400">Alertas de Deuda Protegidas</p>
                            <p className="text-xs text-slate-500 mt-1">Mejora a <span className="text-accent font-bold">Plan PRO</span> para ver si este cliente tiene pagos pendientes y asegurar tus ingresos.</p>
                        </div>
                    </div>
                )
            )}

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                <div className="bg-slate-50 dark:bg-white/5 rounded-2xl p-4 border border-slate-200 dark:border-white/5">
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black">Reservas</p>
                    <p className="text-xl font-black mt-1 text-indigo-600 dark:text-indigo-400">{stats.count}</p>
                </div>
                <div className="bg-slate-50 dark:bg-white/5 rounded-2xl p-4 border border-slate-200 dark:border-white/5">
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black">Gastado</p>
                    <p className="text-xl font-black mt-1 text-sky-600 dark:text-sky-400">S/ {stats.total.toFixed(0)}</p>
                </div>
                <div className="bg-slate-50 dark:bg-white/5 rounded-2xl p-4 border border-slate-200 dark:border-white/5">
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black">Última Visita</p>
                    <p className="text-sm font-bold mt-1.5 text-emerald-600 dark:text-emerald-400">
                        {stats.daysSinceLastVisit === 0
                            ? "Hoy"
                            : stats.daysSinceLastVisit === 1
                                ? "Ayer"
                                : stats.daysSinceLastVisit > 1
                                    ? `Hace ${stats.daysSinceLastVisit} días`
                                    : "No registra"}
                    </p>
                </div>
                <div className={`bg-slate-50 dark:bg-white/5 rounded-2xl p-4 border border-slate-200 dark:border-white/5 ${isPremium && stats.cancelRatio >= 30 ? "bg-orange-50 dark:bg-orange-500/5 border-orange-200 dark:border-orange-500/20" : ""}`}>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black flex items-center justify-between">
                        Ausencia
                        {isPremium && stats.cancelRatio >= 30 && <AlertCircle className="w-3 h-3 text-orange-500 dark:text-orange-400" />}
                        {!isPremium && <span title="Disponible en Plan PRO"><Lock className="w-3 h-3 text-slate-400 dark:text-slate-600" /></span>}
                    </p>
                    {isPremium ? (
                        <p className={`text-xl font-black mt-1 ${stats.cancelRatio >= 30 ? "text-orange-500 dark:text-orange-400" : "text-slate-700 dark:text-slate-300"}`}>
                            {stats.cancelRatio}%
                        </p>
                    ) : (
                        <p className="text-sm font-black mt-2 text-slate-400 dark:text-slate-600">Plan PRO</p>
                    )}
                </div>
            </div>

            {/* Notes */}
            {client.notes && (
                <div className="bg-slate-50 dark:bg-white/5 rounded-2xl p-4 border border-slate-200 dark:border-white/5 mb-6">
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black flex items-center gap-1 mb-2">
                        <MessageSquare className="w-3 h-3" /> Notas
                    </p>
                    <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">{client.notes}</p>
                </div>
            )}

            {/* Booking History (top-8 from server) */}
            {client.bookings && client.bookings.length > 0 && (
                <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black mb-3">Historial de Reservas</p>
                    <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                        {client.bookings.slice(0, 8).map((b, i) => (
                            <div key={b.id || i} className="flex justify-between items-center bg-slate-50 dark:bg-white/5 rounded-xl px-4 py-2.5 border border-slate-200 dark:border-white/5">
                                <div className="flex items-center gap-2">
                                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${b.status === "CONFIRMED" ? "bg-emerald-500 dark:bg-emerald-400" : b.status === "CANCELLED" ? "bg-red-500 dark:bg-red-400" : "bg-amber-500 dark:bg-amber-400"}`} />
                                    <span className="text-slate-600 dark:text-slate-300 text-xs">{new Date(b.startTime || Date.now()).toLocaleDateString("es-PE", { day: "numeric", month: "short" })}</span>
                                </div>
                                <span className="text-slate-900 dark:text-white text-xs font-bold">S/ {b.totalPrice || 0}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 mt-6 pt-6 border-t border-slate-200 dark:border-white/5">
                <button
                    onClick={onEdit}
                    className="flex-1 flex items-center justify-center gap-2 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-900 dark:text-white py-3 rounded-xl font-bold text-sm transition-all border border-slate-200 dark:border-white/5 shadow-sm dark:shadow-none"
                >
                    <Edit2 className="w-4 h-4" /> Editar
                </button>
                <button
                    onClick={onDelete}
                    className="flex-1 flex items-center justify-center gap-2 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-red-600 dark:text-red-400 py-3 rounded-xl font-bold text-sm transition-all border border-red-200 dark:border-red-500/10 shadow-sm dark:shadow-none"
                >
                    <Trash2 className="w-4 h-4" /> Eliminar
                </button>
            </div>
        </div>
    );
}
