import type { RedisOptions } from 'ioredis';

export interface BuildRedisOptions {
  forBullMq?: boolean;
}

export function buildRedisConnectionOptions(
  options: BuildRedisOptions = {},
): RedisOptions {
  const { forBullMq = false } = options;
  const redisUrl = process.env.REDIS_URL?.trim();

  let connection: RedisOptions;

  if (redisUrl) {
    const parsed = new URL(redisUrl);
    const dbSegment = parsed.pathname?.replace(/^\//, '');
    const parsedDb = dbSegment ? parseInt(dbSegment, 10) : NaN;
    const useTls =
      parsed.protocol === 'rediss:' || process.env.REDIS_TLS === 'true';

    connection = {
      host: parsed.hostname || 'localhost',
      port: parsed.port ? parseInt(parsed.port, 10) : 6379,
      ...(parsed.username
        ? { username: decodeURIComponent(parsed.username) }
        : {}),
      ...(parsed.password
        ? { password: decodeURIComponent(parsed.password) }
        : {}),
      ...(!Number.isNaN(parsedDb) ? { db: parsedDb } : {}),
      ...(useTls ? { tls: {} } : {}),
    };
  } else {
    const useTls = process.env.REDIS_TLS === 'true';
    connection = {
      host: process.env.REDIS_HOST?.trim() || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
      ...(process.env.REDIS_USERNAME
        ? { username: process.env.REDIS_USERNAME }
        : {}),
      ...(process.env.REDIS_PASSWORD
        ? { password: process.env.REDIS_PASSWORD }
        : {}),
      ...(useTls ? { tls: {} } : {}),
    };
  }

  if (forBullMq) {
    return {
      ...connection,
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    };
  }

  return {
    ...connection,
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    retryStrategy: (times: number) => Math.min(times * 200, 5000),
  };
}
