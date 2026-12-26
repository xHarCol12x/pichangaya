/** Keys of `User.featureOverrides` that hold dashboard preferences, not permissions. */
const PREFERENCE_KEYS = ['dashboardLayouts', 'dashboardVersion'];

export function parseFeatureOverrides(raw: unknown): Record<string, any> {
    let value = raw;
    if (typeof value === 'string') {
        try {
            value = JSON.parse(value);
        } catch {
            return {};
        }
    }
    return value && typeof value === 'object' && !Array.isArray(value)
        ? { ...(value as Record<string, any>) }
        : {};
}

function pick(raw: unknown, keep: (key: string) => boolean): Record<string, any> {
    return Object.fromEntries(Object.entries(parseFeatureOverrides(raw)).filter(([key]) => keep(key)));
}

export function permissionOverrides(raw: unknown): Record<string, any> {
    return pick(raw, (key) => !PREFERENCE_KEYS.includes(key));
}

/** Replaces the permissions and keeps the user's dashboard preferences. */
export function replacePermissionOverrides(
    current: unknown,
    permissions: Record<string, unknown>,
): Record<string, any> {
    return { ...permissions, ...pick(current, (key) => PREFERENCE_KEYS.includes(key)) };
}
