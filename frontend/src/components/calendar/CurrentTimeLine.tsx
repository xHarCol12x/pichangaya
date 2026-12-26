"use client";

import { START_HOUR } from "@/lib/calendar-grid";

export function CurrentTimeLine({ currentDate }: { currentDate: Date }) {
    const now = new Date();
    const isToday = now.toDateString() === currentDate.toDateString();
    if (!isToday) return null;

    const startMinutes = now.getHours() * 60 + now.getMinutes() - START_HOUR * 60;
    const topPosition = (startMinutes / 60) * 80;

    return (
        <div
            className="absolute left-0 right-0 z-40 flex items-center pointer-events-none"
            style={{ top: `${topPosition}px` }}
        >
            <div className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)] -ml-1"></div>
            <div className="flex-1 h-0.5 bg-gradient-to-r from-red-500/50 to-transparent"></div>
            <div className="bg-red-500 text-[8px] font-black text-white px-1 py-0.5 rounded ml-1 shadow-lg">
                {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </div>
        </div>
    );
}
