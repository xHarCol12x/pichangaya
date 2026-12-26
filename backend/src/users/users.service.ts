import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { User, Prisma } from '@prisma/client';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class UsersService {
    constructor(
        private prisma: PrismaService,
        @Optional() private redis?: RedisService,
    ) { }

    private parseFeatureOverrides(raw: unknown): Record<string, any> {
        if (!raw) return {};
        if (typeof raw === 'string') {
            try {
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
            } catch {
                return {};
            }
        }
        if (typeof raw === 'object' && !Array.isArray(raw)) {
            return { ...(raw as Record<string, any>) };
        }
        return {};
    }

    async findAll(): Promise<User[]> {
        return this.prisma.user.findMany({
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                createdAt: true,
                updatedAt: true,
                password: false,
            } as any
        }) as unknown as Promise<User[]>;
    }

    async findMe(id: string) {
        const user = await this.prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                isActive: true,
                subscriptionEndsAt: true,
                featureOverrides: true,
                plan: true,
                themePreference: true,
                emailNotifications: true,
                memberships: {
                    include: {
                        tenant: true,
                    },
                },
            },
        });
        if (!user) return null;

        const primaryTenant = user.memberships[0]?.tenant ?? null;
        const useTenantSource = user.role !== 'SUPER_ADMIN' && Boolean(primaryTenant);

        const effectivePlan = useTenantSource ? primaryTenant!.plan : user.plan;
        const effectiveSubscriptionEndsAt = useTenantSource
            ? primaryTenant!.subscriptionEndsAt
            : user.subscriptionEndsAt;
        const isActuallyActive = useTenantSource
            ? this.calculateEffectiveStatus(primaryTenant!)
            : this.calculateEffectiveStatus(user);

        const planPermissions = await this.resolvePlanPermissions(effectivePlan);
        const overrides = this.parseFeatureOverrides(user.featureOverrides);

        return {
            ...user,
            plan: effectivePlan,
            isActive: isActuallyActive,
            subscriptionEndsAt: effectiveSubscriptionEndsAt,
            tenantId: primaryTenant?.id ?? null,
            featureOverrides: overrides,
            planPermissions,
            tenants: user.memberships.map((m) => ({
                id: m.tenantId,
                name: m.tenant.name,
                role: m.role,
                isActive: m.tenant.isActive,
                plan: m.tenant.plan,
                subscriptionEndsAt: m.tenant.subscriptionEndsAt,
            })),
        };
    }

    /**
     * Centralized logic to determine if a user is active based on isActive flag and subscription date.
     */
    calculateEffectiveStatus(user: { isActive: boolean; subscriptionEndsAt: Date | null }): boolean {
        if (!user.isActive) return false;
        if (user.subscriptionEndsAt) {
            const now = new Date();
            if (new Date(user.subscriptionEndsAt) <= now) {
                return false;
            }
        }
        return true;
    }

    /**
     * Resolves permissions for a given plan code.
     */
    async resolvePlanPermissions(planCode: string | null): Promise<any> {
        if (!planCode) return {};
        try {
            const planObj = await this.prisma.subscriptionPlan.findUnique({ where: { code: planCode } });
            return planObj?.permissions || {};
        } catch (e) {
            console.error('[STABILITY-LOG] Error fetching plan permissions:', e);
            return {};
        }
    }

    async findTenants() {
        return this.prisma.tenant.findMany({
            include: {
                _count: { select: { venues: true, members: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
    }

    async findTenantById(id: string) {
        return this.prisma.tenant.findUnique({
            where: { id },
            include: {
                venues: {
                    select: {
                        id: true,
                        name: true,
                        address: true,
                        _count: { select: { fields: true } }
                    }
                },
                members: {
                    include: {
                        user: {
                            select: { id: true, email: true, name: true, role: true }
                        }
                    }
                },
                _count: {
                    select: {
                        venues: true,
                        members: true,
                    }
                }
            }
        });
    }

    async updateTenantSubscription(id: string, data: {
        plan?: string;
        isActive?: boolean;
        subscriptionEndsAt?: string | null;
        extendDays?: number;
        featureOverrides?: Record<string, any>;
    }) {
        const tenant = await this.prisma.tenant.findUnique({ where: { id } });
        if (!tenant) {
            throw new NotFoundException('Tenant no encontrado');
        }

        const updateData: any = {};

        if (data.plan !== undefined) updateData.plan = data.plan;
        if (data.isActive !== undefined) updateData.isActive = data.isActive;

        if (data.subscriptionEndsAt !== undefined) {
            updateData.subscriptionEndsAt = data.subscriptionEndsAt
                ? new Date(data.subscriptionEndsAt)
                : null;
        }

        if (data.extendDays && data.extendDays > 0) {
            const base = tenant.subscriptionEndsAt && tenant.subscriptionEndsAt > new Date()
                ? tenant.subscriptionEndsAt
                : new Date();
            const extended = new Date(base);
            extended.setDate(extended.getDate() + data.extendDays);
            updateData.subscriptionEndsAt = extended;
        }

        if (data.featureOverrides !== undefined) {
            const incomingOverrides = this.parseFeatureOverrides(data.featureOverrides);
            const adminMembers = await this.prisma.tenantMembership.findMany({
                where: {
                    tenantId: id,
                    role: { in: ['OWNER', 'ADMIN'] },
                },
                include: {
                    user: {
                        select: { id: true, featureOverrides: true },
                    },
                },
            });

            for (const member of adminMembers) {
                const existingOverrides = this.parseFeatureOverrides(member.user.featureOverrides);
                const mergedOverrides: Record<string, any> = {
                    ...incomingOverrides,
                };
                if (existingOverrides.dashboardLayouts !== undefined && mergedOverrides.dashboardLayouts === undefined) {
                    mergedOverrides.dashboardLayouts = existingOverrides.dashboardLayouts;
                }
                if (existingOverrides.dashboardVersion !== undefined && mergedOverrides.dashboardVersion === undefined) {
                    mergedOverrides.dashboardVersion = existingOverrides.dashboardVersion;
                }
                await this.prisma.user.update({
                    where: { id: member.user.id },
                    data: { featureOverrides: mergedOverrides },
                });
            }
        }

        const updatedTenant = await this.prisma.tenant.update({
            where: { id },
            data: updateData,
            select: {
                id: true,
                name: true,
                isActive: true,
                plan: true,
                subscriptionEndsAt: true,
                updatedAt: true,
            },
        });

        const members = await this.prisma.tenantMembership.findMany({
            where: { tenantId: id },
            select: { userId: true },
        });
        await this.redis?.invalidateUsersAuthCache(members.map((m) => m.userId));

        return updatedTenant;
    }


    async findOne(email: string): Promise<User | null> {
        return this.prisma.user.findUnique({ where: { email } });
    }

    async findById(id: string): Promise<User | null> {
        return this.prisma.user.findUnique({ where: { id } });
    }

    async create(data: Prisma.UserCreateInput): Promise<User> {
        return this.prisma.user.create({ data });
    }

    async updateMySettings(id: string, data: UpdateSettingsDto) {
        const updateData: Prisma.UserUpdateInput = {};

        if (data.name !== undefined) {
            updateData.name = data.name;
        }

        if (data.themePreference != null) {
            updateData.themePreference = data.themePreference;
        }

        if (data.emailNotifications != null) {
            updateData.emailNotifications = data.emailNotifications;
        }

        if (data.dashboardLayouts !== undefined || data.dashboardVersion !== undefined) {
            const existingUser = await this.prisma.user.findUnique({
                where: { id },
                select: { featureOverrides: true },
            });

            const existingOverrides = this.parseFeatureOverrides(existingUser?.featureOverrides);
            const mergedOverrides: Record<string, any> = {
                ...existingOverrides,
            };

            if (data.dashboardLayouts !== undefined) {
                mergedOverrides.dashboardLayouts = data.dashboardLayouts;
            }
            if (data.dashboardVersion !== undefined) {
                mergedOverrides.dashboardVersion = data.dashboardVersion;
            }

            updateData.featureOverrides = mergedOverrides;
        }

        return this.prisma.user.update({
            where: { id },
            data: updateData,
            select: {
                id: true,
                name: true,
                themePreference: true,
                emailNotifications: true,
                featureOverrides: true,
                updatedAt: true,
            },
        });
    }
}
