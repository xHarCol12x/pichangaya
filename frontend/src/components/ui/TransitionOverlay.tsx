"use client";

import React, { createContext, useContext, useState, useRef, useCallback, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Activity } from 'lucide-react';

interface TransitionContextType {
    navigateWithTransition: (href: string) => void;
}

const TransitionContext = createContext<TransitionContextType>({
    navigateWithTransition: () => { },
});

export const useTransition = () => useContext(TransitionContext);

export const TransitionProvider = ({ children }: { children: ReactNode }) => {
    const [isTransitioning, setIsTransitioning] = useState(false);
    const router = useRouter();
    const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (fadeTimerRef.current) {
                clearTimeout(fadeTimerRef.current);
            }
        };
    }, []);

    const navigateWithTransition = useCallback((href: string) => {
        if (fadeTimerRef.current) {
            clearTimeout(fadeTimerRef.current);
        }

        setIsTransitioning(true);
        router.push(href);

        fadeTimerRef.current = setTimeout(() => {
            setIsTransitioning(false);
            fadeTimerRef.current = null;
        }, 150);
    }, [router]);

    return (
        <TransitionContext.Provider value={{ navigateWithTransition }}>
            {children}
            <div
                aria-hidden={!isTransitioning}
                className={`fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden transition-opacity duration-150 ${
                    isTransitioning ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                }`}
            >
                <div className="absolute inset-0 bg-background/90 backdrop-blur-md overflow-hidden">
                    <div
                        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05]"
                        style={{
                            backgroundImage: "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)",
                            backgroundSize: "60px 60px",
                        }}
                    />
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full blur-[150px] bg-accent/10 pointer-events-none" />
                </div>
                <div
                    className={`relative z-20 w-16 h-16 bg-accent rounded-2xl flex items-center justify-center shadow-[0_0_30px_rgba(56,189,248,0.4)] transition-transform duration-150 ${
                        isTransitioning ? 'scale-100' : 'scale-90'
                    }`}
                >
                    <Activity className="text-accent-foreground w-9 h-9" />
                </div>
            </div>
        </TransitionContext.Provider>
    );
};
