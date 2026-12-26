import type { ClientWithStats } from "@/hooks/useQueries";

export const resolveClientMetrics = (client: ClientWithStats) => {
    const serverStats = client.stats;
    const count = serverStats?.count ?? client._count?.bookings ?? client.bookings?.length ?? 0;
    const total = Number(serverStats?.totalSpent ?? 0);
    const confirmed = serverStats?.confirmed ?? 0;
    const cancelled = serverStats?.cancelled ?? 0;
    const cancelRatio = serverStats?.cancelRatio ?? (count > 0 ? Math.round((cancelled / count) * 100) : 0);
    const pendingDebt = Number(serverStats?.pendingDebt ?? 0);

    let tier = { label: "Nuevo", color: "text-slate-400 bg-slate-500/10 border-slate-500/20" };
    if (count >= 10) {
        tier = { label: "VIP Oro", color: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20 shadow-[0_0_15px_rgba(234,179,8,0.2)]" };
    } else if (count >= 3) {
        tier = { label: "Frecuente", color: "text-sky-400 bg-sky-500/10 border-sky-500/20" };
    }

    let daysSinceLastVisit = -1;
    if (serverStats?.lastVisitAt) {
        const lastVisitMs = new Date(serverStats.lastVisitAt).getTime();
        const nowMs = Date.now();
        if (!Number.isNaN(lastVisitMs) && lastVisitMs <= nowMs) {
            daysSinceLastVisit = Math.floor((nowMs - lastVisitMs) / (1000 * 3600 * 24));
        }
    }

    return {
        total,
        confirmed,
        count,
        cancelled,
        cancelRatio,
        pendingDebt,
        daysSinceLastVisit,
        tier,
    };
};
