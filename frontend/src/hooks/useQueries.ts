"use client";

import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import {
    bookings,
    clients,
    fields,
    users,
    venues,
    type BookingsQueryParams,
    type ClientsQueryParams,
} from "@/lib/api";
import type { Booking, Field, UserFeatureOverrides, PlanPermissions } from "@/types";

export interface VenueStats {
    fields: number;
    clients: number;
    bookings: number;
}

export interface VenueItem {
    id: string;
    name: string;
    address: string;
    description?: string;
    tenantId?: string;
    fields?: Field[];
    stats?: VenueStats;
}

export interface CurrentUser {
    id: string;
    name?: string;
    email: string;
    role: "ADMIN" | "USER" | "SUPER_ADMIN";
    isActive: boolean;
    plan: string | null;
    subscriptionEndsAt?: string | null;
    themePreference?: string;
    emailNotifications?: boolean;
    tenantId?: string | null;
    featureOverrides?: UserFeatureOverrides | string;
    planPermissions?: PlanPermissions;
    planDetails?: {
        limitVenues?: number;
        limitFields?: number;
        limitBookings?: number;
        [key: string]: unknown;
    };
    tenants?: Array<{
        id: string;
        name: string;
        role: string;
        isActive: boolean;
        plan: string;
        subscriptionEndsAt?: string | null;
    }>;
}

export interface PaginatedBookingsMeta {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    currentMonthCount: number;
}

export interface PaginatedBookingsResponse<T = Booking> {
    data: T[];
    meta: PaginatedBookingsMeta;
}

export interface ClientStats {
    count: number;
    totalSpent: number;
    confirmed: number;
    cancelled: number;
    cancelRatio: number;
    pendingDebt: number;
    lastVisitAt: string | null;
}

export interface ClientsSummary {
    totalClients: number;
    totalBookings: number;
    totalRevenue: number;
    newThisMonth: number;
}

export interface ClientBookingSnippet {
    id: string;
    status: string;
    startTime: string;
    endTime: string;
    totalPrice: number;
}

export interface ClientWithStats {
    id: string;
    name: string;
    phone: string;
    email?: string;
    notes?: string;
    venueId: string;
    createdAt: string;
    updatedAt: string;
    deletedAt?: string;
    stats?: ClientStats;
    bookings?: ClientBookingSnippet[];
    _count?: { bookings?: number };
}

export interface PaginatedClientsResponse<T = ClientWithStats> {
    data: T[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        summary: ClientsSummary;
    };
}

export const queryKeys = {
    me: ["me"] as const,
    venues: ["venues"] as const,
    fields: (venueId?: string | null) => ["fields", venueId ?? "all"] as const,
    bookings: (params?: BookingsQueryParams) => ["bookings", params ?? {}] as const,
    pendingBookings: ["bookings", "pending"] as const,
    clients: (params?: ClientsQueryParams | string | null) => ["clients", params ?? {}] as const,
    plans: ["plans"] as const,
    audit: (limit: number = 50) => ["audit", limit] as const,
};

export function useCurrentUser(enabled = true) {
    return useQuery<CurrentUser>({
        queryKey: queryKeys.me,
        queryFn: async () => {
            const res = await users.getMe();
            const user = res.data as CurrentUser;
            if (typeof window !== "undefined" && user) {
                try {
                    const existingRaw = localStorage.getItem("fieldiq_user");
                    const existing = existingRaw ? JSON.parse(existingRaw) : {};
                    localStorage.setItem(
                        "fieldiq_user",
                        JSON.stringify({
                            ...existing,
                            ...user,
                        }),
                    );
                } catch {
                    localStorage.setItem("fieldiq_user", JSON.stringify(user));
                }
            }
            return user;
        },
        staleTime: 60_000,
        retry: false,
        enabled,
    });
}

export function useVenuesQuery(enabled = true) {
    return useQuery<VenueItem[]>({
        queryKey: queryKeys.venues,
        queryFn: async () => {
            const res = await venues.getAll();
            const data = res.data;
            const list = Array.isArray(data) ? data : data?.data || data?.venues || [];
            return Array.isArray(list) ? (list as VenueItem[]) : [];
        },
        enabled,
    });
}

export function useFieldsQuery(venueId?: string | null, enabled = true) {
    return useQuery<Field[]>({
        queryKey: queryKeys.fields(venueId),
        queryFn: async () => {
            const res = await fields.getAll(venueId ?? undefined);
            return Array.isArray(res.data) ? (res.data as Field[]) : [];
        },
        enabled,
    });
}

export function useBookingsQuery<T = Booking[]>(
    params?: BookingsQueryParams,
    enabled = true,
    options?: Partial<Omit<UseQueryOptions<T>, "queryKey" | "queryFn" | "enabled">>,
) {
    return useQuery<T>({
        queryKey: queryKeys.bookings(params),
        queryFn: async () => {
            const res = await bookings.getAll(params);
            return res.data as T;
        },
        enabled,
        ...options,
    });
}

export function useClientsQuery<T = ClientWithStats[]>(
    params?: ClientsQueryParams | string | null,
    enabled = true,
    options?: Partial<Omit<UseQueryOptions<T>, "queryKey" | "queryFn" | "enabled">>,
) {
    return useQuery<T>({
        queryKey: queryKeys.clients(params),
        queryFn: async () => {
            const res = await clients.getAll(params ?? undefined);
            return res.data as T;
        },
        enabled,
        ...options,
    });
}
