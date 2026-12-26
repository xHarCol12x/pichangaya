"use client";

import type { usePushNotifications } from "@/hooks/usePushNotifications";

interface NotificationsTabProps {
    emailEnabled: boolean;
    onToggleEmail: () => void;
    push: ReturnType<typeof usePushNotifications>;
}

export function NotificationsTab({
    emailEnabled,
    onToggleEmail,
    push,
}: NotificationsTabProps) {
    const { isConfigured, pushPermission, pushEnabled, pushLoading, pushMsg, handleEnablePush, handleDisablePush } = push;

    return (
        <div className="bg-white dark:bg-slate-900/50 backdrop-blur-xl border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Preferencias de Alertas</h2>

            <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/5">
                <div>
                    <h3 className="font-medium text-slate-900 dark:text-white">Correos de Plataforma</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Resúmenes, noticias y avisos de expiración en tu correo.</p>
                </div>
                <button
                    onClick={onToggleEmail}
                    className={`relative w-12 h-6 rounded-full transition-colors ${emailEnabled ? "bg-accent" : "bg-slate-300 dark:bg-slate-600"}`}
                >
                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${emailEnabled ? "translate-x-7" : "translate-x-1"}`} />
                </button>
            </div>

            {isConfigured && (
                <div className="p-4 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-200 dark:border-white/5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                                🔔 Notificaciones Emergentes (Push)
                                {pushEnabled && <span className="text-[10px] font-bold bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded-full">ACTIVO</span>}
                            </h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                                Recibe alertas del sistema en Windows aunque tengas la pestaña cerrada.
                            </p>
                        </div>
                        {pushPermission !== "unsupported" && (
                            <button
                                onClick={pushEnabled ? handleDisablePush : handleEnablePush}
                                disabled={pushLoading || pushPermission === "denied"}
                                className={`relative w-12 h-6 rounded-full transition-colors disabled:opacity-40 ${
                                    pushEnabled ? "bg-accent" : "bg-slate-300 dark:bg-slate-600"
                                }`}
                            >
                                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${pushEnabled ? "translate-x-7" : "translate-x-1"}`} />
                            </button>
                        )}
                    </div>
                    {pushPermission === "denied" && (
                        <p className="text-xs text-red-400 mt-2">
                            🚫 Bloqueado por el navegador. Ve a la barra de dirección → 🔒 → Notificaciones → Permitir, luego recarga.
                        </p>
                    )}
                    {pushMsg && (
                        <p className={`text-xs mt-2 ${pushMsg.startsWith("✅") ? "text-emerald-400" : "text-slate-400"}`}>{pushMsg}</p>
                    )}
                </div>
            )}
        </div>
    );
}
