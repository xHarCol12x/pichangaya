"use client";

import { Clock, Plus, Navigation } from "lucide-react";
import type { useBookingDrag } from "@/hooks/useBookingDrag";
import { formatTime, getBookingStyle, hoursArr } from "@/lib/calendar-grid";
import type { Field } from "@/types";

interface CalendarFieldColumnProps {
    field: Field;
    bookings: any[];
    drag: ReturnType<typeof useBookingDrag>;
    onOpenBooking: (booking: any) => void;
    onEmptySlot: (hour: number) => void;
}

export function CalendarFieldColumn({
    field,
    bookings,
    drag,
    onOpenBooking,
    onEmptySlot,
}: CalendarFieldColumnProps) {
    const { draggedBookingId, dragOverData, clearPreview, handleDragStart, handleDragEnd, handleDragOverCell, handleDrop } = drag;

    return (
        <div className="flex-1 min-w-[200px] border-r border-slate-200 dark:border-white/5 last:border-0 relative">
            {bookings.map((b: any) => {
                const style = getBookingStyle(b);
                return (
                    <div
                        key={b.id}
                        draggable={true}
                        onDragStart={(e) => handleDragStart(e, b)}
                        onDragEnd={handleDragEnd}
                        style={{
                            top: style.top,
                            height: style.height,
                            position: style.position,
                            left: style.left,
                            right: style.right,
                            zIndex: draggedBookingId === b.id ? 50 : style.zIndex,
                            opacity: draggedBookingId === b.id ? 0.5 : 1,
                        }}
                        className={style.className + " cursor-grab active:cursor-grabbing group/card"}
                        title={`${b.client?.name || "Cliente local"} - ${b.status}`}
                        onClick={(e) => {
                            e.stopPropagation();
                            onOpenBooking(b);
                        }}
                    >
                        <div className="flex flex-col h-full">
                            <div className="flex items-start justify-between mb-1">
                                <div className="flex flex-col min-w-0">
                                    <span className="font-bold text-sm truncate leading-tight">{b.client?.name || "Cliente local"}</span>
                                    <div className="flex items-center gap-1 text-[10px] opacity-70 font-medium">
                                        <Clock className="w-2.5 h-2.5" />
                                        {formatTime(b.startTime)}
                                    </div>
                                </div>
                                <div className={`px-1.5 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider border ${b.status === "PENDING" ? "bg-orange-500/20 border-orange-500/30 text-orange-600 dark:text-orange-400" : "bg-accent/20 border-accent/30 text-sky-600 dark:text-sky-400"}`}>
                                    {b.status === "PENDING" ? "Pdte" : "Ok"}
                                </div>
                            </div>

                            {style.height && parseInt(style.height.replace("px", "")) > 40 && (
                                <div className="mt-auto flex items-center justify-between text-[9px] font-black opacity-40 group-hover/card:opacity-80 transition-opacity uppercase tracking-widest">
                                    <span>{Math.round((new Date(b.endTime).getTime() - new Date(b.startTime).getTime()) / 60000)} MIN</span>
                                    <Navigation className="w-2.5 h-2.5 rotate-45" />
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}

            {hoursArr.map((hour) => (
                <div
                    key={`cell-${field.id}-${hour}`}
                    className="h-[80px] cursor-pointer hover:bg-accent/5 transition-colors relative group/slot"
                    onClick={() => onEmptySlot(hour)}
                    onDragOver={(e) => handleDragOverCell(e, field.id, hour)}
                    onDragLeave={clearPreview}
                    onDrop={(e) => handleDrop(e, field.id)}
                >
                    {dragOverData && dragOverData.fieldId === field.id && dragOverData.startTime.getHours() === hour && (
                        <div
                            className={`absolute left-1 right-1 rounded-xl border-2 border-dashed z-30 pointer-events-none transition-all duration-150 ${dragOverData.isConflict ? "bg-red-500/10 border-red-500/50" : "bg-accent/10 border-accent/50 animate-pulse"}`}
                            style={{
                                top: `${(dragOverData.startTime.getMinutes() / 60) * 80}px`,
                                height: `${(dragOverData.duration / 60) * 80}px`,
                            }}
                        >
                            <div className={`p-2 text-[10px] font-bold ${dragOverData.isConflict ? "text-red-500" : "text-accent"}`}>
                                {dragOverData.isConflict ? "⚠️ Conflicto" : "Nueva posición"}
                            </div>
                        </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/slot:opacity-100 transition-opacity">
                        <Plus className="w-5 h-5 text-accent/40" />
                    </div>
                </div>
            ))}
        </div>
    );
}
