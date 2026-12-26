import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

export type PlanPermission = 'canDeleteBookings' | 'canUsePredictiveAI';

const FULL_ACCESS_PLANS = new Set(['PRO', 'ENTERPRISE']);

/** Monthly booking limits for plans that do not define `permissions.limitBookings`. */
const DEFAULT_MONTHLY_BOOKING_LIMITS: Record<string, number> = {
    FREE_TRIAL: 50,
    STARTER: 50,
    BASIC: 200,
};

function toRecord(raw: unknown): Record<string, unknown> {
    let value = raw;
    if (typeof value === 'string') {
        try {
            value = JSON.parse(value);
        } catch {
            return {};
        }
    }
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

/** Resolves what a tenant may do under its plan, with the same rules the dashboard shows. */
@Injectable()
export class PlanAccessService {
    constructor(private prisma: PrismaService) { }

    async hasPermission(tenantId: string, permission: PlanPermission): Promise<boolean> {
        const tenant = await this.prisma.tenant.findUnique({
            where: { id: tenantId },
            select: {
                plan: true,
                // Super admin overrides are stored on the tenant's administrators.
                members: {
                    where: { role: { in: ['OWNER', 'ADMIN'] } },
                    select: { user: { select: { featureOverrides: true } } },
                },
            },
        });
        if (!tenant) {
            return false;
        }
        if (
            FULL_ACCESS_PLANS.has(tenant.plan.toUpperCase()) ||
            tenant.members.some((m) => toRecord(m.user.featureOverrides)[permission] === true)
        ) {
            return true;
        }
        return (await this.getPlanPermissions(tenant.plan))[permission] === true;
    }

    /** `onlyActive` is for customers choosing a plan; a super admin may also assign retired ones. */
    async assertPlanExists(code: string, { onlyActive = false } = {}): Promise<void> {
        const plan = await this.prisma.subscriptionPlan.findUnique({
            where: { code },
            select: { isActive: true },
        });
        if (!plan || (onlyActive && !plan.isActive)) {
            throw new BadRequestException('El plan seleccionado no existe o no está disponible.');
        }
    }

    /** Returns null when the plan has no limit. */
    async getMonthlyBookingLimit(tenantId: string): Promise<number | null> {
        const tenant = await this.prisma.tenant.findUnique({
            where: { id: tenantId },
            select: { plan: true },
        });
        if (!tenant) {
            return null;
        }
        const { limitBookings } = await this.getPlanPermissions(tenant.plan);
        if (typeof limitBookings === 'number' && Number.isFinite(limitBookings)) {
            return limitBookings;
        }
        return DEFAULT_MONTHLY_BOOKING_LIMITS[tenant.plan.toUpperCase()] ?? null;
    }

    private async getPlanPermissions(code: string): Promise<Record<string, unknown>> {
        const plan = await this.prisma.subscriptionPlan.findUnique({
            where: { code },
            select: { permissions: true },
        });
        return toRecord(plan?.permissions);
    }
}
