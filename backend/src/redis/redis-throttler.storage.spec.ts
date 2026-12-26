import { RedisThrottlerStorage } from './redis-throttler.storage';
import { RedisService } from './redis.service';

describe('RedisThrottlerStorage', () => {
  let storage: RedisThrottlerStorage;
  let mockRedis: { eval: jest.Mock };

  beforeEach(() => {
    mockRedis = {
      eval: jest.fn(),
    };
    storage = new RedisThrottlerStorage(mockRedis as unknown as RedisService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('uses Redis Lua script and maps allowed response accurately', async () => {
    mockRedis.eval.mockResolvedValue([3, 45_200, 0, 0]);

    const result = await storage.increment('client-ip-1', 60_000, 10, 60_000, 'default');

    expect(mockRedis.eval).toHaveBeenCalledWith(
      expect.any(String),
      2,
      'throttle:default:client-ip-1',
      'throttle:default:client-ip-1:blocked',
      60_000,
      10,
      60_000,
    );
    expect(result).toEqual({
      totalHits: 3,
      timeToExpire: 46,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
  });

  it('maps blocked response from Redis Lua script with Retry-After seconds', async () => {
    mockRedis.eval.mockResolvedValue([11, 20_000, 1, 59_100]);

    const result = await storage.increment('client-ip-2', 60_000, 10, 60_000, 'default');

    expect(result).toEqual({
      totalHits: 11,
      timeToExpire: 20,
      isBlocked: true,
      timeToBlockExpire: 60,
    });
  });

  it('gracefully falls back to in-memory throttling when Redis returns null or throws', async () => {
    mockRedis.eval.mockResolvedValueOnce(null);
    mockRedis.eval.mockRejectedValueOnce(new Error('Redis offline'));
    mockRedis.eval.mockResolvedValueOnce(null);

    const first = await storage.increment('fallback-ip', 60_000, 2, 30_000, 'default');
    expect(first.totalHits).toBe(1);
    expect(first.isBlocked).toBe(false);

    const second = await storage.increment('fallback-ip', 60_000, 2, 30_000, 'default');
    expect(second.totalHits).toBe(2);
    expect(second.isBlocked).toBe(false);

    const third = await storage.increment('fallback-ip', 60_000, 2, 30_000, 'default');
    expect(third.totalHits).toBe(3);
    expect(third.isBlocked).toBe(true);
    expect(third.timeToBlockExpire).toBeGreaterThan(0);
  });
});
