"use client";

import { Trash2, Loader2 } from "lucide-react";
import { formatDateStr, getStatusColor } from "@/lib/booking-format";
import type { Booking } from "@/types";

interface BookingCardsProps {
    bookings: Booking[];
    canDelete: boolean;
    isSubmitting: boolean;
    onView: (booking: Booking) => void;
    onEdit: (booking: Booking) => void;
    onDelete: (booking: Booking) => void;
}

export function BookingCards({
    bookings,
    canDelete,
    isSubmitting,
    onView,
    onEdit,
    onDelete,
}: BookingCardsProps) {
    return (
        <div className="block lg:hidden divide-y divide-white/5">
            {bookings.map((booking) => {
                const isCompleted = new Date(booking.endTime) < new Date();
                const isCancelled = booking.status === "CANCELLED";
                return (
                    <div key={booking.id} className={`p-6 flex flex-col gap-4 ${isCancelled ? "opacity-50 grayscale" : isCompleted ? "opacity-70" : "bg-white/[0.01]"}`}>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-black border ${isCancelled ? "bg-red-500/10 border-red-500/20 text-red-400" : "bg-[#cafd00]/10 border-[#cafd00]/20 text-[#cafd00]"}`}>
                                    {booking.client?.name.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase() || "??"}
                                </div>
                                <div>
                                    <p className="text-white font-black text-sm uppercase tracking-tight truncate max-w-[140px]">{booking.client?.name || "Invitado"}</p>
                                    <p className="text-[#adaaaa] text-[10px] font-mono mt-0.5">{booking.client?.phone || "Sin teléfono"}</p>
                                </div>
                            </div>
                            <span className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg border ${getStatusColor(booking.status)}`}>
                                {booking.status === "CONFIRMED" ? "Confirmada" : booking.status === "PENDING" ? "Pendiente" : "Cancelada"}
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-4 py-4 border-y border-white/5">
                            <div>
                                <span className="text-[9px] text-[#777575] font-black uppercase tracking-widest block mb-1">Cancha y Horario</span>
                                <p className="text-white text-xs font-bold truncate">{booking.field?.name.toUpperCase()}</p>
                                <p className="text-[#adaaaa] text-[10px] font-mono mt-0.5">{formatDateStr(booking.startTime)}</p>
                            </div>
                            <div className="text-right">
                                <span className="text-[9px] text-[#777575] font-black uppercase tracking-widest block mb-1">Inversión</span>
                                <p className="text-[#cafd00] text-lg font-black font-space-grotesk leading-none">S/ {booking.totalPrice}</p>
                                {booking.paymentMethod && <span className="text-[9px] text-slate-500 uppercase font-black mt-1 block">{booking.paymentMethod}</span>}
                            </div>
                        </div>

                        <div className="flex gap-2">
                            <button onClick={() => onView(booking)} className="flex-1 bg-white/5 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white transition-all active:scale-95 border border-white/5">Ver</button>
                            <button onClick={() => onEdit(booking)} className="flex-1 bg-white/5 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white transition-all active:scale-95 border border-white/5">Editar</button>

                            {canDelete && (
                                <button onClick={() => onDelete(booking)} disabled={isSubmitting} className="p-3 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-all active:scale-95 border border-red-500/20">
                                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                </button>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
