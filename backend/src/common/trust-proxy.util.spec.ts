import { resolveTrustProxyHops } from './trust-proxy.util';

describe('resolveTrustProxyHops', () => {
    it.each([['', 1], ['0', 0], [' 2 ', 2]])('reads %p as %p', (raw, hops) => {
        expect(resolveTrustProxyHops(raw)).toBe(hops);
    });

    it.each(['true', '-1', '1.5', '99'])('refuses %p', (raw) => {
        expect(() => resolveTrustProxyHops(raw)).toThrow('TRUST_PROXY_HOPS');
    });
});
