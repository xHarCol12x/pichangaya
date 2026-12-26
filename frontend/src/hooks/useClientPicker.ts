"use client";

import { useEffect, useMemo, useState } from "react";
import { useVenue } from "@/context/VenueContext";
import { useClientsQuery } from "@/hooks/useQueries";
import type { Client } from "@/types";

const SEARCH_DEBOUNCE_MS = 300;
const MIN_SEARCH_LENGTH = 2;
const SEARCH_LIMIT = 20;

/**
 * Options for a client picker. The preloaded list only holds the most recent clients, so typed
 * searches also go to the server. `selected` stays in the list even when no search matches it.
 */
export function useClientPicker(
    preloaded: Client[],
    searchTerm: string,
    selected?: Client | null,
): { clients: Client[]; isSearching: boolean } {
    const { selectedVenueId } = useVenue();
    const [debounced, setDebounced] = useState("");
    const term = searchTerm.trim();

    useEffect(() => {
        const timer = setTimeout(() => setDebounced(term), SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [term]);

    const canSearch = Boolean(selectedVenueId) && debounced.length >= MIN_SEARCH_LENGTH;
    const { data, isFetching } = useClientsQuery<Client[]>(
        { venueId: selectedVenueId ?? undefined, search: debounced, limit: SEARCH_LIMIT },
        canSearch,
    );

    const clients = useMemo(() => {
        const byId = new Map<string, Client>();
        const found = canSearch && Array.isArray(data) ? data : [];
        for (const client of [...(selected ? [selected] : []), ...preloaded, ...found]) {
            byId.set(client.id, client);
        }
        return Array.from(byId.values());
    }, [preloaded, data, canSearch, selected]);

    const isSearching = term.length >= MIN_SEARCH_LENGTH && (term !== debounced || isFetching);
    return { clients, isSearching };
}
