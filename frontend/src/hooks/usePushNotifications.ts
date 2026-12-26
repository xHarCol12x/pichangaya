"use client";

import { useEffect, useState } from "react";
import { notifications as notificationsApi } from "@/lib/api";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

function urlBase64ToUint8Array(base64String: string) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

/** Browser push: permission, subscription and the message to show about them. */
export function usePushNotifications() {
    const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("default");
    const [pushEnabled, setPushEnabled] = useState(false);
    const [pushLoading, setPushLoading] = useState(false);
    const [pushMsg, setPushMsg] = useState("");

    useEffect(() => {
        if (typeof window !== "undefined" && "Notification" in window) {
            setPushPermission(Notification.permission);
            if (Notification.permission === "granted") setPushEnabled(true);
        } else if (typeof window !== "undefined") {
            setPushPermission("unsupported");
        }
    }, []);

    const handleEnablePush = async () => {
        if (!VAPID_PUBLIC_KEY || pushLoading) return;
        setPushLoading(true);
        setPushMsg("");
        try {
            if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
                setPushMsg("Tu navegador no soporta notificaciones push.");
                return;
            }
            const reg = await navigator.serviceWorker.register("/sw.js");
            const permission = await Notification.requestPermission();
            setPushPermission(permission);
            if (permission !== "granted") {
                setPushMsg("Permiso denegado. Habilítalo en la configuración del navegador.");
                return;
            }
            const sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
            });
            const subJson = sub.toJSON();
            await notificationsApi.subscribe({
                endpoint: subJson.endpoint,
                keys: { p256dh: subJson.keys?.p256dh, auth: subJson.keys?.auth },
            });
            setPushEnabled(true);
            setPushMsg("✅ ¡Notificaciones push activadas correctamente!");
        } catch (err) {
            console.warn(err);
            setPushMsg("Error al activar notificaciones push.");
        } finally {
            setPushLoading(false);
        }
    };

    const handleDisablePush = async () => {
        try {
            if ("serviceWorker" in navigator) {
                const reg = await navigator.serviceWorker.getRegistration("/sw.js");
                if (reg) {
                    const sub = await reg.pushManager.getSubscription();
                    if (sub) {
                        await notificationsApi.unsubscribe(sub.endpoint);
                        await sub.unsubscribe();
                    }
                }
            }
            setPushEnabled(false);
            setPushMsg("Notificaciones push desactivadas.");
        } catch (err) {
            console.warn(err);
        }
    };

    return {
        isConfigured: Boolean(VAPID_PUBLIC_KEY),
        pushPermission,
        pushEnabled,
        pushLoading,
        pushMsg,
        handleEnablePush,
        handleDisablePush,
    };
}
