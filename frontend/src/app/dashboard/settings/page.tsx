"use client";

import React, { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { useQueryClient } from "@tanstack/react-query";
import { users } from "@/lib/api";
import { queryKeys, useCurrentUser, type CurrentUser } from "@/hooks/useQueries";
import { User, Bell, Lock, Palette, Loader2, Save } from "lucide-react";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { AppearanceTab } from "@/components/settings/AppearanceTab";
import { NotificationsTab } from "@/components/settings/NotificationsTab";
import { SecurityTab } from "@/components/settings/SecurityTab";

export default function SettingsPage() {
    const { setTheme, resolvedTheme } = useTheme();
    const queryClient = useQueryClient();
    const { data: currentUser, isLoading } = useCurrentUser();
    const [activeTab, setActiveTab] = useState("profile");

    const [isSaving, setIsSaving] = useState(false);
    const [profile, setProfile] = useState({ name: "", email: "", plan: "", role: "" });
    const [notifications, setNotifications] = useState(true);
    const push = usePushNotifications();

    useEffect(() => {
        if (!currentUser) return;
        setProfile({
            name: currentUser.name || "",
            email: currentUser.email || "",
            plan: currentUser.plan || "Gratuito",
            role: currentUser.role || "USER",
        });
        setNotifications(currentUser.emailNotifications ?? true);
    }, [currentUser]);

    const handleSaveProfile = async () => {
        setIsSaving(true);
        try {
            await users.updateSettings({ name: profile.name });
            queryClient.setQueryData<CurrentUser | undefined>(queryKeys.me, (prev) =>
                prev ? { ...prev, name: profile.name } : prev,
            );
            const stored = localStorage.getItem("fieldiq_user");
            if (stored) {
                const parsed = JSON.parse(stored);
                localStorage.setItem("fieldiq_user", JSON.stringify({ ...parsed, name: profile.name }));
            }
            alert("Perfil guardado");
        } catch (e) {
            console.error(e);
            alert("Error al guardar perfil");
        } finally {
            setIsSaving(false);
        }
    };

    const handleThemeChange = async (newVal: string) => {
        setTheme(newVal);
        try {
            await users.updateSettings({ themePreference: newVal });
            queryClient.setQueryData<CurrentUser | undefined>(queryKeys.me, (prev) =>
                prev ? { ...prev, themePreference: newVal } : prev,
            );
            const stored = localStorage.getItem("fieldiq_user");
            if (stored) {
                const parsed = JSON.parse(stored);
                localStorage.setItem("fieldiq_user", JSON.stringify({ ...parsed, themePreference: newVal }));
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleToggleNotifications = async () => {
        const newVal = !notifications;
        setNotifications(newVal);
        try {
            await users.updateSettings({ emailNotifications: newVal });
            queryClient.setQueryData<CurrentUser | undefined>(queryKeys.me, (prev) =>
                prev ? { ...prev, emailNotifications: newVal } : prev,
            );
        } catch (e) {
            console.error(e);
            setNotifications(!newVal);
        }
    };

    const tabs = [
        { id: "profile", label: "Mi Perfil", icon: User },
        { id: "appearance", label: "Apariencia", icon: Palette },
        ...(profile.role !== "SUPER_ADMIN" ? [{ id: "notifications", label: "Notificaciones", icon: Bell }] : []),
        { id: "security", label: "Seguridad", icon: Lock },
    ];

    if (isLoading) {
        return (
            <div className="flex h-full items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-accent" />
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div>
                <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">Configuración</h1>
                <p className="text-slate-500 dark:text-slate-400">Gestiona tus preferencias, perfil y seguridad de la cuenta.</p>
            </div>

            <div className="flex flex-col md:flex-row gap-8">
                {/* Menú Lateral de Tabs */}
                <div className="w-full md:w-64 shrink-0 space-y-1">
                    {tabs.map((tab) => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${
                                    isActive
                                        ? "bg-accent text-accent-foreground shadow-md"
                                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                                }`}
                            >
                                <Icon className="w-5 h-5" />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                {/* Contenido Dinámico */}
                <div className="flex-1 min-w-0">
                    {/* PROFILE TAB */}
                    {activeTab === "profile" && (
                        <div className="bg-white dark:bg-slate-900/50 backdrop-blur-xl border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Información Personal</h2>

                            <div className="space-y-6">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Nombre Completo</label>
                                    <input
                                        type="text"
                                        value={profile.name}
                                        onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                                        className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-accent/50 outline-none transition-all"
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Correo Electrónico</label>
                                    <input
                                        type="email"
                                        value={profile.email}
                                        disabled
                                        className="w-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-500 dark:text-slate-500 cursor-not-allowed"
                                    />
                                </div>

                                {profile.role !== "SUPER_ADMIN" && (
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Plan Actual</label>
                                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-medium text-sm">
                                            Plan {profile.plan}
                                        </div>
                                    </div>
                                )}

                                <div className="pt-4 flex justify-end">
                                    <button
                                        onClick={handleSaveProfile}
                                        disabled={isSaving}
                                        className="bg-accent text-accent-foreground px-6 py-2.5 rounded-xl font-bold flex items-center gap-2 hover:bg-accent/90 transition-all disabled:opacity-50"
                                    >
                                        {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                                        Guardar Cambios
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* APPEARANCE TAB */}
                    {activeTab === "appearance" && <AppearanceTab theme={resolvedTheme} onChange={handleThemeChange} />}

                    {/* NOTIFICATIONS TAB */}
                    {activeTab === "notifications" && <NotificationsTab emailEnabled={notifications} onToggleEmail={handleToggleNotifications} push={push} />}

                    {/* SECURITY TAB */}
                    {activeTab === "security" && <SecurityTab />}
                </div>
            </div>
        </div>
    );
}
