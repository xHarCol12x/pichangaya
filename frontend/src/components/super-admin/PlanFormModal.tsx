"use client";

import React, { useState } from "react";
import { Edit2, Loader2, Plus, Save, X } from "lucide-react";
import api, { getApiErrorMessage } from "@/lib/api";

interface PlanFormModalProps {
    plan?: any;
    onClose: () => void;
    onUpdated: () => void;
}

const PERMISSION_SWITCHES = [
    { key: "canUseAI", label: "Inteligencia Artificial (IA)" },
    { key: "canExportExcel", label: "Reportes Financieros / Excel" },
    { key: "isMultiUser", label: "Staff / Múltiples Usuarios" },
    { key: "hasWhatsAppAlerts", label: "Alertas WhatsApp Automáticas" },
    { key: "hasCustomDomain", label: "Marca Blanca (White-labeling)" },
    { key: "whatsapp_chat", label: "Bot IA (WhatsApp)" },
    { key: "canSendWhatsapp", label: "Contacto Directo WA" },
    { key: "canUsePredictiveAI", label: "Predictiva (IA) Avanzada" },
    { key: "canExportData", label: "Exportar (CSV/Excel) Full" },
    { key: "canViewCalendar", label: "Agenda Gráfica de Calendario" },
    { key: "canSetAdvancedPricing", label: "Precios Dinámicos Avanzados" },
    { key: "canDeleteBookings", label: "Permitir Eliminar Reservas" },
] as const;

