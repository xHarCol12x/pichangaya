import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import Redis from 'ioredis';
import { buildRedisConnectionOptions } from './redis.config';

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private subscriber: Redis | null = null;
  private readonly channelHandlers = new Map<string, Set<(message: string) => void>>();

  private getOrCreateClient(): Redis {
    if (!this.client) {
      this.client = new Redis(buildRedisConnectionOptions());
      this.client.on('error', (err) => {
        this.logger.warn(`Redis client error: ${err.message}`);
      });
    }
    return this.client;
  }

  private getOrCreateSubscriber(): Redis {
    if (!this.subscriber) {
      this.subscriber = new Redis(buildRedisConnectionOptions());
      this.subscriber.on('error', (err) => {
        this.logger.warn(`Redis subscriber error: ${err.message}`);
      });
      this.subscriber.on('message', (channel: string, message: string) => {
        const handlers = this.channelHandlers.get(channel);
        if (!handlers) return;
        for (const handler of handlers) {
          try {
            handler(message);
          } catch (err: any) {
            this.logger.error(
              `Error in Redis subscriber handler for channel ${channel}: ${err?.message || err}`,
            );
          }
        }
      });
      this.subscriber.on('ready', () => {
        const channels = Array.from(this.channelHandlers.keys());
        if (channels.length > 0 && this.subscriber) {
          this.subscriber.subscribe(...channels).catch((err) => {
            this.logger.warn(`Failed to re-subscribe Redis channels: ${err.message}`);
          });
        }
      });
    }
    return this.subscriber;
  }

  private async ensureClientReady(): Promise<Redis | null> {
    const client = this.getOrCreateClient();
    if (client.status === 'ready') {
      return client;
    }
    if (client.status === 'wait') {
      try {
        await client.connect();
        return this.isReady() ? client : null;
      } catch (err: any) {
        this.logger.warn(`Redis connection failed: ${err?.message || err}`);
        return null;
      }
    }
    return null;
  }

  isReady(): boolean {
    return this.client?.status === 'ready';
  }

  /** Throws when Redis does not answer. */
  async ping(): Promise<void> {
    const client = await this.ensureClientReady();
    if (!client) throw new Error('Redis is not connected');
    await client.ping();
  }

  async getJson<T>(key: string): Promise<T | null> {
    try {
      const client = await this.ensureClientReady();
      if (!client) return null;
      const raw = await client.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (err: any) {
      this.logger.debug(`Redis getJson failed for key ${key}: ${err?.message || err}`);
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<boolean> {
    try {
      const client = await this.ensureClientReady();
      if (!client) return false;
      await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      return true;
    } catch (err: any) {
      this.logger.debug(`Redis setJson failed for key ${key}: ${err?.message || err}`);
      return false;
    }
  }

  async del(...keys: string[]): Promise<number> {
    const validKeys = keys.filter(Boolean);
    if (validKeys.length === 0) return 0;
    try {
      const client = await this.ensureClientReady();
      if (!client) return 0;
      return await client.del(...validKeys);
    } catch (err: any) {
      this.logger.debug(`Redis del failed: ${err?.message || err}`);
      return 0;
    }
  }

  async eval(
    script: string,
    numKeys: number,
    ...args: (string | number)[]
  ): Promise<any | null> {
    try {
      const client = await this.ensureClientReady();
      if (!client) return null;
      return await client.eval(script, numKeys, ...args);
    } catch (err: any) {
      this.logger.debug(`Redis eval failed: ${err?.message || err}`);
      return null;
    }
  }

  async acquireLock(key: string, ttlMs: number): Promise<string | null> {
    const token = randomUUID();
    try {
      const client = await this.ensureClientReady();
      if (!client) return null;
      const result = await client.set(key, token, 'PX', ttlMs, 'NX');
      return result === 'OK' ? token : null;
    } catch (err: any) {
      this.logger.warn(`Redis acquireLock failed for ${key}: ${err?.message || err}`);
      return null;
    }
  }

  async releaseLock(key: string, token: string): Promise<boolean> {
    try {
      const client = await this.ensureClientReady();
      if (!client) return false;
      const result = await client.eval(RELEASE_LOCK_LUA, 1, key, token);
      return Number(result) === 1;
    } catch (err: any) {
      this.logger.warn(`Redis releaseLock failed for ${key}: ${err?.message || err}`);
      return false;
    }
  }

  async publish(channel: string, payload: unknown): Promise<boolean> {
    try {
      const client = await this.ensureClientReady();
      if (!client) return false;
      const message =
        typeof payload === 'string' ? payload : JSON.stringify(payload);
      await client.publish(channel, message);
      return true;
    } catch (err: any) {
      this.logger.debug(`Redis publish failed on channel ${channel}: ${err?.message || err}`);
      return false;
    }
  }

  async subscribe(
    channel: string,
    handler: (message: string) => void,
  ): Promise<() => void> {
    let handlers = this.channelHandlers.get(channel);
    const isNewChannel = !handlers;
    if (!handlers) {
      handlers = new Set();
      this.channelHandlers.set(channel, handlers);
    }
    handlers.add(handler);

    const subscriber = this.getOrCreateSubscriber();
    try {
      if (subscriber.status === 'wait') {
        await subscriber.connect();
      }
      if (isNewChannel && subscriber.status === 'ready') {
        await subscriber.subscribe(channel);
      }
    } catch (err: any) {
      this.logger.warn(
        `Redis subscribe failed for channel ${channel}: ${err?.message || err}`,
      );
    }

    return () => {
      const current = this.channelHandlers.get(channel);
      if (!current) return;
      current.delete(handler);
      if (current.size === 0) {
        this.channelHandlers.delete(channel);
        if (this.subscriber && this.subscriber.status === 'ready') {
          this.subscriber.unsubscribe(channel).catch((err) => {
            this.logger.debug(
              `Redis unsubscribe failed for channel ${channel}: ${err?.message || err}`,
            );
          });
        }
      }
    };
  }

  async invalidateUserAuthCache(userId: string): Promise<void> {
    if (!userId) return;
    await this.del(`auth:user:${userId}`);
  }

  async invalidateUsersAuthCache(userIds: string[]): Promise<void> {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;
    await this.del(...uniqueIds.map((id) => `auth:user:${id}`));
  }

  async onModuleDestroy(): Promise<void> {
    const closeConnection = async (conn: Redis | null) => {
      if (!conn) return;
      try {
        if (conn.status === 'ready' || conn.status === 'connecting') {
          await conn.quit();
        } else {
          conn.disconnect();
        }
      } catch {
        conn.disconnect();
      }
    };

    await Promise.all([
      closeConnection(this.subscriber),
      closeConnection(this.client),
    ]);
    this.subscriber = null;
    this.client = null;
  }
}
