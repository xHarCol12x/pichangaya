import { Controller, Post, Body, Req, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { MercadoPagoService } from './mercadopago.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RequireTenantGuard } from '../../auth/require-tenant.guard';
import { TenantRoles, TenantRolesGuard } from '../../auth/tenant-roles.guard';
import { AllowInactiveSubscription } from '../../auth/allow-inactive-subscription.decorator';
import { CreateCheckoutDto } from './dto/create-checkout.dto';

@Controller('mercadopago')
export class MercadoPagoController {
    constructor(private readonly mpService: MercadoPagoService) { }

    @UseGuards(JwtAuthGuard, RequireTenantGuard, TenantRolesGuard)
    @TenantRoles('OWNER', 'ADMIN')
    @AllowInactiveSubscription()
    @Post('create-preference')
    async createPreference(
        @Req() req: any,
        @Body() body: CreateCheckoutDto,
    ) {
        return this.mpService.createPreference(
            req.user.userId,
            req.user.tenantId,
            body.planCode,
            body.interval ?? 'mensual',
        );
    }

    @UseGuards(JwtAuthGuard, RequireTenantGuard, TenantRolesGuard)
    @TenantRoles('OWNER', 'ADMIN')
    @AllowInactiveSubscription()
    @Post('create-subscription')
    async createSubscription(@Req() req: any, @Body() body: CreateCheckoutDto) {
        return this.mpService.createSubscription(
            req.user.userId,
            req.user.tenantId,
            body.planCode,
        );
    }

    @SkipThrottle()
    @Post('webhook')
    async handleWebhook(@Body() data: any, @Req() req: any) {
        return this.mpService.handleWebhook(data, req.headers, req.query);
    }
}
