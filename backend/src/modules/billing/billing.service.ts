import { Prisma } from '@prisma/client';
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

    /**
     * Time already paid for, expressed in the new plan. A plan change converts it by monthly price,
     * so the credit keeps its value. Time left on a free or removed plan is kept as is.
     */
    private async remainingCreditMs(
        tx: Prisma.TransactionClient,
        tenant: { plan: string; subscriptionEndsAt: Date | null },
        newPlanCode: string,
        now: Date,
    ): Promise<number> {
        const remainingMs = tenant.subscriptionEndsAt
            ? Math.max(0, tenant.subscriptionEndsAt.getTime() - now.getTime())
            : 0;
        if (remainingMs === 0 || tenant.plan === newPlanCode) {
            return remainingMs;
        }

        const plans = await tx.subscriptionPlan.findMany({
            where: { code: { in: [tenant.plan, newPlanCode] } },
            select: { code: true, priceMensual: true },
        });
        const priceOf = (code: string) =>
            Number(plans.find((plan) => plan.code === code)?.priceMensual ?? 0);
        const currentPrice = priceOf(tenant.plan);
        const newPrice = priceOf(newPlanCode);
        return currentPrice > 0 && newPrice > 0
            ? Math.round((remainingMs * currentPrice) / newPrice)
            : remainingMs;
    }

    async activatePlanForTenant(
        tenantId: string,
        planCode: string,
        paymentData: { amount: number; transactionId: string; source: string; userId: string },
        webhookData?: { webhookId: string; type?: string; payload?: any },
        interval: 'mensual' | 'anual' = 'mensual',
    ) {
        this.logger.log(`Activando plan ${planCode} (${interval}) para tenant ${tenantId}`);

        const updatedTenant = await this.prisma.$transaction(async (tx) => {
            // Payments of one tenant must queue here: each one extends the date the previous one left.
            await tx.$queryRaw`SELECT id FROM "Tenant" WHERE id = ${tenantId} FOR UPDATE`;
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

            // 2. Extend from now plus the time already paid for
            const now = new Date();
            const creditMs = await this.remainingCreditMs(tx, tenant, planCode, now);
            const nextEndDate = new Date(now.getTime() + creditMs);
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

