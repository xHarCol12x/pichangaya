"use client";

import { MapPin, Loader2, AlertCircle, Lock, X, TrendingUp } from "lucide-react";
import FieldMiniMap from "@/components/fields/FieldMiniMap";
import CustomSelect from "@/components/ui/CustomSelect";

export interface FieldForm {
    name: string;
    type: string;
    surface: string;
    pricePerHour: number;
}

interface FieldFormModalProps {
    form: FieldForm;
    setForm: (form: FieldForm) => void;
    isEditing: boolean;
    isSubmitting: boolean;
    saveError: string | null;
    canSetAdvancedPricing: boolean;
    onSubmit: (e: React.FormEvent) => void;
    onClose: () => void;
}

export function FieldFormModal({
    form,
    setForm,
    isEditing,
    isSubmitting,
    saveError,
    canSetAdvancedPricing,
    onSubmit,
    onClose,
}: FieldFormModalProps) {
    return (
        <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-0 md:p-4">
            <div className="absolute inset-0 bg-white/80 dark:bg-slate-950/90 backdrop-blur-md" onClick={onClose} />

            <div className="bg-white dark:bg-slate-950 border-0 md:border border-slate-200 dark:border-white/10 rounded-none md:rounded-[2rem] w-full max-w-4xl relative z-10 shadow-2xl flex flex-col md:flex-row overflow-hidden animate-in fade-in slide-in-from-bottom-4 md:zoom-in-95 duration-300 max-h-screen md:max-h-[90vh]">
                {/* Botón de cerrar */}
                <button onClick={onClose} className="absolute top-4 right-4 z-20 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors bg-slate-100 dark:bg-white/5 p-2 rounded-full hover:bg-slate-200 dark:hover:bg-white/10">
                    <X className="w-5 h-5" />
                </button>

                {/* Columna Izquierda - Minimapa (solo desktop) */}
                <div className="hidden md:flex w-full md:w-1/2 bg-slate-50 dark:bg-slate-950/50 p-8 border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/5 flex-col justify-center">
                    <div className="mb-6 flex justify-between items-end">
                        <div>
                            <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{form.name || "Cancha Preview"}</h3>
                            <div className="flex items-center gap-2 mt-2">
                                <span className="text-xs font-bold px-2 py-1 rounded bg-accent/10 dark:bg-accent/20 text-accent uppercase tracking-wider">{form.type}</span>
                                <span className="text-xs font-semibold px-2 py-1 rounded bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-transparent">{form.surface}</span>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest leading-none">Precio</p>
                            <p className="text-2xl font-black text-slate-900 dark:text-white leading-none mt-1">S/ {form.pricePerHour}</p>
                        </div>
                    </div>

                    <div className="w-full flex-1 min-h-[250px] flex items-center justify-center transition-all duration-500">
                        <FieldMiniMap type={form.type} surface={form.surface} />
                    </div>

                    <p className="text-center text-xs text-slate-500 mt-6 hidden md:block">
                        El mapa táctico es referencial y se ajusta automáticamente según el tipo y tamaño seleccionado.
                    </p>
                </div>

                {/* Columna Derecha - Formulario */}
                <div className="w-full md:w-1/2 p-5 md:p-8 flex flex-col justify-center bg-transparent overflow-y-auto max-h-screen md:max-h-[90vh]">
                    <h2 className="text-2xl font-bold mb-6 text-slate-900 dark:text-white tracking-tight">
                        {isEditing ? "Ajustes de la Cancha" : "Configurar Nueva Cancha"}
                    </h2>
                    <form onSubmit={onSubmit} className="space-y-5">
                        <div>
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Nombre o Número</label>
                            <input
                                required
                                type="text"
                                value={form.name}
                                onChange={e => setForm({ ...form, name: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                                placeholder="Ej. Cancha Principal"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="z-20">
                                <CustomSelect
                                    label="Deporte / Tamaño"
                                    value={form.type}
                                    options={["Fútbol 5", "Fútbol 7", "Fútbol 11", "Vóley", "Básquet", "Tenis", "Pádel"]}
                                    onChange={val => setForm({ ...form, type: val })}
                                />
                            </div>
                            <div className="z-20">
                                <CustomSelect
                                    label="Superficie"
                                    value={form.surface}
                                    options={["Sintético", "Césped Natural", "Losa / Cemento", "Arena", "Parquet"]}
                                    onChange={val => setForm({ ...form, surface: val })}
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Tarifa Base (S/ hora)</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <span className="text-slate-500 font-bold">S/.</span>
                                </div>
                                <input
                                    required
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={form.pricePerHour}
                                    onChange={e => setForm({ ...form, pricePerHour: parseFloat(e.target.value) || 0 })}
                                    className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 rounded-xl pl-10 pr-4 py-3.5 text-slate-900 dark:text-white focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all font-mono text-lg"
                                    placeholder="0.00"
                                />
                            </div>
                        </div>

                        {/* Advanced Pricing Hook */}
                        <div className="mt-4 p-4 border border-slate-200 dark:border-white/5 bg-slate-50/50 dark:bg-slate-900/50 rounded-2xl relative overflow-hidden group">
                            <div className="flex items-center justify-between mb-2 relative z-10">
                                <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-md bg-accent/20 flex items-center justify-center">
                                        <TrendingUp className="w-3.5 h-3.5 text-accent" />
                                    </div>
                                    <span className="text-sm font-bold text-slate-900 dark:text-white">Precios Diferenciados</span>
                                </div>
                                <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">Add-On</div>
                            </div>
                            <p className="text-xs text-slate-500 mb-3 relative z-10">Configura tarifas distintas por hora pico, fines de semana o eventos.</p>

                            {canSetAdvancedPricing ? (
                                <button type="button" className="text-xs font-bold bg-accent hover:bg-accent/80 text-slate-950 px-3 py-1.5 rounded-lg w-full transition-colors">Configurar Variables</button>
                            ) : (
                                <button type="button" disabled className="text-xs font-bold bg-slate-200 dark:bg-white/10 text-slate-400 dark:text-slate-500 px-3 py-1.5 rounded-lg w-full flex justify-center items-center gap-2 cursor-not-allowed transition-all">
                                    <Lock className="w-3 h-3" /> Bloqueado en Plan Actual
                                </button>
                            )}
                        </div>

                        {saveError && (
                            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 flex items-center gap-2 text-red-600 dark:text-red-400 text-sm">
                                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                                <span>{saveError}</span>
                            </div>
                        )}

                        <div className="pt-4 mt-6 border-t border-slate-200 dark:border-white/5">
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="w-full bg-accent text-slate-950 py-4 rounded-xl font-bold text-lg hover:bg-accent/90 transition-all flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 shadow-[0_0_20px_rgba(56,189,248,0.2)]"
                            >
                                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <MapPin className="w-5 h-5 flex-shrink-0" />}
                                {isEditing ? "Actualizar Cancha" : "Registrar Cancha"}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
