import { ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { PlanAccessService } from '../plans/plan-access.service';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateTenantDto, UpdateTenantSubscriptionDto } from './dto/tenant-admin.dto';
import { permissionOverrides, replacePermissionOverrides } from './feature-overrides.util';

const RECENT_BOOKINGS = 5;
const TENANT_ADMIN_ROLES = ['OWNER', 'ADMIN'];

/** The oldest administrator is the contact shown for the tenant. */
const CONTACT_SELECT = {
    where: { role: { in: TENANT_ADMIN_ROLES } },
    orderBy: { createdAt: 'asc' },
    take: 1,
    select: { user: { select: { email: true, featureOverrides: true } } },
} satisfies Prisma.Tenant$membersArgs;

const SUBSCRIPTION_SELECT = {
    id: true,
    name: true,
    isActive: true,
    plan: true,
    subscriptionEndsAt: true,
    updatedAt: true,
} satisfies Prisma.TenantSelect;

type Contact = { user: { email: string; featureOverrides: unknown } };

function contactFields(members: Contact[]) {
    const user = members[0]?.user;
    return { email: user?.email ?? null, featureOverrides: permissionOverrides(user?.featureOverrides) };
}

/** Customer management for super admins. */
@Injectable()
export class TenantsAdminService {
    constructor(
        private prisma: PrismaService,
        private planAccess: PlanAccessService,
        private audit: AuditService,
        @Optional() private redis?: RedisService,
    ) { }

    async findAll() {
        const tenants = await this.prisma.tenant.findMany({
            include: {
                members: CONTACT_SELECT,
                _count: { select: { venues: { where: { deletedAt: null } }, members: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
        return tenants.map(({ members, ...tenant }) => ({ ...tenant, ...contactFields(members) }));
    }

    async findOne(id: string) {
        const ofTenant = { deletedAt: null, field: { venue: { tenantId: id } } };
        const [tenant, bookings, bookingCount] = await Promise.all([
            this.prisma.tenant.findUnique({
                where: { id },
                include: {
                    members: CONTACT_SELECT,
                    venues: {
                        where: { deletedAt: null },
                        select: {
                            id: true,
                            name: true,
                            address: true,
                            _count: { select: { fields: { where: { deletedAt: null } } } },
                        },
                    },
                    _count: { select: { venues: { where: { deletedAt: null } }, members: true } },
                },
            }),
            this.prisma.booking.findMany({
                where: ofTenant,
                select: { id: true, totalPrice: true, status: true, createdAt: true },
                orderBy: { createdAt: 'desc' },
                take: RECENT_BOOKINGS,
            }),
            this.prisma.booking.count({ where: ofTenant }),
        ]);
        if (!tenant) {
            throw new NotFoundException('Empresa no encontrada.');
        }
        const { members, _count, ...rest } = tenant;
        return {
            ...rest,
            ...contactFields(members),
            bookings,
            _count: { ..._count, bookings: bookingCount },
        };
    }

    async getStats(id: string) {
        const active = { deletedAt: null };
        const [tenant, venues, fields, bookings, clients, revenue] = await Promise.all([
            this.prisma.tenant.findUnique({ where: { id }, select: { id: true } }),
            this.prisma.venue.count({ where: { ...active, tenantId: id } }),
            this.prisma.field.count({ where: { ...active, venue: { ...active, tenantId: id } } }),
            this.prisma.booking.count({ where: { ...active, field: { venue: { tenantId: id } } } }),
            this.prisma.client.count({ where: { ...active, venue: { ...active, tenantId: id } } }),
            this.prisma.booking.aggregate({
                where: { ...active, status: 'CONFIRMED', field: { venue: { tenantId: id } } },
                _sum: { totalPrice: true },
            }),
        ]);
        if (!tenant) {
            throw new NotFoundException('Empresa no encontrada.');
        }
        return { venues, fields, bookings, clients, revenue: Number(revenue._sum.totalPrice ?? 0) };
    }

    async create(data: CreateTenantDto, actorId: string) {
        await this.planAccess.assertPlanExists(data.plan);
        const email = data.email.trim();
        if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
            throw new ConflictException('Este correo ya tiene una cuenta registrada.');
        }

        const password = await bcrypt.hash(data.passwordStr, 10);
        const subscriptionEndsAt = data.subscriptionEndsAt ? new Date(data.subscriptionEndsAt) : null;
        const tenant = await this.prisma.$transaction(async (tx) => {
            const created = await tx.tenant.create({
                data: { name: data.name, plan: data.plan, subscriptionEndsAt },
                select: { ...SUBSCRIPTION_SELECT, createdAt: true },
            });
            await tx.user.create({
                data: {
                    email,
                    password,
                    name: data.name,
                    role: 'ADMIN',
                    plan: data.plan,
                    subscriptionEndsAt,
                    memberships: { create: { role: 'ADMIN', tenantId: created.id } },
                },
            });
            return created;
        });

        await this.audit.log('TENANT_CREATED', tenant.id, 'Tenant', actorId, {
            email,
            plan: tenant.plan,
            subscriptionEndsAt,
        });
        return { ...tenant, email, featureOverrides: {} };
    }

    async updateSubscription(id: string, data: UpdateTenantSubscriptionDto, actorId: string) {
        if (data.plan !== undefined) {
            await this.planAccess.assertPlanExists(data.plan);
        }

        const { before, after, memberIds } = await this.prisma.$transaction(async (tx) => {
            // Payments take this same lock: without it, one of the two changes would be lost
            await tx.$queryRaw`SELECT id FROM "Tenant" WHERE id = ${id} FOR UPDATE`;
            const tenant = await tx.tenant.findUnique({ where: { id }, select: SUBSCRIPTION_SELECT });
            if (!tenant) {
                throw new NotFoundException('Empresa no encontrada.');
            }

            const members = await tx.tenantMembership.findMany({
                where: { tenantId: id },
                select: { userId: true, role: true, user: { select: { featureOverrides: true } } },
            });
            if (data.featureOverrides !== undefined) {
                for (const member of members.filter((m) => TENANT_ADMIN_ROLES.includes(m.role))) {
                    await tx.user.update({
                        where: { id: member.userId },
                        data: {
                            featureOverrides: replacePermissionOverrides(
                                member.user.featureOverrides,
                                data.featureOverrides,
                            ),
                        },
                    });
                }
            }

            const updated = await tx.tenant.update({
                where: { id },
                data: {
                    plan: data.plan,
                    isActive: data.isActive,
                    subscriptionEndsAt: this.nextEndDate(tenant.subscriptionEndsAt, data),
                },
                select: SUBSCRIPTION_SELECT,
            });
            return { before: tenant, after: updated, memberIds: members.map((m) => m.userId) };
        });

        await this.redis?.invalidateUsersAuthCache(memberIds);
        await this.audit.log('TENANT_SUBSCRIPTION_UPDATED', id, 'Tenant', actorId, {
            before,
            after,
            changes: data,
        });
        return after;
    }

    /** Undefined leaves the date as it is; null means the subscription never ends. */
    private nextEndDate(current: Date | null, data: UpdateTenantSubscriptionDto): Date | null | undefined {
        if (data.extendDays) {
            const extended = new Date(Math.max(current?.getTime() ?? 0, Date.now()));
            extended.setDate(extended.getDate() + data.extendDays);
            return extended;
        }
        if (data.subscriptionEndsAt === undefined) return undefined;
        return data.subscriptionEndsAt ? new Date(data.subscriptionEndsAt) : null;
    }
}
