import { createHash, timingSafeEqual } from 'crypto';

export function safeCompareTokens(
    provided: string | undefined | null,
    expected: string | undefined | null,
): boolean {
    if (!provided || !expected) {
        return false;
    }

    const providedDigest = createHash('sha256').update(provided, 'utf8').digest();
    const expectedDigest = createHash('sha256').update(expected, 'utf8').digest();
    return timingSafeEqual(providedDigest, expectedDigest);
}
