"use client";

import React, { createContext, useContext, useState, ReactNode } from "react";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { useTransition } from "@/components/ui/TransitionOverlay";
import api, { clearClientSession, notifications as notificationsApi } from "@/lib/api";

interface LogoutContextType {
    showLogoutConfirm: () => void;
    isLoggingOut: boolean;
}

const LogoutContext = createContext<LogoutContextType | undefined>(undefined);

export function LogoutProvider({ children }: { children: ReactNode }) {
    const [showModal, setShowModal] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const { navigateWithTransition } = useTransition();

    const handleLogout = async () => {
        setIsLoggingOut(true);
        try {
            if (typeof window !== "undefined" && "serviceWorker" in navigator) {
                const reg = await navigator.serviceWorker.getRegistration("/sw.js");
                if (reg) {
                    const sub = await reg.pushManager.getSubscription();
                    if (sub) {
                        await notificationsApi.unsubscribe(sub.endpoint).catch(() => { });
                        await sub.unsubscribe();
                    }
                }
            }
        } catch {
            // Ignore push cleanup failures
        }

        try {
            await api.post("/auth/logout").catch(() => { });
        } finally {
            clearClientSession();
            if (typeof window !== "undefined") {
                sessionStorage.clear();
            }

            setShowModal(false);
            setIsLoggingOut(false);
            navigateWithTransition("/login");
        }
    };

    return (
        <LogoutContext.Provider value={{ showLogoutConfirm: () => setShowModal(true), isLoggingOut }}>
            {children}
            <ConfirmModal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                onConfirm={handleLogout}
                title="¿Cerrar Sesión?"
                message="Tendrás que volver a ingresar tus credenciales para acceder a tu panel de control."
                confirmText="Cerrar sesión"
                cancelText="Cancelar"
                type="danger"
                icon="logout"
            />
        </LogoutContext.Provider>
    );
}

export function useLogout() {
    const context = useContext(LogoutContext);
    if (context === undefined) {
        throw new Error("useLogout debe ser usado dentro de un LogoutProvider");
    }
    return context;
}
