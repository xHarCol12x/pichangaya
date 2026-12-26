const DEFAULT_PROXY_HOPS = 1;
const MAX_PROXY_HOPS = 10;

/**
 * Number of proxies in front of the API. `X-Forwarded-For` is only trustworthy past them, so an API
 * that clients reach directly must use 0.
 */
export function resolveTrustProxyHops(raw = process.env.TRUST_PROXY_HOPS): number {
    const value = raw?.trim();
    if (!value) return DEFAULT_PROXY_HOPS;
    if (!/^\d+$/.test(value) || Number(value) > MAX_PROXY_HOPS) {
        throw new Error(`TRUST_PROXY_HOPS must be an integer from 0 to ${MAX_PROXY_HOPS}`);
    }
    return Number(value);
}
