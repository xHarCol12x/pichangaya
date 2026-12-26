import {
    Injectable,
    Logger,
    NotFoundException,
    OnModuleDestroy,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma.service';
import * as webpush from 'web-push';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RedisService } from '../redis/redis.service';

export const NOTIFICATIONS_PUBSUB_CHANNEL = 'pichangaya:notifications';

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
const isWebPushConfigured = Boolean(vapidPublicKey && vapidPrivateKey);

if (isWebPushConfigured) {
    webpush.setVapidDetails(
        'mailto:admin@pichangalibre.xyz',
        vapidPublicKey!,
        vapidPrivateKey!,
    );
}

export interface NotificationPayload {
    title: string;
    body: string;
    url?: string;
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(NotificationsService.name);
    private unsubscribePubSub: (() => void) | null = null;

    constructor(
        private prisma: PrismaService,
        private eventEmitter: EventEmitter2,
        @Optional() private redis?: RedisService,
        @Optional() @InjectQueue('notifications-queue') private notificationsQueue?: Queue,
    ) { }

    async onModuleInit() {
        if (!this.redis) return;
        this.unsubscribePubSub = await this.redis.subscribe(
            NOTIFICATIONS_PUBSUB_CHANNEL,
            (rawMessage: string) => {
                try {
                    const parsed = JSON.parse(rawMessage) as {
                        userId?: string;
                        payload?: NotificationPayload;
                    };
                    if (parsed?.userId && parsed?.payload) {
                        this.eventEmitter.emit(
                            `notification.${parsed.userId}`,
                            parsed.payload,
                        );
                    }
                } catch (err: any) {
                    this.logger.warn(
                        `Invalid notification pub/sub message received: ${err?.message || err}`,
                    );
                }
            },
        );
    }

    onModuleDestroy() {
        if (this.unsubscribePubSub) {
            this.unsubscribePubSub();
            this.unsubscribePubSub = null;
        }
    }

    /** Store or update a push subscription for a user */
    async subscribe(userId: string, subscription: { endpoint: string; keys: { p256dh: string; auth: string } }) {
        return this.prisma.pushSubscription.upsert({
            where: { endpoint: subscription.endpoint },
            update: { userId, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
            create: {
                userId,
                endpoint: subscription.endpoint,
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
            },
        });
    }

    /** Remove a subscription (user unsubscribed) */
    async unsubscribe(userId: string, endpoint: string) {
        return this.prisma.pushSubscription.deleteMany({ where: { endpoint, userId } });
    }

    /** Validate target user exists and inject notification */
    async injectNotification(payload: { userId: string; title: string; content: string; url?: string }) {
        const user = await this.prisma.user.findUnique({
            where: { id: payload.userId },
            select: { id: true },
        });
        if (!user) {
            throw new NotFoundException('Usuario no encontrado');
        }

        return this.sendToUser(payload.userId, {
            title: payload.title,
            body: payload.content,
            url: payload.url,
        });
    }

    /** Publish SSE across replicas via Redis Pub/Sub and enqueue Web Push delivery */
    async sendToUser(userId: string, payload: NotificationPayload) {
        // 1. Broadcast SSE event via Redis Pub/Sub (falling back to local EventEmitter if Redis is unavailable)
        const published = await this.redis?.publish(NOTIFICATIONS_PUBSUB_CHANNEL, {
            userId,
            payload,
        });
        if (!published) {
            this.eventEmitter.emit(`notification.${userId}`, payload);
        }

        // 2. Enqueue Background Web Push delivery onto BullMQ
        if (this.notificationsQueue) {
            try {
                await this.notificationsQueue.add('web-push', { userId, payload });
                return { queued: true };
            } catch (err: any) {
                this.logger.warn(
                    `Failed to enqueue web-push job for user ${userId}, falling back to direct delivery: ${err?.message || err}`,
                );
                return this.deliverWebPush(userId, payload);
            }
        }

        return this.deliverWebPush(userId, payload);
    }

    /** Deliver Web Push notifications directly (invoked by NotificationsProcessor or fallback) */
    async deliverWebPush(userId: string, payload: NotificationPayload) {
        if (!isWebPushConfigured) return [];

        const subs = await this.prisma.pushSubscription.findMany({ where: { userId } });
        if (subs.length === 0) return [];

        const message = JSON.stringify(payload);
        const results = await Promise.allSettled(
            subs.map((sub) =>
                webpush
                    .sendNotification(
                        {
                            endpoint: sub.endpoint,
                            keys: { p256dh: sub.p256dh, auth: sub.auth },
                        },
                        message,
                    )
                    .catch(async (err) => {
                        // Prune expired/invalid subscriptions (HTTP 410 Gone or 404 Not Found)
                        if (err?.statusCode === 410 || err?.statusCode === 404) {
                            await this.prisma.pushSubscription.deleteMany({
                                where: { id: sub.id },
                            });
                        }
                        throw err;
                    }),
            ),
        );
        return results;
    }

    /** Broadcast a push to ALL subscriptions of users who are OWNERS/ADMINS of a given tenant */
    async notifyTenantAdmins(tenantId: string, payload: NotificationPayload) {
        const members = await this.prisma.tenantMembership.findMany({
            where: { tenantId, role: { in: ['OWNER', 'ADMIN'] } },
            select: { userId: true }
        });

        const results = await Promise.all(
            members.map(member => this.sendToUser(member.userId, payload))
        );
        return results.flat();
    }
}

