import type { UserFeatureOverrides } from "@/types";

/** Older sessions may still hold the overrides as a JSON string. */
export function parseFeatureOverrides(raw: UserFeatureOverrides | string | null | undefined): UserFeatureOverrides {
    if (!raw) return {};
    if (typeof raw !== "string") return raw;
    try {
        return JSON.parse(raw) ?? {};
    } catch {
        return {};
    }
}
