"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import { Bell, Calendar, MapPin, X, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_URL, bookings as bookingsApi, notifications as notificationsApi } from "@/lib/api";
import { queryKeys, useCurrentUser } from "@/hooks/useQueries";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

function urlBase64ToUint8Array(base64String: string) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

interface NotifItem {
    id: string;
    title: string;
    body: string;
    time: string;
    read: boolean;
    url?: string;
    field?: string;
    client?: string;
}

const NotificationBell = () => {
    const router = useRouter();
    const queryClient = useQueryClient();
    const { data: currentUser } = useCurrentUser();
    const [open, setOpen] = useState(false);
    const [liveNotifications, setLiveNotifications] = useState<NotifItem[]>([]);
    const [readIds, setReadIds] = useState<Set<string>>(new Set());
    const [pushEnabled, setPushEnabled] = useState(false);
    const [, setPushPermission] = useState<NotificationPermission | "unsupported">("default");
    const dropdownRef = useRef<HTMLDivElement>(null);

    const isEligible = Boolean(
        currentUser && currentUser.role !== "SUPER_ADMIN" && currentUser.isActive,
    );

    const { data: pendingBookings = [] } = useQuery<any[]>({
        queryKey: queryKeys.pendingBookings,
        queryFn: async () => {
            const res = await bookingsApi.getAll({
                status: "PENDING",
                limit: 10,
                sortOrder: "desc",
            });
            const rawData = res.data;
            return Array.isArray(rawData) ? rawData : rawData?.data || [];
        },
        enabled: isEligible,
    });

    // Check existing notification permission on mount
    useEffect(() => {
        if (typeof window === "undefined") return;
        if (!("Notification" in window)) {
            setPushPermission("unsupported");
            return;
        }
        setPushPermission(Notification.permission);
        if (Notification.permission === "granted") setPushEnabled(true);
    }, []);

    // Close on click outside
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    // Connect SSE stream using HttpOnly cookies only for eligible active tenant users
    useEffect(() => {
        if (!isEligible) return;

        const eventSource = new EventSource(`${API_URL}/notifications/stream`, {
            withCredentials: true,
        });

        eventSource.onmessage = (event) => {
            try {
                const payload = JSON.parse(event.data);
                if (!payload || (!payload.title && !payload.body)) return;

                const newNotif: NotifItem = {
                    id: payload.id || `sse-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    title: payload.title || "Nueva Notificación",
                    body: payload.body || "",
                    time: new Date().toISOString(),
                    read: false,
                    url: payload.url,
                };

                setLiveNotifications((prev) => [newNotif, ...prev].slice(0, 20));
                queryClient.invalidateQueries({ queryKey: queryKeys.pendingBookings });
            } catch (err) {
                console.error("Error parsing SSE message", err);
            }
        };

        eventSource.onerror = () => {
            if (eventSource.readyState === EventSource.CLOSED) {
                console.error("SSE connection closed.");
            }
        };

        return () => {
            eventSource.close();
        };
    }, [isEligible, queryClient]);

    const notifications = useMemo<NotifItem[]>(() => {
        if (!isEligible) return [];

        const pendingItems: NotifItem[] = pendingBookings.map((b: any) => ({
            id: b.id,
            title: "Reserva Pendiente",
            body: `${b.field?.name?.toUpperCase() || "Cancha"} — ${new Date(b.startTime).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}`,
            time: b.createdAt || b.startTime,
            read: readIds.has(b.id),
            url: "/dashboard/bookings",
            field: b.field?.name,
            client: b.client?.name,
        }));

        const seen = new Set<string>();
        const combined: NotifItem[] = [];
        for (const item of [...liveNotifications, ...pendingItems]) {
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            combined.push({ ...item, read: item.read || readIds.has(item.id) });
        }
        return combined;
    }, [isEligible, liveNotifications, pendingBookings, readIds]);

    const unreadCount = useMemo(
        () => notifications.filter((n) => !n.read).length,
        [notifications],
    );

    const enablePushNotifications = async () => {
        try {
            if (!VAPID_PUBLIC_KEY) return;
            if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
                console.warn("Push not supported");
                return;
            }
            const reg = await navigator.serviceWorker.register("/sw.js");
            const permission = await Notification.requestPermission();
            if (permission !== "granted") return;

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
            setPushPermission("granted");
        } catch (err) {
            console.warn("Push registration failed:", err);
            if (typeof window !== "undefined" && "Notification" in window) {
                setPushPermission(Notification.permission);
            }
        }
    };

    const markAllRead = () => {
        setReadIds((prev) => {
            const next = new Set(prev);
            notifications.forEach((n) => next.add(n.id));
            return next;
        });
        setLiveNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    };

    const formatTime = (iso: string) => {
        try {
            const d = new Date(iso);
            const diff = Date.now() - d.getTime();
            const mins = Math.floor(diff / 60000);
            if (mins < 1) return "Ahora";
            if (mins < 60) return `Hace ${mins} min`;
            const hrs = Math.floor(mins / 60);
            if (hrs < 24) return `Hace ${hrs}h`;
            return d.toLocaleDateString("es-PE", { day: "numeric", month: "short" });
        } catch {
            return "";
        }
    };

    if (!isEligible) {
        return null;
    }

    return (
        <div className="relative hidden sm:block" ref={dropdownRef}>
            <button
                onClick={() => {
                    setOpen((v) => !v);
                    if (!open) markAllRead();
                }}
                className="relative w-10 h-10 glass rounded-xl flex items-center justify-center text-slate-400 hover:text-white transition-all"
                title="Notificaciones"
            >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 ? (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center px-1 shadow-[0_0_10px_rgba(239,68,68,0.5)]">
                        {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                ) : (
                    <div className="absolute top-2.5 right-2.5 w-2 h-2 bg-accent rounded-full border-2 border-slate-900 shadow-[0_0_10px_rgba(56,189,248,0.4)]" />
                )}
            </button>

            {open && (
                <div className="absolute right-0 mt-3 w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 z-50">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/5">
                        <div className="flex items-center gap-2">
                            <Bell className="w-4 h-4 text-accent" />
                            <span className="text-sm font-black text-slate-900 dark:text-white">Notificaciones</span>
                            {pushEnabled ? (
                                <span className="text-[9px] font-bold bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded-full uppercase tracking-wider">Push on</span>
                            ) : VAPID_PUBLIC_KEY ? (
                                <button
                                    onClick={enablePushNotifications}
                                    className="text-[9px] font-bold bg-accent/10 text-accent hover:bg-accent/20 px-1.5 py-0.5 rounded-full uppercase tracking-wider transition-colors"
                                >
                                    Activar push
                                </button>
                            ) : null}
                        </div>
                        <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors">
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
                        {notifications.length === 0 ? (
                            <div className="py-10 text-center">
                                <CheckCheck className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                                <p className="text-sm text-slate-500 dark:text-slate-400">Sin pendientes 🎉</p>
                            </div>
                        ) : (
                            notifications.map((n) => (
                                <button
                                    key={n.id}
                                    onClick={() => {
                                        setOpen(false);
                                        router.push(n.url || "/dashboard/bookings");
                                    }}
                                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors flex gap-3 items-start ${!n.read ? "bg-accent/5" : ""}`}
                                >
                                    <div className="w-8 h-8 rounded-xl bg-accent/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                                        {n.field ? <MapPin className="w-4 h-4 text-accent" /> : <Calendar className="w-4 h-4 text-accent" />}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">{n.title}</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{n.body}</p>
                                        {n.client && <p className="text-[10px] text-slate-400 mt-0.5">👤 {n.client}</p>}
                                    </div>
                                    <span className="text-[10px] text-slate-400 flex-shrink-0 mt-0.5">{formatTime(n.time)}</span>
                                </button>
                            ))
                        )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between">
                        <button
                            onClick={() => {
                                setOpen(false);
                                router.push("/dashboard/bookings");
                            }}
                            className="text-xs font-bold text-accent hover:underline"
                        >
                            Ver todas las reservas →
                        </button>
                        {notifications.length > 0 && (
                            <button onClick={markAllRead} className="text-xs text-slate-400 hover:text-white transition-colors">
                                Leídas
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default NotificationBell;
