"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { queryKeys, type CurrentUser } from "@/hooks/useQueries";
import { users } from "@/lib/api";
import { parseFeatureOverrides } from "@/lib/feature-overrides";
import type { DashboardLayouts, LayoutItem, PlanType } from "@/types";

const DEFAULT_LAYOUT: DashboardLayouts = {
    lg: [
        { i: "kpis", x: 0, y: 0, w: 12, h: 6, minW: 12 },
        { i: "chart", x: 0, y: 6, w: 8, h: 12, minW: 6 },
        { i: "ai", x: 8, y: 6, w: 4, h: 12, minW: 3 },
        { i: "live", x: 0, y: 18, w: 12, h: 10, minW: 6 },
        { i: "upcoming", x: 0, y: 28, w: 12, h: 12, minW: 6 },
    ],
    md: [
        { i: "kpis", x: 0, y: 0, w: 10, h: 6 },
        { i: "chart", x: 0, y: 6, w: 6, h: 12 },
        { i: "ai", x: 6, y: 6, w: 4, h: 12 },
        { i: "live", x: 0, y: 18, w: 10, h: 10 },
        { i: "upcoming", x: 0, y: 28, w: 10, h: 12 },
    ],
    sm: [
        { i: "kpis", x: 0, y: 0, w: 6, h: 10 },
        { i: "chart", x: 0, y: 10, w: 6, h: 10 },
        { i: "ai", x: 0, y: 20, w: 6, h: 8 },
        { i: "live", x: 0, y: 28, w: 6, h: 10 },
        { i: "upcoming", x: 0, y: 38, w: 6, h: 10 },
    ],
    xs: [
        { i: "kpis", x: 0, y: 0, w: 4, h: 18 },
        { i: "chart", x: 0, y: 18, w: 4, h: 11 },
        { i: "ai", x: 0, y: 29, w: 4, h: 8 },
        { i: "live", x: 0, y: 37, w: 4, h: 10 },
        { i: "upcoming", x: 0, y: 47, w: 4, h: 12 },
    ],
    xxs: [
        { i: "kpis", x: 0, y: 0, w: 2, h: 18 },
        { i: "chart", x: 0, y: 18, w: 2, h: 11 },
        { i: "ai", x: 0, y: 29, w: 2, h: 8 },
        { i: "live", x: 0, y: 37, w: 2, h: 10 },
        { i: "upcoming", x: 0, y: 47, w: 2, h: 12 },
    ],
};

/** The widget layout saved by the user, and editing it. */
export function useDashboardLayout(currentUser: CurrentUser | undefined, plan: PlanType) {
    const queryClient = useQueryClient();
    const [isEditMode, setIsEditMode] = useState(false);
    const [layouts, setLayouts] = useState<DashboardLayouts>(DEFAULT_LAYOUT);
    const [previousLayouts, setPreviousLayouts] = useState<DashboardLayouts | null>(null);

    const featureOverrides = useMemo(
        () => parseFeatureOverrides(currentUser?.featureOverrides),
        [currentUser?.featureOverrides],
    );

    useEffect(() => {
        if (isEditMode) return;
        const LAYOUT_VERSION = "9.0";
        const needsMigration =
            !featureOverrides.dashboardVersion || featureOverrides.dashboardVersion !== LAYOUT_VERSION;

        if (!needsMigration && featureOverrides.dashboardLayouts) {
            setLayouts(featureOverrides.dashboardLayouts);
        } else if (!needsMigration && featureOverrides.dashboardLayout) {
            const l = featureOverrides.dashboardLayout;
            setLayouts({ lg: l, md: l, sm: l, xs: l, xxs: l });
        }
    }, [featureOverrides, isEditMode]);

    const finalLayouts = useMemo((): DashboardLayouts => {
        if (!layouts || typeof layouts !== "object") return DEFAULT_LAYOUT;
        const processed: Partial<DashboardLayouts> = {};
        const bps: (keyof DashboardLayouts)[] = ["lg", "md", "sm", "xs", "xxs"];
        bps.forEach((bp) => {
            const current = Array.isArray(layouts[bp]) ? layouts[bp] : DEFAULT_LAYOUT[bp];
            processed[bp] = current.map((item: LayoutItem) => ({
                ...item,
                static: !isEditMode,
            }));
        });
        return processed as DashboardLayouts;
    }, [layouts, isEditMode]);

    const handleSaveLayout = async () => {
        setIsEditMode(false);
        const loadingToast = toast.loading("Guardando tablero...");
        try {
            await users.updateSettings({
                dashboardLayouts: layouts,
                dashboardVersion: "9.0",
            });
            await queryClient.invalidateQueries({ queryKey: queryKeys.me });
            toast.success("Tablero guardado con éxito", { id: loadingToast });
        } catch (error) {
            console.error(error);
            toast.error("Error al guardar tablero", { id: loadingToast });
        }
    };

    const handleCancelLayout = () => {
        if (previousLayouts) setLayouts(previousLayouts);
        setIsEditMode(false);
    };

    const toggleEditMode = () => {
        const p = plan?.toLowerCase();
        if (p !== "pro" && p !== "enterprise" && p !== "super_admin" && p !== "admin") {
            toast.error(
                <div className="flex flex-col gap-2">
                    <span className="font-bold flex items-center gap-2"><Lock className="w-4 h-4" /> Nivel Pro Requerido</span>
                    <span className="text-sm">Personalizar el tablero requiere un plan superior.</span>
                    <a href="/dashboard/billing?apply_plan=PRO" className="bg-foreground text-background px-3 py-1.5 rounded-lg text-center text-xs font-bold mt-1">Mejorar Plan</a>
                </div>,
                { duration: 5000 },
            );
            return;
        }
        setPreviousLayouts(layouts);
        setIsEditMode(true);
    };

    return { isEditMode, finalLayouts, setLayouts, handleSaveLayout, handleCancelLayout, toggleEditMode };
}
