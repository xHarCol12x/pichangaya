import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis/redis.service';
import { withTimeout } from './with-timeout';

const CHECK_TIMEOUT_MS = 2_000;

export interface HealthReport {
    status: 'ok' | 'degraded' | 'down';
    database: boolean;
    redis: boolean;
}

@Injectable()
export class HealthService {
    private readonly logger = new Logger(HealthService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly redis: RedisService,
    ) { }

    /** The API keeps working without Redis, so that only degrades it; the worker cannot do anything. */
    async check({ redisRequired = false } = {}): Promise<HealthReport> {
        const [database, redis] = await Promise.all([
            this.succeeds('Database', this.prisma.$queryRaw`SELECT 1`),
            this.succeeds('Redis', this.redis.ping()),
        ]);
        const down = !database || (redisRequired && !redis);
        return { status: down ? 'down' : redis ? 'ok' : 'degraded', database, redis };
    }

    private async succeeds(name: string, probe: Promise<unknown>): Promise<boolean> {
        try {
            await withTimeout(probe, CHECK_TIMEOUT_MS);
            return true;
        } catch (err: any) {
            this.logger.warn(`${name} health check failed: ${err?.message || err}`);
            return false;
        }
    }
}
