export const PLAN_LABELS: Record<string, string> = {
    FREE_TRIAL: "Prueba Gratis",
    BASIC: "Básico",
    PRO: "Pro",
    ENTERPRISE: "Enterprise",
};

export const PLAN_PRICES: Record<string, number> = {
    FREE_TRIAL: 0,
    BASIC: 49,
    PRO: 99,
    ENTERPRISE: 199,
};

export interface Tenant {
    id: string;
    email: string;
    name: string;
    isActive: boolean;
    plan: string;
    subscriptionEndsAt: string | null;
    createdAt: string;
    featureOverrides?: Record<string, any> | string;
}

export interface TenantStats {
    venues: number;
    fields: number;
    bookings: number;
    clients: number;
}
