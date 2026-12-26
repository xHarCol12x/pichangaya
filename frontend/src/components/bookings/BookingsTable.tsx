"use client";

import { Edit2, Trash2, MapPin, Loader2, ChevronRight } from "lucide-react";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatDateStr } from "@/lib/booking-format";
import type { Booking } from "@/types";

interface BookingsTableProps {
    bookings: Booking[];
    canDelete: boolean;
    isSubmitting: boolean;
    onView: (booking: Booking) => void;
    onEdit: (booking: Booking) => void;
    onDelete: (booking: Booking) => void;
}

export function BookingsTable({
    bookings,
    canDelete,
    isSubmitting,
    onView,
    onEdit,
    onDelete,
}: BookingsTableProps) {
    return (
        <div className="hidden lg:block overflow-x-auto text-left no-scrollbar">
            <table className="w-full min-w-[1000px]">
                <thead>
                    <tr className="border-b border-white/5 text-[#adaaaa] text-[10px] font-black uppercase tracking-[0.2em] bg-white/[0.02]">
                        <th className="p-6 pl-8">Cancha</th>
                        <th className="p-6">Cliente</th>
                        <th className="p-6">Fecha</th>
                        <th className="p-6">Horario</th>
                        <th className="p-6">Total</th>
                        <th className="p-6 text-center">Estado</th>
                        <th className="p-6 pr-8 text-right">Acciones</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                    {bookings.map((booking) => {
                        const isCompleted = new Date(booking.endTime) < new Date();
                        const isCancelled = booking.status === "CANCELLED";
                        let rowStyle = "hover:bg-white/[0.03] transition-all group";
                        if (isCancelled) rowStyle += " opacity-40 grayscale";
                        else if (isCompleted) rowStyle += " opacity-60";
                        return (
                            <tr key={booking.id} className={rowStyle}>
                                <td className="p-6 pl-8">
                                    <div className="flex items-center gap-3">
                                        <MapPin className="w-4 h-4 text-[#cafd00] opacity-50" />
                                        <span className="font-black text-white text-sm tracking-tight">{booking.field?.name.toUpperCase()}</span>
                                    </div>
                                </td>
                                <td className="p-6">
                                    {booking.client ? (
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-accent/10 flex items-center justify-center text-[10px] font-black text-accent border border-accent/20">
                                                {booking.client.name.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-white text-sm font-bold truncate max-w-[150px] tracking-tight">{booking.client.name}</p>
                                                <p className="text-slate-500 font-mono text-[10px] mt-0.5">{booking.client.phone}</p>
                                            </div>
                                        </div>
                                    ) : (
                                        <span className="text-slate-600 text-xs font-bold uppercase tracking-widest">Sin cliente</span>
                                    )}
                                </td>
                                <td className="p-6 text-slate-300 text-sm font-medium">{formatDateStr(booking.startTime)}</td>
                                <td className="p-6">
                                    <div className="flex items-center gap-2 text-white font-mono text-sm">
                                        <span className="font-black">{new Date(booking.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                        <span className="text-slate-600">→</span>
                                        <span className="text-slate-400">{new Date(booking.endTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                    </div>
                                </td>
                                <td className="p-6">
                                    <div className="flex flex-col">
                                        <span className="text-white font-black font-space-grotesk text-lg leading-none">S/ {booking.totalPrice}</span>
                                        {booking.paymentMethod && <span className="text-[9px] text-[#cafd00] font-black uppercase tracking-widest mt-1">{booking.paymentMethod}</span>}
                                    </div>
                                </td>
                                <td className="p-6 text-center">
                                    <StatusBadge status={booking.status} />
                                </td>
                                <td className="p-6 pr-8 text-right">
                                    <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-all translate-x-4 group-hover:translate-x-0">
                                        <button onClick={() => onView(booking)} className="p-2.5 hover:bg-white/10 rounded-xl text-slate-500 hover:text-white transition-colors" title="Ver"><ChevronRight className="w-4 h-4" /></button>
                                        <button onClick={() => onEdit(booking)} className="p-2.5 hover:bg-white/10 rounded-xl text-slate-500 hover:text-white transition-colors" title="Editar"><Edit2 className="w-4 h-4" /></button>
                                        {canDelete && (
                                            <button onClick={() => onDelete(booking)} disabled={isSubmitting} className="p-2.5 hover:bg-red-500/20 rounded-xl text-slate-500 hover:text-red-400 transition-colors" title="Eliminar">
                                                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
