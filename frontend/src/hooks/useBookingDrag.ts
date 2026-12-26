"use client";

import React, { useState } from "react";
import { bookings as bookingsApi } from "@/lib/api";

export interface DragPreview {
    fieldId: string;
    startTime: Date;
    isConflict: boolean;
    duration: number;
}

/** Moving a booking to another slot or field by dragging it. */
export function useBookingDrag({ bookings, currentDate, onMoved }: {
    bookings: any[];
    currentDate: Date;
    onMoved: () => Promise<void>;
}) {
    const [isMutating, setIsMutating] = useState(false);
    const [draggedBookingId, setDraggedBookingId] = useState<string | null>(null);
    const [dragOverData, setDragOverData] = useState<DragPreview | null>(null);

    const handleDragStart = (e: React.DragEvent, booking: any) => {
        e.dataTransfer.setData("bookingId", booking.id);
        e.dataTransfer.effectAllowed = "move";
        setDraggedBookingId(booking.id);
    };

    const handleDragEnd = () => {
        setDraggedBookingId(null);
    };

    const handleDragOverCell = (e: React.DragEvent, fieldId: string, hour: number) => {
        e.preventDefault();
        if (!draggedBookingId) return;

        const booking = bookings.find((b) => b.id === draggedBookingId);
        if (!booking) return;

        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const y = e.clientY - rect.top;
        const isBottomHalf = y > rect.height / 2;

        const previewStart = new Date(currentDate);
        previewStart.setHours(hour, isBottomHalf ? 30 : 0, 0, 0);

        const durationMs = new Date(booking.endTime).getTime() - new Date(booking.startTime).getTime();
        const previewEnd = new Date(previewStart.getTime() + durationMs);

        const hasConflict = bookings.some((b) => {
            if (b.id === draggedBookingId || b.status === "CANCELLED" || b.fieldId !== fieldId) return false;
            const bStart = new Date(b.startTime);
            const bEnd = new Date(b.endTime);
            return previewStart < bEnd && previewEnd > bStart;
        });

        const isPast = previewStart < new Date();

        setDragOverData({
            fieldId,
            startTime: previewStart,
            isConflict: hasConflict || isPast,
            duration: durationMs / 60000,
        });
    };

    const handleDrop = async (e: React.DragEvent, targetFieldId: string) => {
        e.preventDefault();
        const bookingId = draggedBookingId;
        const overData = dragOverData;

        setDraggedBookingId(null);
        setDragOverData(null);

        if (!bookingId || !overData || overData.isConflict) return;

        const booking = bookings.find((b) => b.id === bookingId);
        if (!booking) return;

        const newStart = overData.startTime;
        const newEnd = new Date(newStart.getTime() + overData.duration * 60000);

        setIsMutating(true);
        try {
            await bookingsApi.update(bookingId, {
                fieldId: targetFieldId,
                startTime: newStart.toISOString(),
                endTime: newEnd.toISOString(),
            });
            await onMoved();
        } catch (error) {
            console.error("Error moviendo la reserva", error);
            alert("No se pudo reprogramar la reserva.");
        } finally {
            setIsMutating(false);
        }
    };

    return {
        isMutating,
        draggedBookingId,
        dragOverData,
        clearPreview: () => setDragOverData(null),
        handleDragStart,
        handleDragEnd,
        handleDragOverCell,
        handleDrop,
    };
}
