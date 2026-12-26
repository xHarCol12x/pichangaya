"use client";

import React, { useState } from "react";
import { AlertCircle, Calendar, Loader2, Save, X } from "lucide-react";
import api, { getApiErrorMessage } from "@/lib/api";
import type { Tenant } from "./types";

interface TenantEditModalProps {
    tenant: Tenant;
    onClose: () => void;
    onSaved: (data: any) => void;
}

export function TenantEditModal({ tenant, onClose, onSaved }: TenantEditModalProps) {
    const [plan, setPlan] = useState(tenant.plan);
    const [isActive, setIsActive] = useState(tenant.isActive);
    const [addDays, setAddDays] = useState<number | "">("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError("");

        try {
            const body: any = { plan, isActive };
            if (addDays && Number(addDays) > 0) {
                body.extendDays = Number(addDays);
            }
            const { data } = await api.patch(`/users/tenants/${tenant.id}/subscription`, body);
            onSaved(data);
        } catch (err: any) {
            console.error("Error saving tenant", err);
            setError(getApiErrorMessage(err, "Ocurrió un error al actualizar el cliente"));
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl w-full max-w-lg relative z-10 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="p-6 border-b border-slate-200 dark:border-white/10 flex justify-between items-center bg-slate-100 dark:bg-white/5">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">Editar Suscripción</h2>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 dark:text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSave}>
                    <div className="p-6 space-y-6">
                        <div className="bg-slate-50/50 dark:bg-slate-950/50 p-4 rounded-xl border border-slate-200 dark:border-white/5 flex flex-col items-center text-center">
                            <span className="text-lg font-bold text-slate-900 dark:text-white">{tenant.name || tenant.email}</span>
                            <span className="text-xs text-slate-400 dark:text-slate-500 dark:text-slate-400">ID: {tenant.id}</span>
                        </div>

                        {error && (
                            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 rounded-xl text-sm flex gap-2">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                {error}
                            </div>
                        )}

                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-2">Plan Actual</label>
                                <select
                                    value={plan}
                                    onChange={(e) => setPlan(e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-3 px-4 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                                >
                                    <option value="FREE_TRIAL">Prueba Gratuita</option>
                                    <option value="BASIC">Plan Básico</option>
                                    <option value="PRO">Plan Pro</option>
                                    <option value="ENTERPRISE">Plan Enterprise</option>
                                </select>
                            </div>

                            <div
                                className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl cursor-pointer"
                                onClick={() => setIsActive(!isActive)}
                            >
                                <div>
                                    <p className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                                        Estado de la cuenta
                                        {isActive && tenant.subscriptionEndsAt && new Date(tenant.subscriptionEndsAt) <= new Date() && (
                                            <span className="text-[10px] bg-red-500/20 text-red-400 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                                Expirado
                                            </span>
                                        )}
                                    </p>
                                    <p className="text-xs text-slate-400 dark:text-slate-500 dark:text-slate-400 mt-1">
                                        {isActive
                                            ? tenant.subscriptionEndsAt && new Date(tenant.subscriptionEndsAt) <= new Date()
                                                ? "El flag está activo, pero al figurar como expirado no tendrá acceso."
                                                : "La cuenta está activa visualizando canchas."
                                            : "Cuenta suspendida, sin acceso."}
                                    </p>
                                </div>
                                <div className={`w-11 h-6 rounded-full flex items-center p-1 transition-colors duration-300 ${isActive ? "bg-green-500" : "bg-slate-700"}`}>
                                    <div className={`w-4 h-4 rounded-full bg-white shadow-sm transform transition-transform duration-300 ${isActive ? "translate-x-5" : "translate-x-0"}`} />
                                </div>
                            </div>

                            <div className="p-4 bg-accent/5 border border-accent/20 rounded-xl">
                                <label className="block border-b border-accent/10 pb-2 mb-3">
                                    <p className="text-xs uppercase tracking-wider text-accent font-bold">Extender Suscripción</p>
                                    <p className="text-xs text-slate-400 dark:text-slate-500 dark:text-slate-400 mt-1">Añade días extra al vencimiento actual de forma manual.</p>
                                </label>
                                <div className="flex gap-3">
                                    <div className="relative flex-1">
                                        <Calendar className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                                        <input
                                            type="number"
                                            min="1"
                                            value={addDays}
                                            onChange={(e) => setAddDays(e.target.value ? Number(e.target.value) : "")}
                                            placeholder="Ej. +30"
                                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 pl-10 pr-4 text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                                        />
                                    </div>
                                    <div className="flex items-center text-sm text-slate-400 dark:text-slate-500 dark:text-slate-400 shrink-0">
                                        días extra
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-white/10 flex justify-end gap-3 rounded-b-3xl">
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
                            Guardar Cambios
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
