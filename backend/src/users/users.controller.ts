import { Controller, Get, Patch, Post, Param, Body, UseGuards, Request } from '@nestjs/common';
import { UsersService } from './users.service';
import { TenantsAdminService } from './tenants-admin.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AllowInactiveSubscription } from '../auth/allow-inactive-subscription.decorator';
import { Role } from '@prisma/client';

import { UpdateSettingsDto } from './dto/update-settings.dto';
import { CreateTenantDto, UpdateTenantSubscriptionDto } from './dto/tenant-admin.dto';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
    constructor(
        private readonly usersService: UsersService,
        private readonly tenantsAdmin: TenantsAdminService,
    ) { }

    @Get()
    @Roles(Role.SUPER_ADMIN)
    findAll() {
        return this.usersService.findAll();
    }

    // GET /users/me — authenticated user profile
    @AllowInactiveSubscription()
    @Get('me')
    getMe(@Request() req: any) {
        return this.usersService.findMe(req.user.userId);
    }

    // PATCH /users/settings — actualizar ajustes del usuario (ej: dashboardLayout)
    @Patch('settings')
    updateSettings(@Request() req: any, @Body() body: UpdateSettingsDto) {
        return this.usersService.updateMySettings(req.user.userId, body);
    }

    @Get('tenants')
    @Roles(Role.SUPER_ADMIN)
    findTenants() {
        return this.tenantsAdmin.findAll();
    }

    @Post('tenants/manual')
    @Roles(Role.SUPER_ADMIN)
    createTenant(@Body() body: CreateTenantDto, @Request() req: any) {
        return this.tenantsAdmin.create(body, req.user.userId);
    }

    @Get('tenants/:id')
    @Roles(Role.SUPER_ADMIN)
    findTenantById(@Param('id') id: string) {
        return this.tenantsAdmin.findOne(id);
    }

    @Get('tenants/:id/stats')
    @Roles(Role.SUPER_ADMIN)
    getTenantStats(@Param('id') id: string) {
        return this.tenantsAdmin.getStats(id);
    }

    @Patch('tenants/:id/subscription')
    @Roles(Role.SUPER_ADMIN)
    updateSubscription(
        @Param('id') id: string,
        @Body() body: UpdateTenantSubscriptionDto,
        @Request() req: any,
    ) {
        return this.tenantsAdmin.updateSubscription(id, body, req.user.userId);
    }
}
