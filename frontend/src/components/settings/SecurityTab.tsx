"use client";

import React, { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { users } from "@/lib/api";

export function SecurityTab() {
    const [isSaving, setIsSaving] = useState(false);
    const [passwords, setPasswords] = useState({ current: "", newPass: "", confirm: "" });
    const [passMsg, setPassMsg] = useState({ type: "", text: "" });

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setPassMsg({ type: "", text: "" });

        if (passwords.newPass !== passwords.confirm) {
            setPassMsg({ type: "error", text: "Las contraseñas no coinciden" });
            return;
        }

        setIsSaving(true);
        try {
            await users.changePassword({
                currentPassword: passwords.current,
                newPassword: passwords.newPass,
            });
            setPassMsg({ type: "success", text: "Contraseña actualizada correctamente" });
            setPasswords({ current: "", newPass: "", confirm: "" });
        } catch (err: any) {
            setPassMsg({ type: "error", text: err.response?.data?.message || "Error al cambiar contraseña" });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="bg-white dark:bg-slate-900/50 backdrop-blur-xl border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Cambiar Contraseña</h2>

            <form onSubmit={handleChangePassword} className="space-y-6">
                {passMsg.text && (
                    <div className={`p-4 rounded-xl text-sm font-medium ${passMsg.type === "error" ? "bg-red-500/10 text-red-500" : "bg-emerald-500/10 text-emerald-500"}`}>
                        {passMsg.text}
                    </div>
                )}

                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Contraseña Actual</label>
                    <input
                        type="password"
                        required
                        value={passwords.current}
                        onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-accent/50 outline-none transition-all"
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Nueva Contraseña</label>
                    <input
                        type="password"
                        required
                        value={passwords.newPass}
                        onChange={(e) => setPasswords({ ...passwords, newPass: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-accent/50 outline-none transition-all"
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Confirmar Nueva Contraseña</label>
                    <input
                        type="password"
                        required
                        value={passwords.confirm}
                        onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-accent/50 outline-none transition-all"
                    />
                </div>

                <div className="pt-4 flex justify-end">
                    <button
                        type="submit"
                        disabled={isSaving}
                        className="bg-accent text-accent-foreground px-6 py-2.5 rounded-xl font-bold flex items-center gap-2 hover:bg-accent/90 transition-all disabled:opacity-50"
                    >
                        {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                        Actualizar Contraseña
                    </button>
                </div>
            </form>
        </div>
    );
}
