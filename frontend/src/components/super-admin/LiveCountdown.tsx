"use client";

import React, { useEffect, useState } from "react";

interface LiveCountdownProps {
    targetDate: string;
    compact?: boolean;
}

export function LiveCountdown({ targetDate, compact = false }: LiveCountdownProps) {
    const calculate = () => {
        const diff = +new Date(targetDate) - +new Date();
        if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true };
        return {
            days: Math.floor(diff / (1000 * 60 * 60 * 24)),
            hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
            minutes: Math.floor((diff / 1000 / 60) % 60),
            seconds: Math.floor((diff / 1000) % 60),
            isExpired: false,
        };
    };

    const [timeLeft, setTimeLeft] = useState(calculate);

    useEffect(() => {
        const timer = setInterval(() => setTimeLeft(calculate()), 1000);
        return () => clearInterval(timer);
    }, [targetDate]);

    if (timeLeft.isExpired) {
        return null;
    }

    if (compact) {
        return <span>Quedan {timeLeft.days}d {timeLeft.hours}h</span>;
    }

    const units = [
        { value: timeLeft.days, label: "D" },
        { value: timeLeft.hours, label: "H" },
        { value: timeLeft.minutes, label: "M" },
        { value: timeLeft.seconds, label: "S" },
    ];

    return (
        <div className="flex gap-1 items-center">
            {units.map((u) => (
                <div
                    key={u.label}
                    className="bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded text-[10px] font-mono border border-slate-200 dark:border-white/5"
                >
                    {String(u.value).padStart(2, "0")}{u.label}
                </div>
            ))}
        </div>
    );
}
