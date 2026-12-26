"use client";

import React, { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import Sidebar from "@/components/dashboard/Sidebar";
import TopBar from "@/components/dashboard/TopBar";
import SubscriptionWidget from "@/components/dashboard/SubscriptionWidget";
import MobileNav from "@/components/dashboard/MobileNav";
import CommandPalette from "@/components/ui/CommandPalette";
import { queryKeys, useCurrentUser } from "@/hooks/useQueries";
import { SESSION_EXPIRED_PATH, isUnauthorizedError } from "@/lib/api";

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const queryClient = useQueryClient();
    const { data: currentUser, isLoading, isFetching, error, refetch } = useCurrentUser(true);
    const isUnauthorized = isUnauthorizedError(error);

    // Handle return from MercadoPago checkout
    useEffect(() => {
        if (typeof window === "undefined") return;
        const urlParams = new URLSearchParams(window.location.search);
        const paymentStatus = urlParams.get("status");

        if (paymentStatus === "success" || paymentStatus === "approved") {
            queryClient.invalidateQueries({ queryKey: queryKeys.me });
            router.replace("/dashboard");
        }
    }, [pathname, queryClient, router]);

    // Redirect unauthenticated users
    useEffect(() => {
        if (isUnauthorized) {
            router.replace(SESSION_EXPIRED_PATH);
        }
    }, [isUnauthorized, router]);

    // Role and subscription status guard
    useEffect(() => {
        if (!currentUser) return;

        if (currentUser.role === "SUPER_ADMIN") {
            if (!pathname.startsWith("/dashboard/super-admin") && !pathname.startsWith("/dashboard/settings")) {
                router.replace("/dashboard/super-admin");
            }
            return;
        }

        if (currentUser.role === "ADMIN") {
            const isExpired = Boolean(
                currentUser.subscriptionEndsAt && new Date(currentUser.subscriptionEndsAt) <= new Date(),
            );

            if (!currentUser.isActive || isExpired) {
                if (!pathname.startsWith("/dashboard/billing")) {
                    router.replace("/dashboard/billing");
                }
            } else if (pathname.startsWith("/dashboard/super-admin")) {
                router.replace("/dashboard");
            }
        }
    }, [currentUser, pathname, router]);

    if (error && !isUnauthorized && !currentUser) {
        return (
            <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center dark:bg-[#0e0e0e]">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No pudimos cargar tu cuenta. Tu sesión sigue abierta; espera un momento e inténtalo de nuevo.
                </p>
                <button
                    type="button"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50"
                >
                    {isFetching ? "Reintentando..." : "Reintentar"}
                </button>
            </div>
        );
    }

    if (isLoading || !currentUser) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#0e0e0e]">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-accent border-t-transparent"></div>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen bg-slate-50 dark:bg-[#0e0e0e] text-slate-900 dark:text-white transition-colors duration-300 selection:bg-accent/30 selection:text-white animate-in fade-in duration-1000 relative w-full overflow-x-hidden">
            <Sidebar />
            <div className="flex-1 lg:ml-64 flex flex-col min-h-screen relative min-w-0">
                {/* Decorative elements - optimized for performance/mobile */}
                <div className="absolute top-0 right-0 w-full max-w-[800px] h-[600px] bg-accent/5 rounded-full blur-[120px] -z-10 pointer-events-none opacity-50 md:opacity-100" />

                {/* Sticky Header */}
                <div className="sticky top-0 z-50 w-full bg-slate-50/80 dark:bg-[#0e0e0e]/80 backdrop-blur-xl border-b border-[#484847]/30 shadow-sm transition-all duration-300">
                    <TopBar />
                </div>

                <main className="p-4 sm:p-6 lg:p-8 flex-1 pb-24 lg:pb-12 w-full max-w-7xl mx-auto lg:mx-0">
                    {children}
                </main>

                {/* Mobile Tab Bar Safe Area Buffer */}
                <div className="h-20 lg:hidden pointer-events-none" />
            </div>
            <CommandPalette />
            <MobileNav />
            {/* Show floating subscription widget for active ADMIN users only */}
            {currentUser.role === "ADMIN" && <SubscriptionWidget />}
        </div>
    );
}
