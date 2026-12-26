"use client";

import React from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface FloatingCardProps {
    children: React.ReactNode;
    className?: string;
    delay?: number;
}

const FloatingCard = ({ children, className, delay = 0 }: FloatingCardProps) => {
    return (
        <div
            className={cn("pl-floating-fade", className)}
            style={{ animationDelay: `${delay}s` }}
        >
            <style>{`
                @keyframes pl-card-fade-in {
                    0% { opacity: 0; transform: translateY(20px); }
                    100% { opacity: 1; transform: translateY(0); }
                }
                @keyframes pl-card-float {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(-10px); }
                }
                .pl-floating-fade {
                    opacity: 0;
                    animation: pl-card-fade-in 0.8s ease-out forwards;
                }
                .pl-floating-bob {
                    animation: pl-card-float 4s ease-in-out infinite;
                }
            `}</style>
            <div
                style={{ animationDelay: `${delay * 0.5}s` }}
                className={cn(
                    "pl-floating-bob glass p-4 rounded-2xl shadow-2xl flex items-center gap-4",
                    "hover:border-accent/40 transition-colors duration-500"
                )}
            >
                {children}
            </div>
        </div>
    );
};

export default FloatingCard;
