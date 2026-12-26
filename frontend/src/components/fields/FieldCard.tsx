"use client";

import { Edit2, Trash2 } from "lucide-react";
import FieldMiniMap from "@/components/fields/FieldMiniMap";
import type { Field } from "@/types";

interface FieldCardProps {
    field: Field;
    onEdit: () => void;
    onDelete: () => void;
}

export function FieldCard({
    field,
    onEdit,
    onDelete,
}: FieldCardProps) {
    return (
        <div className="bg-white dark:bg-slate-950/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-200 dark:border-white/5 shadow-sm dark:shadow-none flex flex-col hover:border-accent/50 dark:hover:border-accent/30 transition-colors group relative overflow-hidden">
            {/* Decoración de fondo */}
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-accent/5 rounded-full blur-[50px] group-hover:bg-accent/10 transition-colors pointer-events-none" />

            <div className="flex justify-between items-start mb-4 relative z-10">
                <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">{field.name.toUpperCase()}</h3>
                    <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-accent/10 dark:bg-accent/20 text-accent uppercase tracking-wider">
                            {field.type}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-transparent">
                            {field.surface || 'Sintético'}
                        </span>
                    </div>
                </div>
                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={onEdit} className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-2 bg-slate-50 dark:bg-slate-900/50 rounded-full hover:bg-slate-200 dark:hover:bg-white/10 transition-colors border border-slate-200 dark:border-white/5">
                        <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={onDelete} className="text-slate-500 hover:text-red-500 dark:hover:text-red-400 p-2 bg-slate-50 dark:bg-slate-900/50 rounded-full hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors border border-slate-200 dark:border-white/5">
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* MiniMap Visual Embed */}
            <div className="w-full h-32 my-2 relative z-10 rounded-xl overflow-hidden border border-slate-200 dark:border-white/5 bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-2 group-hover:border-slate-300 dark:group-hover:border-white/10 transition-colors">
                <FieldMiniMap type={field.type} surface={field.surface || 'Sintético'} />
            </div>

            <div className="mt-auto pt-4 border-t border-slate-200 dark:border-white/5 flex justify-between items-end relative z-10">
                <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Precio / hora</p>
                <p className="text-2xl font-black text-slate-900 dark:text-white flex items-start gap-1">
                    <span className="text-sm text-accent mt-1">S/.</span>
                    {field.pricePerHour}
                </p>
            </div>
        </div>
    );
}
