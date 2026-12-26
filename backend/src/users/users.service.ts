import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { User, Prisma } from '@prisma/client';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { parseFeatureOverrides } from './feature-overrides.util';

@Injectable()
export class UsersService {
    private readonly logger = new Logger(UsersService.name);

    constructor(private prisma: PrismaService) { }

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
        const overrides = parseFeatureOverrides(user.featureOverrides);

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
            this.logger.error('Could not read plan permissions', e instanceof Error ? e.stack : e);
            return {};
        }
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

            const existingOverrides = parseFeatureOverrides(existingUser?.featureOverrides);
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
