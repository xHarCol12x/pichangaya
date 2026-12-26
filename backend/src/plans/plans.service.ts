import { ConflictException, Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreatePlanDto, UpdatePlanDto } from './dto/plan.dto';
import { RedisService } from '../redis/redis.service';

const ACTIVE_PLANS_CACHE_KEY = 'plans:active';
const ACTIVE_PLANS_CACHE_TTL_SECONDS = 300;

@Injectable()
export class PlansService {
    constructor(
        private prisma: PrismaService,
        private auditService: AuditService,
        @Optional() private redis?: RedisService,
    ) { }

    async findAllActive() {
        const cached = await this.redis?.getJson<any[]>(ACTIVE_PLANS_CACHE_KEY);
        if (cached) {
            return cached;
        }

        const plans = await this.prisma.subscriptionPlan.findMany({
            where: { isActive: true },
            orderBy: { priceMensual: 'asc' }
        });

        const normalizedPlans = plans.map((plan) => ({
            ...plan,
            priceMensual: Number(plan.priceMensual),
            priceAnual: Number(plan.priceAnual),
        }));

        await this.redis?.setJson(
            ACTIVE_PLANS_CACHE_KEY,
            normalizedPlans,
            ACTIVE_PLANS_CACHE_TTL_SECONDS,
        );

        return normalizedPlans;
    }

    async findAll() {
        return this.prisma.subscriptionPlan.findMany({
            orderBy: { priceMensual: 'asc' }
        });
    }

    async update(id: string, data: UpdatePlanDto, userId: string) {
        const plan = await this.prisma.subscriptionPlan.findUnique({ where: { id } });
        if (!plan) throw new NotFoundException('Plan no encontrado');

        // Tenants point to their plan by code: renaming one in use would leave them without a plan
        if (data.code !== undefined && data.code !== plan.code) {
            const tenants = await this.prisma.tenant.count({ where: { plan: plan.code } });
            if (tenants > 0) {
                throw new ConflictException(
                    `No se puede cambiar el código: ${tenants} empresa(s) usan este plan.`,
                );
            }
        }

        const updatedPlan = await this.prisma.subscriptionPlan.update({
            where: { id },
            data
        });

        await this.redis?.del(ACTIVE_PLANS_CACHE_KEY);

        await this.auditService.log(
            'PLAN_UPDATED',
            updatedPlan.id,
            'SubscriptionPlan',
            userId,
            { oldCode: plan.code, newCode: updatedPlan.code, changes: data }
        );

        return updatedPlan;
    }

    async create(data: CreatePlanDto, userId: string) {
        const existing = await this.prisma.subscriptionPlan.findUnique({ where: { code: data.code } });
        if (existing) throw new BadRequestException('El código del plan ya existe');

        const newPlan = await this.prisma.subscriptionPlan.create({
            data
        });

        await this.redis?.del(ACTIVE_PLANS_CACHE_KEY);

        await this.auditService.log(
            'PLAN_CREATED',
            newPlan.id,
            'SubscriptionPlan',
            userId,
            { planCode: newPlan.code, initialData: data }
        );

        return newPlan;
    }
}
