import { RedisThrottlerStorage } from '../redis/redis-throttler.storage';
import { LoginLimiterService } from './login-limiter.service';

describe('LoginLimiterService', () => {
    // Redis down: the in-memory fallback applies the same limits
    const build = () => {
        const redis = { eval: jest.fn().mockResolvedValue(null), del: jest.fn() };
        return new LoginLimiterService(new RedisThrottlerStorage(redis as any));
    };

    it('blocks an account after 10 attempts, whatever the letter case, and leaves the others alone', async () => {
        const limiter = build();
        for (let i = 0; i < 10; i++) await limiter.consumePasswordAttempt('Ana@b.pe');
        await expect(limiter.consumePasswordAttempt('ana@b.pe')).rejects.toMatchObject({ status: 429 });
        await expect(limiter.consumePasswordAttempt('luis@b.pe')).resolves.toBeUndefined();
    });

    it('starts over once the attempts are cleared', async () => {
        const limiter = build();
        for (let i = 0; i < 11; i++) await limiter.tryConsume('password', 'ana@b.pe');
        await limiter.clearPasswordAttempts('ana@b.pe');
        await expect(limiter.consumePasswordAttempt('ana@b.pe')).resolves.toBeUndefined();
    });

    it('allows 3 reset emails per account', async () => {
        const limiter = build();
        const results: boolean[] = [];
        for (let i = 0; i < 4; i++) results.push(await limiter.tryConsume('reset', 'ana@b.pe'));
        expect(results).toEqual([true, true, true, false]);
    });
});
