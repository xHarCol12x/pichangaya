import axios from 'axios';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export interface BookingsQueryParams {
    venueId?: string;
    fieldId?: string;
    from?: string;
    to?: string;
    status?: string;
    page?: number;
    limit?: number;
    sortOrder?: 'asc' | 'desc';
}

export interface ClientsQueryParams {
    venueId?: string;
    search?: string;
    page?: number;
    limit?: number;
}

/** `proxy.ts` never sends this URL back to the dashboard, even if a rejected cookie is still there. */
export const SESSION_EXPIRED_PATH = '/login?session=expired';

/** Message the API wrote for the user, or `fallback` when there is none. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
    const message = axios.isAxiosError(error) ? error.response?.data?.message : undefined;
    if (Array.isArray(message)) return message.join('. ');
    return typeof message === 'string' && message ? message : fallback;
}

export function isUnauthorizedError(error: unknown): boolean {
    return axios.isAxiosError(error) && error.response?.status === 401;
}

let queryClientClearer: (() => void) | null = null;

export function registerQueryClientClearer(fn: () => void): void {
    queryClientClearer = fn;
}

export function clearClientSession(): void {
    if (typeof window !== 'undefined') {
        // Left behind by versions that cached dashboard data in localStorage
        localStorage.removeItem('pl_dashboard_cache');
        localStorage.removeItem('fieldiq_token');
        localStorage.removeItem('fieldiq_user');
        localStorage.removeItem('fieldiq_selected_venue_id');
    }
    queryClientClearer?.();
}

function cleanParams<T extends Record<string, unknown>>(params?: T): Record<string, unknown> | undefined {
    if (!params) return undefined;
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') {
            cleaned[key] = value;
        }
    }
    return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

const api = axios.create({
    baseURL: API_URL,
    withCredentials: true,
});

let isRefreshing = false;
let failedQueue: Array<{
    resolve: () => void;
    reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve();
        }
    });
    failedQueue = [];
};

const PUBLIC_AUTH_ENDPOINTS = [
    '/auth/login',
    '/auth/register',
    '/auth/refresh',
    '/auth/forgot-password',
    '/auth/reset-password',
];

const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

function shouldSkipRefresh(url?: string): boolean {
    if (!url) return false;
    return PUBLIC_AUTH_ENDPOINTS.some((endpoint) => url.includes(endpoint));
}

function isPublicPath(pathname: string): boolean {
    if (pathname === '/') return true;
    return PUBLIC_PATHS.some((prefix) => pathname.startsWith(prefix));
}

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config as (typeof error.config & { _retry?: boolean }) | undefined;

        if (
            error.response?.status === 401 &&
            originalRequest &&
            !originalRequest._retry &&
            !shouldSkipRefresh(originalRequest.url)
        ) {
            if (isRefreshing) {
                return new Promise<void>((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then(() => api(originalRequest))
                    .catch((err) => Promise.reject(err));
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                await axios.post(`${API_URL}/auth/refresh`, {}, { withCredentials: true });
                processQueue(null);
                return api(originalRequest);
            } catch (refreshError) {
                // Another tab may have consumed the refresh token and already renewed the cookies
                const renewedElsewhere = await axios
                    .get(`${API_URL}/auth/profile`, { withCredentials: true })
                    .then(() => true)
                    .catch(() => false);
                if (renewedElsewhere) {
                    processQueue(null);
                    return api(originalRequest);
                }

                processQueue(refreshError);
                // Rate limits, outages and network errors say nothing about the session: keep it
                if (!isUnauthorizedError(refreshError)) {
                    return Promise.reject(refreshError);
                }

                // Only the API can remove its HttpOnly cookies
                await axios
                    .post(`${API_URL}/auth/logout`, {}, { withCredentials: true })
                    .catch(() => undefined);
                clearClientSession();

                if (typeof window !== 'undefined' && !isPublicPath(window.location.pathname)) {
                    window.location.href = SESSION_EXPIRED_PATH;
                }
                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }

        return Promise.reject(error);
    },
);

export const venues = {
    getAll: () => api.get('/venues'),
    create: (data: any) => api.post('/venues', data),
    update: (id: string, data: any) => api.patch(`/venues/${id}`, data),
    delete: (id: string) => api.delete(`/venues/${id}`),
};

export const fields = {
    getAll: (venueId?: string) =>
        api.get('/fields', { params: venueId ? { venueId } : undefined }),
    create: (data: any) => api.post('/fields', data),
    update: (id: string, data: any) => api.patch(`/fields/${id}`, data),
    delete: (id: string) => api.delete(`/fields/${id}`),
};

export const clients = {
    getAll: (venueIdOrParams?: string | ClientsQueryParams) => {
        const params =
            typeof venueIdOrParams === 'string'
                ? cleanParams({ venueId: venueIdOrParams })
                : cleanParams(venueIdOrParams as Record<string, unknown> | undefined);
        return api.get('/clients', { params });
    },
    create: (data: any) => api.post('/clients', data),
    update: (id: string, data: any) => api.patch(`/clients/${id}`, data),
    delete: (id: string) => api.delete(`/clients/${id}`),
};

export const bookings = {
    getAll: (params?: BookingsQueryParams) =>
        api.get('/bookings', { params: cleanParams(params as Record<string, unknown> | undefined) }),
    create: (data: any) => api.post('/bookings', data),
    update: (id: string, data: any) => api.patch(`/bookings/${id}`, data),
    delete: (id: string) => api.delete(`/bookings/${id}`),
};

export const users = {
    getAll: () => api.get('/users'),
    getMe: () => api.get('/users/me'),
    updateSettings: (data: any) => api.patch('/users/settings', data),
    changePassword: (data: any) => api.post('/auth/change-password', data),
};

export const plans = {
    getAll: () => api.get('/plans'),
    getAllAdmin: () => api.get('/plans/all'),
    update: (id: string, data: any) => api.patch(`/plans/${id}`, data),
    create: (data: any) => api.post('/plans', data),
};

export type AnalyticsDays = 7 | 30;

export interface AnalyticsSummary {
    days: number;
    daily: Array<{ date: string; bookings: number; revenue: number }>;
    hourly: Array<{ hour: number; bookings: number }>;
    peak: { weekday: number; hour: number; bookings: number } | null;
    totals: { bookings: number; revenue: number; cancelled: number };
    growthPct: number | null;
    forecast: Array<{ date: string; expected: number; booked: number }> | null;
}

export const analytics = {
    getSummary: (days: AnalyticsDays, venueId?: string) =>
        api.get<AnalyticsSummary>('/analytics/summary', { params: cleanParams({ days, venueId }) }),
};

export const audit = {
    getAll: (limit: number = 50) => api.get('/audit', { params: { limit } }),
};

export const notifications = {
    getVapidPublicKey: () => api.post('/notifications/vapid-public-key'),
    subscribe: (data: any) => api.post('/notifications/subscribe', data),
    unsubscribe: (endpoint: string) => api.delete('/notifications/subscribe', { data: { endpoint } }),
};

export default api;
