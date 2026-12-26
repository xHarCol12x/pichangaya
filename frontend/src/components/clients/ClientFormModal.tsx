"use client";

import { Users, Loader2, Phone, Mail, X, MessageSquare, AlertCircle, User } from "lucide-react";
import { ClientAvatar } from "@/components/clients/ClientAvatar";

export interface ClientForm {
    name: string;
    phone: string;
    email: string;
    notes: string;
}

interface ClientFormModalProps {
    form: ClientForm;
    setForm: (form: ClientForm) => void;
    isEditing: boolean;
    isSubmitting: boolean;
    saveError: string | null;
    onSubmit: (e: React.FormEvent) => void;
    onClose: () => void;
}

export function ClientFormModal({
    form,
    setForm,
    isEditing,
    isSubmitting,
    saveError,
    onSubmit,
    onClose,
}: ClientFormModalProps) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md"
                onClick={onClose}
            />
            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-[2rem] w-full max-w-lg relative z-10 shadow-2xl animate-in fade-in zoom-in-95 duration-300 overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-900/60 px-8 py-6 border-b border-slate-200 dark:border-white/5 flex items-center gap-4">
                    <ClientAvatar name={form.name || "?"} size="sm" />
                    <div className="flex-1 min-w-0">
                        <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                            {isEditing ? "Editar Cliente" : "Nuevo Cliente"}
                        </h2>
                        <p className="text-slate-500 text-xs mt-0.5 truncate">
                            {form.name || "Completa el nombre del cliente"}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={onSubmit} className="p-8 space-y-5">
                    <div>
                        <label className="block text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">
                            Nombre Completo <span className="text-accent">*</span>
                        </label>
                        <div className="relative">
                            <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                            <input
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                                placeholder="Ej. Juan Pérez López"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">
                            Teléfono / Celular <span className="text-accent">*</span>
                        </label>
                        <div className="relative">
                            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                            <input
                                required
                                value={form.phone}
                                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all font-mono"
                                placeholder="999 123 456"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">
                            Email <span className="text-slate-400 dark:text-slate-600 font-medium normal-case tracking-normal text-[10px]">(opcional)</span>
                        </label>
                        <div className="relative">
                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                            <input
                                type="email"
                                value={form.email}
                                onChange={(e) => setForm({ ...form, email: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
                                placeholder="ejemplo@correo.com"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">
                            Notas <span className="text-slate-400 dark:text-slate-600 font-medium normal-case tracking-normal text-[10px]">(opcional)</span>
                        </label>
                        <div className="relative">
                            <MessageSquare className="absolute left-4 top-4 w-4 h-4 text-slate-400 dark:text-slate-500" />
                            <textarea
                                value={form.notes}
                                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                                rows={3}
                                className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 rounded-xl pl-11 pr-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all resize-none text-sm"
                                placeholder="Preferencias, alergias, observaciones..."
                            />
                        </div>
                    </div>

                    {saveError && (
                        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 flex items-center gap-2 text-red-600 dark:text-red-400 text-sm">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{saveError}</span>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-accent text-slate-950 py-4 rounded-xl font-black text-base hover:bg-accent/90 transition-all flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 shadow-[0_0_20px_rgba(56,189,248,0.2)] mt-2"
                    >
                        {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Users className="w-5 h-5" />}
                        {isEditing ? "Guardar Cambios" : "Registrar Cliente"}
                    </button>
                </form>
            </div>
        </div>
    );
}
