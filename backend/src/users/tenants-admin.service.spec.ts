import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { TenantsAdminService } from './tenants-admin.service';

describe('TenantsAdminService', () => {
    const DAY_MS = 86_400_000;
    const tenant = {
        id: 't-1', name: 'Club', isActive: true, plan: 'BASIC',
        subscriptionEndsAt: new Date(Date.now() + 10 * DAY_MS), updatedAt: new Date(),
    };

    const build = () => {
        const calls: string[] = [];
        const prisma: any = {
            $queryRaw: jest.fn(async () => { calls.push('lock'); }),
            tenant: {
                findMany: jest.fn(),
                findUnique: jest.fn(async () => { calls.push('read'); return tenant; }),
                update: jest.fn(async ({ data }: any) => ({ ...tenant, ...data })),
                create: jest.fn(async ({ data }: any) => ({ ...tenant, ...data })),
            },
            user: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn(), create: jest.fn() },
            tenantMembership: {
                findMany: jest.fn().mockResolvedValue([
                    { userId: 'admin', role: 'ADMIN', user: { featureOverrides: { old: true, dashboardVersion: '9' } } },
                    { userId: 'staff', role: 'MEMBER', user: { featureOverrides: {} } },
                ]),
            },
        };
        prisma.$transaction = jest.fn((fn: any) => fn(prisma));
        const planAccess = { assertPlanExists: jest.fn() };
        const audit = { log: jest.fn() };
        const redis = { invalidateUsersAuthCache: jest.fn() };
        const service = new TenantsAdminService(prisma, planAccess as any, audit as any, redis as any);
        return { service, prisma, planAccess, audit, redis, calls };
    };

    it('locks the tenant before reading the date it extends', async () => {
        const { service, prisma, calls } = build();
        await service.updateSubscription('t-1', { extendDays: 30 }, 'root');
        expect(calls).toEqual(['lock', 'read']);
        const { subscriptionEndsAt } = prisma.tenant.update.mock.calls[0][0].data;
        const days = (subscriptionEndsAt.getTime() - tenant.subscriptionEndsAt.getTime()) / DAY_MS;
        expect(Math.round(days)).toBe(30);
    });

    it('refuses a plan that does not exist without writing', async () => {
        const { service, prisma, planAccess } = build();
        planAccess.assertPlanExists.mockRejectedValue(new BadRequestException());
        await expect(service.updateSubscription('t-1', { plan: 'NOPE' }, 'root')).rejects.toThrow(BadRequestException);
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('records who changed the subscription and refreshes every member', async () => {
        const { service, audit, redis } = build();
        await service.updateSubscription('t-1', { isActive: false }, 'root');
        expect(audit.log).toHaveBeenCalledWith(
            'TENANT_SUBSCRIPTION_UPDATED', 't-1', 'Tenant', 'root',
            expect.objectContaining({ changes: { isActive: false } }),
        );
        expect(redis.invalidateUsersAuthCache).toHaveBeenCalledWith(['admin', 'staff']);
    });

    it('replaces permissions of administrators only and keeps their dashboard', async () => {
        const { service, prisma } = build();
        await service.updateSubscription('t-1', { featureOverrides: { canUseAI: true } }, 'root');
        expect(prisma.user.update).toHaveBeenCalledTimes(1);
        expect(prisma.user.update).toHaveBeenCalledWith({
            where: { id: 'admin' },
            data: { featureOverrides: { canUseAI: true, dashboardVersion: '9' } },
        });
    });

    it('answers 404 for an unknown tenant', async () => {
        const { service, prisma } = build();
        prisma.tenant.findUnique.mockResolvedValue(null);
        await expect(service.updateSubscription('x', { isActive: true }, 'root')).rejects.toThrow(NotFoundException);
    });

    const newTenant = {
        name: 'Nuevo', email: 'nuevo@club.pe', passwordStr: 'initial-pass', plan: 'PRO', subscriptionEndsAt: null,
    };

    it('creates the tenant with its administrator and never returns or audits the password', async () => {
        const { service, prisma, audit } = build();
        const result = await service.create(newTenant, 'root');
        const { data } = prisma.user.create.mock.calls[0][0];
        expect(data.password).not.toBe('initial-pass');
        expect(data.memberships.create).toEqual({ role: 'ADMIN', tenantId: 't-1' });
        expect(result).toMatchObject({ email: 'nuevo@club.pe', plan: 'PRO' });
        expect(JSON.stringify([result, audit.log.mock.calls])).not.toContain('initial-pass');
    });

    it('refuses an email that already has an account', async () => {
        const { service, prisma } = build();
        prisma.user.findUnique.mockResolvedValue({ id: 'u' });
        await expect(service.create(newTenant, 'root')).rejects.toThrow(ConflictException);
    });
});
