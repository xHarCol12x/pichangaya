import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { AuditService } from '../../audit/audit.service';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class BillingService {
    private readonly logger = new Logger(BillingService.name);

    constructor(
        private prisma: PrismaService,
        private audit: AuditService,
        @Optional() private redis?: RedisService,
    ) { }

    async activatePlanForTenant(
        tenantId: string,
        planCode: string,
        paymentData: { amount: number; transactionId: string; source: string; userId: string },
        webhookData?: { webhookId: string; type?: string; payload?: any },
        interval: 'mensual' | 'anual' = 'mensual',
    ) {
        this.logger.log(`Activando plan ${planCode} (${interval}) para tenant ${tenantId}`);

        const updatedTenant = await this.prisma.$transaction(async (tx) => {
            const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
            if (!tenant) {
                throw new NotFoundException('Tenant no encontrado');
            }

            // 1. Atomic webhook idempotency guard inside the same transaction
            if (webhookData) {
                await tx.processedWebhook.create({
                    data: {
                        webhookId: webhookData.webhookId,
                        source: paymentData.source,
                        type: webhookData.type,
                        payload: webhookData.payload as any,
                    },
                });
            }

            // 2. Extend subscriptionEndsAt from max(now, tenant.subscriptionEndsAt)
            const now = new Date();
            const baseDate =
                tenant.subscriptionEndsAt && new Date(tenant.subscriptionEndsAt) > now
                    ? new Date(tenant.subscriptionEndsAt)
                    : now;
            const nextEndDate = new Date(baseDate);
            if (interval === 'anual') {
                nextEndDate.setFullYear(nextEndDate.getFullYear() + 1);
            } else {
                nextEndDate.setMonth(nextEndDate.getMonth() + 1);
            }

            // 3. Update Tenant status and current plan
            const tenantResult = await tx.tenant.update({
                where: { id: tenantId },
                data: {
                    plan: planCode,
                    isActive: true,
                    subscriptionEndsAt: nextEndDate,
                },
            });

            // 4. Record the payment linked to the user who paid
            await tx.payment.create({
                data: {
                    amount: paymentData.amount,
                    status: 'SUCCESS',
                    transactionId: paymentData.transactionId,
                    userId: paymentData.userId,
                    planCode: planCode,
                },
            });

            // 5. Create a Subscription history record
            await tx.subscription.create({
                data: {
                    userId: paymentData.userId,
                    planCode: planCode,
                    startDate: now,
                    endDate: nextEndDate,
                    status: 'ACTIVE',
                },
            });

            return tenantResult;
        });

        // 6. Invalidate auth cache for all members of this tenant
        const members = await this.prisma.tenantMembership.findMany({
            where: { tenantId },
            select: { userId: true },
        });
        await this.redis?.invalidateUsersAuthCache([
            paymentData.userId,
            ...members.map((m) => m.userId),
        ]);

        // 7. Audit the activation: (action, entityId, entityType, userId, details)
        await this.audit.log(
            'PLAN_ACTIVATED',
            tenantId,
            'Tenant',
            paymentData.userId,
            {
                planCode,
                interval,
                transactionId: paymentData.transactionId,
                source: paymentData.source,
            },
        );

        return updatedTenant;
    }

    async getBillingHistory(tenantId: string) {
        return this.prisma.payment.findMany({
            where: { user: { memberships: { some: { tenantId } } } },
            orderBy: { createdAt: 'desc' }
        });
    }
}

