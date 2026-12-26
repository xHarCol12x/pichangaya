"use client";

import React, {
    createContext,
    useContext,
    useState,
    useEffect,
    useMemo,
    useCallback,
    ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys, useCurrentUser, useVenuesQuery, type VenueItem } from "@/hooks/useQueries";

export interface Venue extends VenueItem {
    stats?: {
        fields: number;
        clients: number;
        bookings: number;
    };
}

interface VenueContextType {
    selectedVenueId: string | null;
    selectedVenue: Venue | null;
    venues: Venue[];
    setSelectedVenueId: (id: string) => void;
    isLoadingVenues: boolean;
    refreshVenues: () => Promise<void>;
}

const VenueContext = createContext<VenueContextType | undefined>(undefined);

export function VenueProvider({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const queryClient = useQueryClient();
    const isDashboardRoute = pathname?.startsWith("/dashboard") ?? false;

    const { data: currentUser, isLoading: isLoadingUser } = useCurrentUser(isDashboardRoute);

    const shouldLoadVenues = Boolean(
        isDashboardRoute &&
            currentUser &&
            currentUser.role !== "SUPER_ADMIN" &&
            currentUser.isActive,
    );

    const { data: fetchedVenues = [], isLoading: isFetchingVenues } = useVenuesQuery(shouldLoadVenues);
    const venues: Venue[] = shouldLoadVenues ? fetchedVenues : [];

    const [storedVenueId, setStoredVenueId] = useState<string | null>(() => {
        if (typeof window === "undefined") return null;
        return localStorage.getItem("fieldiq_selected_venue_id");
    });

    const selectedVenueId = useMemo(() => {
        if (venues.length === 0) return null;
        if (storedVenueId && venues.some((v) => v.id === storedVenueId)) {
            return storedVenueId;
        }
        return venues[0].id;
    }, [venues, storedVenueId]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        if (selectedVenueId) {
            localStorage.setItem("fieldiq_selected_venue_id", selectedVenueId);
        }
    }, [selectedVenueId]);

    const setSelectedVenueId = useCallback((id: string) => {
        setStoredVenueId(id);
        if (typeof window !== "undefined") {
            localStorage.setItem("fieldiq_selected_venue_id", id);
        }
    }, []);

    const refreshVenues = useCallback(async () => {
        await queryClient.invalidateQueries({ queryKey: queryKeys.venues });
    }, [queryClient]);

    const selectedVenue = useMemo(
        () => venues.find((v) => v.id === selectedVenueId) || null,
        [venues, selectedVenueId],
    );

    const isLoadingVenues = shouldLoadVenues
        ? isFetchingVenues
        : isDashboardRoute && isLoadingUser;

    const value = useMemo<VenueContextType>(
        () => ({
            selectedVenueId,
            selectedVenue,
            venues,
            setSelectedVenueId,
            isLoadingVenues,
            refreshVenues,
        }),
        [selectedVenueId, selectedVenue, venues, setSelectedVenueId, isLoadingVenues, refreshVenues],
    );

    return <VenueContext.Provider value={value}>{children}</VenueContext.Provider>;
}

export function useVenue() {
    const context = useContext(VenueContext);
    if (context === undefined) {
        throw new Error("useVenue must be used within a VenueProvider");
    }
    return context;
}
