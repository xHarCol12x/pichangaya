import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis/redis.service';

const SUBSCRIPTION_EXPIRATION_LOCK_KEY = 'lock:cron:subscription-expiration';
const SESSION_CLEANUP_LOCK_KEY = 'lock:cron:session-cleanup';
const CRON_LOCK_TTL_MS = 300_000;

@Injectable()
export class TasksService {
    private readonly logger = new Logger(TasksService.name);

    constructor(
        private prisma: PrismaService,
        private redis: RedisService,
    ) { }

    // Run every midnight
    @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
    async handleSubscriptionExpiration() {
        const lockToken = await this.redis.acquireLock(
            SUBSCRIPTION_EXPIRATION_LOCK_KEY,
            CRON_LOCK_TTL_MS,
        );
        if (!lockToken && this.redis.isReady()) {
            this.logger.debug(
                'Skipping daily subscription expiration check: lock held by another replica.',
            );
            return;
        }

        try {
            this.logger.debug('Running daily subscription check...');

            const now = new Date();

            // Find all active tenants whose subscription has ended
            const expiredTenants = await this.prisma.tenant.findMany({
                where: {
                    isActive: true,
                    subscriptionEndsAt: {
                        lt: now,
                    },
                },
                select: {
                    id: true,
                    name: true,
                    members: {
                        select: { userId: true, role: true },
                    },
                },
            });

            if (expiredTenants.length === 0) {
                this.logger.debug('Subscription check finished. No expired tenants found.');
                return;
            }

            const expiredIds = expiredTenants.map((tenant) => tenant.id);

            await this.prisma.tenant.updateMany({
                where: { id: { in: expiredIds } },
                data: { isActive: false },
            });

            await this.prisma.analyticsLog.createMany({
                data: expiredTenants.map((tenant) => {
                    const adminMember = tenant.members.find(
                        (member) => member.role === 'OWNER' || member.role === 'ADMIN',
                    );
                    return {
                        event: 'SUBSCRIPTION_EXPIRED_AUTO',
                        userId: adminMember?.userId ?? tenant.members[0]?.userId ?? null,
                        metadata: {
                            tenantId: tenant.id,
                            tenantName: tenant.name,
                            reason: 'Cron job detected past due date',
                        },
                    };
                }),
            });

            const affectedUserIds = expiredTenants.flatMap((tenant) =>
                tenant.members.map((member) => member.userId),
            );
            await this.redis.invalidateUsersAuthCache(affectedUserIds);

            this.logger.log(
                `Subscription check finished. Deactivated ${expiredTenants.length} expired tenants.`,
            );
        } finally {
            if (lockToken) {
                await this.redis.releaseLock(SUBSCRIPTION_EXPIRATION_LOCK_KEY, lockToken);
            }
        }
    }

    // Run daily at 00:30 to purge expired sessions and password reset tokens
    @Cron('30 0 * * *')
    async handleExpiredSessionCleanup() {
        const lockToken = await this.redis.acquireLock(
            SESSION_CLEANUP_LOCK_KEY,
            CRON_LOCK_TTL_MS,
        );
        if (!lockToken && this.redis.isReady()) {
            this.logger.debug(
                'Skipping expired session cleanup: lock held by another replica.',
            );
            return;
        }

        try {
            const now = new Date();
            const [deletedSessions, deletedTokens] = await Promise.all([
                this.prisma.session.deleteMany({
                    where: { expiresAt: { lt: now } },
                }),
                this.prisma.passwordResetToken.deleteMany({
                    where: {
                        OR: [{ expiresAt: { lt: now } }, { used: true }],
                    },
                }),
            ]);

            this.logger.log(
                `Session cleanup finished. Purged ${deletedSessions.count} expired sessions and ${deletedTokens.count} expired/used reset tokens.`,
            );
        } finally {
            if (lockToken) {
                await this.redis.releaseLock(SESSION_CLEANUP_LOCK_KEY, lockToken);
            }
        }
    }
}

