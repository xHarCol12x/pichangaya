"use client";

import React, { useState } from "react";
import { Loader2, Save } from "lucide-react";
import api from "@/lib/api";
import type { Tenant } from "./types";

interface PermissionsModalProps {
    tenant: Tenant;
    plansData: any[];
    onClose: () => void;
    onSaved: (tenantId: string, featureOverrides: Record<string, any>) => void;
}

const PERMISSION_OPTIONS = [
    {
        key: "canDeleteBookings",
        title: "Permitir Eliminar Reservas",
        description: "Habilita el botón de cancelar reservas incluso si pertenece a un plan Básico o Trial.",
    },
    {
        key: "whatsapp_chat",
        title: "Bot de WhatsApp Integrado (IA)",
        description: "Activa el widget del bot de inteligencia artificial conectado a n8n en su Tenant público.",
    },
    {
        key: "canSendWhatsapp",
        title: "📱 Chat Directo (Botón WhatsApp)",
        description: "Permite usar los botones de contacto directo por WhatsApp en el Directorio y Modales.",
    },
    {
        key: "canUsePredictiveAI",
        title: "🤖 Analítica Predictiva (IA)",
        description: "Habilita la tarjeta de \"Insight Predictivo\" de demanda algorítmica y proyecciones.",
    },
    {
        key: "canExportData",
        title: "📊 Exportación de Datos (CSV)",
        description: "Permite descargar la base de datos de Clientes y Reportes a formato Excel/CSV.",
    },
    {
        key: "canViewCalendar",
        title: "📆 Agenda Gráfica de Calendario",
        description: "Acceso a la nueva vista de calendario visual e interactivo para organizar reservas.",
    },
    {
        key: "canSetAdvancedPricing",
        title: "💰 Precios Dinámicos Avanzados",
        description: "Habilita la configuración de tarifas segmentadas y mandatos de % de adelanto obligatorio.",
    },
];

export function PermissionsModal({
    tenant,
    plansData,
    onClose,
    onSaved,
}: PermissionsModalProps) {
    const [tempOverrides, setTempOverrides] = useState<Record<string, any>>(() => {
        if (typeof tenant.featureOverrides === "string") {
            try {
                return JSON.parse(tenant.featureOverrides || "{}");
            } catch {
                return {};
            }
        }
        return tenant.featureOverrides || {};
    });
    const [loading, setLoading] = useState(false);

    const tenantPlan = plansData.find((p) => p.code === tenant.plan);
    const basePerms =
        typeof tenantPlan?.permissions === "string"
            ? (() => {
                  try {
                      return JSON.parse(tenantPlan.permissions || "{}");
                  } catch {
                      return {};
                  }
              })()
            : tenantPlan?.permissions || {};

    const getValue = (key: string) =>
        typeof tempOverrides[key] !== "undefined" ? Boolean(tempOverrides[key]) : Boolean(basePerms[key]);

    const setValue = (key: string, checked: boolean) =>
        setTempOverrides((prev) => ({ ...prev, [key]: checked }));

    const handleSave = async () => {
        setLoading(true);
        try {
            await api.patch(`/users/tenants/${tenant.id}/subscription`, {
                featureOverrides: tempOverrides,
            });
            onSaved(tenant.id, tempOverrides);
        } catch (e) {
            console.error(e);
            alert("Error al actualizar permisos especiales");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={onClose} />
            <div className="relative bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-white/10 w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                <div className="p-6 md:p-8">
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-2">Permisos Especiales</h2>
                    <p className="text-slate-500 text-sm mb-6">
                        Ajusta los módulos disponibles para <strong className="text-accent">{tenant.name}</strong>. Estos valores sobrescriben los atributos por defecto de su plan actual.
                    </p>

                    <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
                        {PERMISSION_OPTIONS.map((opt) => (
                            <label
                                key={opt.key}
                                className="flex items-start justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-white/5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                                <div className="pr-4">
                                    <p className="text-sm font-bold text-slate-900 dark:text-white mb-1">{opt.title}</p>
                                    <p className="text-xs text-slate-500">{opt.description}</p>
                                </div>
                                <div className="relative inline-flex items-center cursor-pointer mt-1 shrink-0">
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={getValue(opt.key)}
                                        onChange={(e) => setValue(opt.key, e.target.checked)}
                                    />
                                    <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 dark:after:border-slate-600 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent" />
                                </div>
                            </label>
                        ))}
                    </div>

                    <div className="mt-8 flex gap-3">
                        <button
                            onClick={onClose}
                            className="flex-1 py-3 text-slate-600 dark:text-slate-400 font-bold bg-slate-100 dark:text-slate-300/80 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-colors text-sm"
                        >
                            Cancelar
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={loading}
                            className="flex-1 bg-accent text-slate-950 py-3 rounded-xl font-black flex items-center justify-center gap-2 hover:bg-accent/90 transition-all text-sm disabled:opacity-50"
                        >
                            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            Guardar Reglas
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
