"use client";

import React, { useState } from "react";
import { AlertCircle, Key, Loader2, Plus, Save, X } from "lucide-react";
import api, { getApiErrorMessage } from "@/lib/api";
import type { Tenant } from "./types";

interface CreateTenantModalProps {
    onClose: () => void;
    onCreated: (tenant: Tenant) => void;
}

export function CreateTenantModal({ onClose, onCreated }: CreateTenantModalProps) {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [passwordStr, setPassword] = useState("");
    const [plan, setPlan] = useState("FREE_TRIAL");
    const [subscriptionEndsAt, setSubscriptionEndsAt] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const generatePassword = () => {
        const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
        let pass = "";
        // Multiples of the alphabet only: a plain modulo would favor the first characters
        const limit = 256 - (256 % chars.length);
        while (pass.length < 16) {
            const [byte] = crypto.getRandomValues(new Uint8Array(1));
            if (byte < limit) pass += chars[byte % chars.length];
        }
        setPassword(pass);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError("");

        try {
            const body = {
                name,
                email,
                passwordStr,
                plan,
                subscriptionEndsAt: subscriptionEndsAt ? `${subscriptionEndsAt}T23:59:59-05:00` : null,
            };
            const { data } = await api.post("/users/tenants/manual", body);
            onCreated(data);
        } catch (err: any) {
            console.error("Error creating tenant", err);
            setError(getApiErrorMessage(err, "Ocurrió un error al crear la cuenta"));
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl w-full max-w-lg relative z-10 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="p-6 border-b border-slate-200 dark:border-white/10 flex justify-between items-center bg-slate-100 dark:bg-white/5">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Plus className="w-5 h-5 text-accent" />
                        Crear Cliente Manual
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 text-slate-400 dark:text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSave} className="p-6 space-y-4">
                    {error && (
                        <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-xl text-sm flex gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            {error}
                        </div>
                    )}

                    <div>
                        <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Empresa / Contacto</label>
                        <input
                            required
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Ej. Canchas El Golazo"
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-accent"
                        />
                    </div>

                    <div>
                        <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Correo Electrónico (Login)</label>
                        <input
                            required
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="correo@ejemplo.com"
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-accent"
                        />
                    </div>

                    <div>
                        <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Contraseña Inicial</label>
                        <div className="flex gap-2">
                            <input
                                required
                                minLength={8}
                                type="text"
                                value={passwordStr}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Escribe o genera una..."
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:border-accent font-mono"
                            />
                            <button
                                type="button"
                                onClick={generatePassword}
                                title="Generar Contraseña Segura"
                                className="px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-700 dark:text-slate-300 transition-colors border border-slate-200 dark:border-white/5 disabled:opacity-50"
                            >
                                <Key className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Plan Asignado</label>
                            <select
                                value={plan}
                                onChange={(e) => setPlan(e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                            >
                                <option value="FREE_TRIAL">Prueba Gratuita</option>
                                <option value="BASIC">Plan Básico</option>
                                <option value="PRO">Plan Pro</option>
                                <option value="ENTERPRISE">Plan Enterprise</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Fecha Vencimiento</label>
                            <input
                                type="date"
                                value={subscriptionEndsAt}
                                onChange={(e) => setSubscriptionEndsAt(e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-slate-900 dark:text-white focus:outline-none focus:border-accent text-sm"
                            />
                            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">Opcional. Vacío = Ilimitado.</p>
                        </div>
                    </div>

                    <div className="pt-4 flex justify-end gap-3 mt-2 border-t border-slate-200 dark:border-white/5">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="px-5 py-2.5 text-sm font-semibold text-slate-400 dark:text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white transition-colors disabled:opacity-50"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="px-5 py-2.5 bg-accent hover:bg-accent/90 text-slate-950 font-bold rounded-xl transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            Crear Cliente
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
