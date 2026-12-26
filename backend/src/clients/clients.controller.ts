import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Request, Query } from '@nestjs/common';
import { ClientsService } from './clients.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequireTenantGuard } from '../auth/require-tenant.guard';
import { TenantRoles, TenantRolesGuard } from '../auth/tenant-roles.guard';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { GetClientsQueryDto } from './dto/get-clients-query.dto';

@Controller('clients')
@UseGuards(JwtAuthGuard, RequireTenantGuard, TenantRolesGuard)
export class ClientsController {
    constructor(private readonly clientsService: ClientsService) { }

    @Get()
    findAll(@Request() req, @Query() query: GetClientsQueryDto) {
        return this.clientsService.findAll(req.user.tenantId, query);
    }

    @Post()
    create(@Body() createClientDto: CreateClientDto, @Request() req) {
        return this.clientsService.create(req.user.tenantId, createClientDto);
    }

    @Patch(':id')
    update(@Param('id') id: string, @Body() updateClientDto: UpdateClientDto, @Request() req) {
        return this.clientsService.update(id, req.user.tenantId, updateClientDto);
    }

    @TenantRoles('OWNER', 'ADMIN')
    @Delete(':id')
    remove(@Param('id') id: string, @Request() req) {
        return this.clientsService.remove(id, req.user.tenantId);
    }
}

