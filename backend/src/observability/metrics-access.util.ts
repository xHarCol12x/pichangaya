import { safeCompareTokens } from '../auth/token-compare.util';

/** Metrics stay hidden until METRICS_TOKEN is set. */
export function canReadMetrics(authorization: string | undefined): boolean {
    const expected = process.env.METRICS_TOKEN?.trim();
    return Boolean(expected) && safeCompareTokens(authorization, `Bearer ${expected}`);
}
