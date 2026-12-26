"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { analytics, type AnalyticsDays, type AnalyticsSummary } from "@/lib/api";

export function useAnalyticsSummary(days: AnalyticsDays, venueId: string | null, enabled = true) {
    return useQuery<AnalyticsSummary>({
        queryKey: ["analytics", "summary", days, venueId],
        queryFn: async () => (await analytics.getSummary(days, venueId ?? undefined)).data,
        enabled: enabled && Boolean(venueId),
        placeholderData: keepPreviousData,
        staleTime: 5 * 60 * 1000,
    });
}
