import { Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { RedisService } from './redis.service';

interface FallbackRecord {
  totalHits: number;
  expiresAt: number;
  blockExpiresAt: number;
}

const THROTTLE_INCREMENT_LUA = `
local hitKey = KEYS[1]
local blockKey = KEYS[2]
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDuration = tonumber(ARGV[3])

local blockPttl = redis.call('PTTL', blockKey)
if blockPttl > 0 then
  local hits = tonumber(redis.call('GET', hitKey) or (limit + 1))
  local hitPttl = redis.call('PTTL', hitKey)
  if hitPttl <= 0 then
    hitPttl = ttl
  end
  return { hits, hitPttl, 1, blockPttl }
end

local totalHits = redis.call('INCR', hitKey)
if totalHits == 1 then
  redis.call('PEXPIRE', hitKey, ttl)
end

local hitPttl = redis.call('PTTL', hitKey)
if hitPttl <= 0 then
  redis.call('PEXPIRE', hitKey, ttl)
  hitPttl = ttl
end

if totalHits > limit then
  local effectiveBlock = blockDuration > 0 and blockDuration or hitPttl
  if effectiveBlock < 1 then
    effectiveBlock = 1
  end
  redis.call('SET', blockKey, '1', 'PX', effectiveBlock)
  return { totalHits, hitPttl, 1, effectiveBlock }
end

return { totalHits, hitPttl, 0, 0 }
`;

const MAX_FALLBACK_ENTRIES = 10_000;

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly fallbackStore = new Map<string, FallbackRecord>();

  constructor(private readonly redis: RedisService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<{
    totalHits: number;
    timeToExpire: number;
    isBlocked: boolean;
    timeToBlockExpire: number;
  }> {
    const namespacedKey = `throttle:${throttlerName}:${key}`;
    const blockKey = `${namespacedKey}:blocked`;

    let result: any = null;
    try {
      result = await this.redis.eval(
        THROTTLE_INCREMENT_LUA,
        2,
        namespacedKey,
        blockKey,
        ttl,
        limit,
        blockDuration,
      );
    } catch {
      result = null;
    }

    if (Array.isArray(result) && result.length >= 4) {
      const totalHits = Number(result[0]);
      const hitPttlMs = Number(result[1]);
      const isBlocked = Number(result[2]) === 1;
      const blockPttlMs = Number(result[3]);

      return {
        totalHits,
        timeToExpire: Math.max(0, Math.ceil(hitPttlMs / 1000)),
        isBlocked,
        timeToBlockExpire: isBlocked
          ? Math.max(0, Math.ceil(blockPttlMs / 1000))
          : 0,
      };
    }

    return this.incrementInMemory(namespacedKey, ttl, limit, blockDuration);
  }

  async reset(key: string, throttlerName: string): Promise<void> {
    const namespacedKey = `throttle:${throttlerName}:${key}`;
    this.fallbackStore.delete(namespacedKey);
    await this.redis.del(namespacedKey, `${namespacedKey}:blocked`);
  }

  private incrementInMemory(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
  ) {
    const now = Date.now();
    this.pruneExpiredFallbackEntries(now);

    let record = this.fallbackStore.get(key);

    if (record && record.blockExpiresAt > now) {
      return {
        totalHits: record.totalHits,
        timeToExpire: Math.max(0, Math.ceil((record.expiresAt - now) / 1000)),
        isBlocked: true,
        timeToBlockExpire: Math.max(
          0,
          Math.ceil((record.blockExpiresAt - now) / 1000),
        ),
      };
    }

    if (!record || record.expiresAt <= now) {
      record = {
        totalHits: 1,
        expiresAt: now + ttl,
        blockExpiresAt: 0,
      };
      this.fallbackStore.set(key, record);
    } else {
      record.totalHits += 1;
    }

    if (record.totalHits > limit) {
      const effectiveBlock =
        blockDuration > 0 ? blockDuration : Math.max(0, record.expiresAt - now);
      record.blockExpiresAt = now + effectiveBlock;
      return {
        totalHits: record.totalHits,
        timeToExpire: Math.max(0, Math.ceil((record.expiresAt - now) / 1000)),
        isBlocked: true,
        timeToBlockExpire: Math.max(0, Math.ceil(effectiveBlock / 1000)),
      };
    }

    return {
      totalHits: record.totalHits,
      timeToExpire: Math.max(0, Math.ceil((record.expiresAt - now) / 1000)),
      isBlocked: false,
      timeToBlockExpire: 0,
    };
  }

  private pruneExpiredFallbackEntries(now: number) {
    if (this.fallbackStore.size < MAX_FALLBACK_ENTRIES) {
      return;
    }
    for (const [entryKey, record] of this.fallbackStore.entries()) {
      if (record.expiresAt <= now && record.blockExpiresAt <= now) {
        this.fallbackStore.delete(entryKey);
      }
    }
    while (this.fallbackStore.size >= MAX_FALLBACK_ENTRIES) {
      const oldestKey = this.fallbackStore.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.fallbackStore.delete(oldestKey);
    }
  }
}
