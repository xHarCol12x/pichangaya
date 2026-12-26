import { Controller, Get, Post, Body, Query, Headers, UnauthorizedException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AiToolsService } from './ai-tools.service';
import { safeCompareTokens } from '../auth/token-compare.util';
import { CreateAiBookingDto } from './dto/create-ai-booking.dto';

@SkipThrottle()
@Controller('ai-tools')
export class AiToolsController {
    constructor(private aiToolsService: AiToolsService) { }

    private checkAuth(token: string) {
        if (!safeCompareTokens(token, process.env.AI_SERVICE_TOKEN)) {
            throw new UnauthorizedException('Invalid AI Token');
        }
    }

    private resolveTenantId(headerTenantId?: string): string {
        const tenantId = headerTenantId?.trim() || process.env.AI_DEFAULT_TENANT_ID?.trim();
        if (!tenantId) {
            throw new UnauthorizedException('Missing x-tenant-id header');
        }
        return tenantId;
    }

    @Get('availability')
    getAvailability(
        @Headers('x-ai-token') token: string,
        @Headers('x-tenant-id') headerTenantId: string,
        @Query('date') date: string,
        @Query('venueId') venueId: string | undefined,
    ) {
        this.checkAuth(token);
        const tenantId = this.resolveTenantId(headerTenantId);
        return this.aiToolsService.getAvailability(date, venueId, tenantId);
    }

    @Get('price')
    getPrice(
        @Headers('x-ai-token') token: string,
        @Headers('x-tenant-id') headerTenantId: string,
        @Query('fieldId') fieldId: string,
        @Query('hours') hours: string,
    ) {
        this.checkAuth(token);
        const tenantId = this.resolveTenantId(headerTenantId);
        return this.aiToolsService.getPrice(fieldId, Number(hours), tenantId);
    }

    @Post('book')
    createBooking(
        @Headers('x-ai-token') token: string,
        @Headers('x-tenant-id') headerTenantId: string,
        @Body() body: CreateAiBookingDto,
    ) {
        this.checkAuth(token);
        const tenantId = this.resolveTenantId(headerTenantId);
        return this.aiToolsService.createBooking(body, tenantId);
    }
}
