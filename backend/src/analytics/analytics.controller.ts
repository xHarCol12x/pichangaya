import { Controller, Get, Query, UseGuards, Request } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { AnalyticsSummaryQueryDto } from './dto/analytics-summary-query.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireTenantGuard } from '../auth/require-tenant.guard';
import { PlanPermissionGuard, RequirePlanPermission } from '../plans/plan-permission.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';

@Controller('analytics')
@UseGuards(JwtAuthGuard, RequireTenantGuard, RolesGuard, PlanPermissionGuard)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AnalyticsController {
    constructor(private readonly analyticsService: AnalyticsService) { }

    @Get('dashboard')
    getDashboardStats(@Request() req) {
        return this.analyticsService.getDashboardStats(req.user.tenantId);
    }

    @RequirePlanPermission('canUsePredictiveAI')
    @Get('summary')
    getSummary(@Request() req, @Query() query: AnalyticsSummaryQueryDto) {
        return this.analyticsService.getSummary(req.user.tenantId, query.days, query.venueId);
    }

    @RequirePlanPermission('canUsePredictiveAI')
    @Get('prediction')
    getAiPrediction(@Request() req) {
        return this.analyticsService.getAiPrediction(req.user.tenantId);
    }
}

