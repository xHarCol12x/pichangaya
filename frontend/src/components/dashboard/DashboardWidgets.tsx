"use client";

import { GripVertical, Smartphone } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import type { DashboardLayouts } from "@/types";

const ResponsiveGridLayout = dynamic(
    () => import("react-grid-layout").then((mod: any) => mod.ResponsiveGridLayout),
    { ssr: false },
);

interface DashboardWidgetsProps {
    isEditMode: boolean;
    layouts: DashboardLayouts;
    onLayoutsChange: (layouts: DashboardLayouts) => void;
    kpis: React.ReactNode;
    chart: React.ReactNode;
    insight: React.ReactNode;
    live: React.ReactNode;
    upcoming: React.ReactNode;
}

export function DashboardWidgets({
    isEditMode,
    layouts,
    onLayoutsChange,
    kpis,
    chart,
    insight,
    live,
    upcoming,
}: DashboardWidgetsProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [containerWidth, setContainerWidth] = useState<number>(1200);

    useEffect(() => {
        if (!containerRef.current) return;
        const resizeObserver = new ResizeObserver((entries) => {
            const newWidth = entries[0]?.contentRect?.width;
            if (newWidth && newWidth > 0) {
                setContainerWidth(newWidth);
            }
        });
        resizeObserver.observe(containerRef.current);
        return () => resizeObserver.disconnect();
    }, []);

    return (
        <>
            <div className="flex lg:hidden flex-col gap-6 w-full max-w-full pb-20">
                {!isEditMode ? (
                    <>
                        {kpis}
                        <div className="w-full overflow-hidden">
                            {chart}
                        </div>
                        {insight}
                        {live}
                        {upcoming}
                    </>
                ) : (
                    <div className="py-12 px-6 text-center text-foreground/50 text-sm border-2 border-dashed border-border rounded-[2.5rem] bg-foreground/[0.02]">
                        <Smartphone className="w-10 h-10 mx-auto mb-4 text-accent/40" />
                        <p className="font-bold text-white mb-1">Personalización Restringida</p>
                        <p>Habilitado para PC o Tablet.</p>
                    </div>
                )}
            </div>

            <div className="hidden lg:block">
                <div ref={containerRef} className="w-full max-w-[1400px] mx-auto min-h-[800px]">
                    {/** @ts-expect-error ResponsiveGridLayout has some type issues with current version */}
                    <ResponsiveGridLayout
                        key={isEditMode ? "editing" : "view"}
                        width={containerWidth || 1200}
                        className={`layout ${isEditMode ? "is-editing" : ""}`}
                        layouts={layouts}
                        breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
                        cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
                        rowHeight={30}
                        isDraggable={isEditMode}
                        isResizable={isEditMode}
                        onLayoutChange={(_curr: unknown, all: DashboardLayouts) => {
                            if (isEditMode) onLayoutsChange(all);
                        }}
                        margin={[16, 16]}
                        containerPadding={[0, 0]}
                        useCSSTransforms={true}
                    >
                        <div key="kpis" className={isEditMode ? "cursor-move glass-hover group" : ""}>
                            {isEditMode && <div className="drag-handle"><GripVertical className="w-4 h-4" /></div>}
                            {kpis}
                        </div>
                        <div key="live" className={isEditMode ? "cursor-move glass-hover group" : ""}>
                            {isEditMode && <div className="drag-handle"><GripVertical className="w-4 h-4" /></div>}
                            {live}
                        </div>
                        <div key="upcoming" className={isEditMode ? "cursor-move glass-hover group" : ""}>
                            {isEditMode && <div className="drag-handle"><GripVertical className="w-4 h-4" /></div>}
                            {upcoming}
                        </div>
                        <div key="chart" className={isEditMode ? "cursor-move glass-hover group" : ""}>
                            {isEditMode && <div className="drag-handle"><GripVertical className="w-4 h-4" /></div>}
                            {chart}
                        </div>
                        <div key="ai" className={isEditMode ? "cursor-move glass-hover group" : ""}>
                            {isEditMode && <div className="drag-handle"><GripVertical className="w-4 h-4" /></div>}
                            {insight}
                        </div>
                    </ResponsiveGridLayout>
                </div>
            </div>
        </>
    );
}