export function PlanFormModal({ plan, onClose, onUpdated }: PlanFormModalProps) {
    const isEditing = !!plan;
    const [formData, setFormData] = useState({
        code: plan?.code || "",
        name: plan?.name || "",
        description: plan?.description || "",
        priceMensual: plan?.priceMensual || 0,
        priceAnual: plan?.priceAnual || 0,
        limitVenues: plan?.limitVenues || 1,
        limitFields: plan?.limitFields || 1,
        isActive: plan?.isActive !== undefined ? plan.isActive : true,
        isPopular: plan?.isPopular || false,
        icon: plan?.icon || "Star",
        accent: plan?.accent || "#38bdf8",
        accentLight: plan?.accentLight || "#7dd3fc",
    });

    const [features, setFeatures] = useState<string[]>(plan?.features || []);
    const [permissions, setPermissions] = useState<Record<string, boolean>>(
        plan?.permissions || {
            canUseAI: false,
            canExportExcel: false,
            hasCustomDomain: false,
            hasWhatsAppAlerts: false,
            isMultiUser: false,
            whatsapp_chat: false,
            canSendWhatsapp: false,
            canUsePredictiveAI: false,
            canExportData: false,
            canViewCalendar: false,
            canSetAdvancedPricing: false,
            canDeleteBookings: false,
        },
    );
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const payload = {
                ...formData,
                priceMensual: Number(formData.priceMensual),
                priceAnual: Number(formData.priceAnual),
                limitVenues: Number(formData.limitVenues),
                limitFields: Number(formData.limitFields),
                features: features.filter((f) => f.trim() !== ""),
                permissions,
            };

            if (isEditing) {
                await api.patch(`/plans/${plan.id}`, payload);
            } else {
                await api.post("/plans", payload);
            }
            onUpdated();
        } catch (error: any) {
            console.error(error);
            alert(getApiErrorMessage(error, "Error al guardar el plan"));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl w-full max-w-lg relative z-10 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                <div className="p-6 border-b border-slate-200 dark:border-white/10 flex justify-between items-center bg-slate-100 dark:bg-white/5 shrink-0">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        {isEditing ? <Edit2 className="w-5 h-5 text-accent" /> : <Plus className="w-5 h-5 text-accent" />}
                        {isEditing ? `Editar Plan: ${plan.code}` : "Construir Nuevo Plan"}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 text-slate-400 dark:text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="overflow-y-auto p-6">
                    <form id="edit-plan-form" onSubmit={handleSubmit} className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="col-span-2">
                                <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Nombre Comercial</label>
                                <input
                                    required
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none"
                                />
                            </div>
                            <div className="col-span-2">
                                <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Descripción (Pública)</label>
                                <textarea
                                    required
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none resize-none h-20"
                                />
                            </div>

                            <div>
                                <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Precio Mensual (S/)</label>
                                <input
                                    required
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={formData.priceMensual}
                                    onChange={(e) => setFormData({ ...formData, priceMensual: Number(e.target.value) })}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none font-mono"
                                />
                            </div>
                            <div>
                                <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Precio Anual (S/)</label>
                                <input
                                    required
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={formData.priceAnual}
                                    onChange={(e) => setFormData({ ...formData, priceAnual: Number(e.target.value) })}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none font-mono"
                                />
                            </div>

                            <div>
                                <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Límite Sedes</label>
                                <input
                                    required
                                    type="number"
                                    min="1"
                                    value={formData.limitVenues}
                                    onChange={(e) => setFormData({ ...formData, limitVenues: Number(e.target.value) })}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Límite Canchas</label>
                                <input
                                    required
                                    type="number"
                                    min="1"
                                    value={formData.limitFields}
                                    onChange={(e) => setFormData({ ...formData, limitFields: Number(e.target.value) })}
                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none"
                                />
                            </div>

                            <div className="flex items-center gap-3 col-span-2 pt-2 pb-2">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formData.isActive}
                                        onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                                        className="w-4 h-4 rounded border-white/20 bg-white dark:bg-slate-900 text-accent focus:ring-accent focus:ring-offset-slate-900"
                                    />
                                    <span className="text-sm font-medium text-slate-900 dark:text-white">Plan Activo (Disponible para compra)</span>
                                </label>
                            </div>
                            <div className="flex items-center gap-3 col-span-2 pb-2">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formData.isPopular}
                                        onChange={(e) => setFormData({ ...formData, isPopular: e.target.checked })}
                                        className="w-4 h-4 rounded border-white/20 bg-white dark:bg-slate-900 text-accent focus:ring-accent focus:ring-offset-slate-900"
                                    />
                                    <span className="text-sm font-medium text-slate-900 dark:text-white">Destacar como &quot;Más Popular&quot;</span>
                                </label>
                            </div>

                            {/* MARKETING VISUALS */}
                            <div className="col-span-2 pt-4 border-t border-slate-200 dark:border-white/10 mt-2">
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Diseño Visual de la Tarjeta</h3>
                                <div className="grid grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Icono (Lucide)</label>
                                        <input
                                            type="text"
                                            value={formData.icon}
                                            onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none"
                                            placeholder="Ej. Star, Zap"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Color Oscuro</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="color"
                                                value={formData.accent}
                                                onChange={(e) => setFormData({ ...formData, accent: e.target.value })}
                                                className="w-10 h-10 p-0 border-0 rounded-xl bg-transparent flex-shrink-0"
                                            />
                                            <input
                                                type="text"
                                                value={formData.accent}
                                                onChange={(e) => setFormData({ ...formData, accent: e.target.value })}
                                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none text-xs"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs uppercase tracking-wider text-slate-400 dark:text-slate-500 font-bold mb-1.5">Color Claro</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="color"
                                                value={formData.accentLight}
                                                onChange={(e) => setFormData({ ...formData, accentLight: e.target.value })}
                                                className="w-10 h-10 p-0 border-0 rounded-xl bg-transparent flex-shrink-0"
                                            />
                                            <input
                                                type="text"
                                                value={formData.accentLight}
                                                onChange={(e) => setFormData({ ...formData, accentLight: e.target.value })}
                                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none text-xs"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* FEATURES BUILDER */}
                            <div className="col-span-2 pt-4 border-t border-slate-200 dark:border-white/10 mt-2">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Lista de Beneficios (Viñetas)</h3>
                                    <button
                                        type="button"
                                        onClick={() => setFeatures([...features, ""])}
                                        className="text-xs font-bold text-accent bg-accent/10 hover:bg-accent/20 px-2 py-1 rounded"
                                    >
                                        + Añadir Viñeta
                                    </button>
                                </div>
                                <div className="space-y-2 max-h-40 overflow-y-auto pr-2">
                                    {features.map((feature, i) => (
                                        <div key={i} className="flex gap-2">
                                            <input
                                                type="text"
                                                required
                                                value={feature}
                                                onChange={(e) => {
                                                    const newFeatures = [...features];
                                                    newFeatures[i] = e.target.value;
                                                    setFeatures(newFeatures);
                                                }}
                                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-slate-900 dark:text-white focus:border-accent outline-none text-sm"
                                                placeholder="Ej. Canchas ilimitadas"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setFeatures(features.filter((_, idx) => idx !== i))}
                                                className="p-2 text-red-400 hover:bg-red-400/10 rounded-xl transition-colors"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                    {features.length === 0 && (
                                        <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                                            No hay beneficios agregados. Haz clic en &quot;Añadir Viñeta&quot;.
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* PERMISSIONS */}
                            <div className="col-span-2 pt-4 border-t border-slate-200 dark:border-white/10 mt-2">
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Funciones Perfiladas (Switches)</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    {PERMISSION_SWITCHES.map((sw) => (
                                        <label
                                            key={sw.key}
                                            className="flex items-center gap-2 cursor-pointer bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/5 p-3 rounded-xl"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={Boolean(permissions[sw.key])}
                                                onChange={(e) =>
                                                    setPermissions({ ...permissions, [sw.key]: e.target.checked })
                                                }
                                                className="w-4 h-4 rounded text-accent"
                                            />
                                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{sw.label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </form>
                </div>

                <div className="p-6 border-t border-slate-200 dark:border-white/10 flex justify-end gap-3 shrink-0 bg-slate-50 dark:bg-slate-950">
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
                        form="edit-plan-form"
                        disabled={loading}
                        className="px-5 py-2.5 bg-accent hover:bg-accent/90 text-slate-950 font-bold rounded-xl transition-all flex items-center gap-2 disabled:opacity-50"
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Guardar Cambios
                    </button>
                </div>
            </div>
        </div>
    );
}
