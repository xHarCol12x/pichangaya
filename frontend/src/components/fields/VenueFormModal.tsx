"use client";

import { MapPin, Loader2, X, Navigation } from "lucide-react";

export interface VenueForm {
    name: string;
    address: string;
}

interface VenueFormModalProps {
    form: VenueForm;
    setForm: (form: VenueForm) => void;
    isFirstVenue: boolean;
    isSubmitting: boolean;
    onSubmit: (e: React.FormEvent) => void;
    onClose: () => void;
}

export function VenueFormModal({
    form,
    setForm,
    isFirstVenue,
    isSubmitting,
    onSubmit,
    onClose,
}: VenueFormModalProps) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-white/80 dark:bg-slate-950/90 backdrop-blur-md" onClick={onClose} />
            <div className="bg-white dark:bg-slate-950 backdrop-blur-xl border border-slate-200 dark:border-white/5 rounded-[2rem] p-8 w-full max-w-lg relative z-10 shadow-2xl animate-in fade-in zoom-in-95 duration-300">

                {!isFirstVenue && (
                    <button onClick={onClose} className="absolute top-6 right-6 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors bg-slate-100 dark:bg-white/5 p-2 rounded-full hover:bg-slate-200 dark:hover:bg-white/10">
                        <X className="w-5 h-5" />
                    </button>
                )}

                <div className="w-16 h-16 bg-accent/10 dark:bg-accent/20 rounded-2xl flex items-center justify-center mb-6 border border-accent/20 shadow-[0_0_30px_rgba(56,189,248,0.15)]">
                    <MapPin className="w-8 h-8 text-accent" />
                </div>

                <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2 tracking-tight">
                    {isFirstVenue ? "Crea tu Primera Sede" : "Añadir Nueva Sede"}
                </h2>
                <p className="text-slate-500 dark:text-slate-400 mb-8 leading-relaxed">
                    {isFirstVenue
                        ? "Para empezar a operar en PichangaLibre, necesitamos los datos básicos de tu complejo deportivo principal."
                        : "Expande tu negocio registrando una nueva sucursal deportiva en la plataforma."}
                </p>

                <form onSubmit={onSubmit} className="space-y-5">
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Nombre del Complejo</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <MapPin className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                            </div>
                            <input
                                required
                                type="text"
                                value={form.name}
                                onChange={e => setForm({ ...form, name: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                                placeholder="Ej. Complejo Deportivo Doña Luz"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Dirección Física</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <Navigation className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                            </div>
                            <input
                                required
                                type="text"
                                value={form.address}
                                onChange={e => setForm({ ...form, address: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                                placeholder="Av. Principal 123, Ciudad"
                            />
                        </div>
                    </div>
                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-accent text-slate-950 py-4 rounded-xl font-bold text-lg hover:bg-accent/90 transition-all flex items-center justify-center gap-2 mt-8 hover:scale-[1.02] active:scale-95 shadow-[0_0_20px_rgba(56,189,248,0.2)]"
                    >
                        {isSubmitting && <Loader2 className="w-5 h-5 animate-spin" />}
                        {isFirstVenue ? "Comenzar en PichangaLibre" : "Guardar Sede"}
                    </button>
                </form>
            </div>
        </div>
    );
}
