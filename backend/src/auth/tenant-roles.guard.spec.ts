import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantRoles, TenantRolesGuard } from './tenant-roles.guard';
import { VenuesController } from '../venues/venues.controller';
import { FieldsController } from '../fields/fields.controller';
import { ClientsController } from '../clients/clients.controller';
import { BookingsController } from '../bookings/bookings.controller';
import { MercadoPagoController } from '../modules/mercadopago/mercadopago.controller';

describe('TenantRolesGuard', () => {
  class Sample {
    @TenantRoles('OWNER', 'ADMIN')
    restricted() {}
    open() {}
  }

  const run = (controller: any, method: string, user: any) =>
    new TenantRolesGuard(new Reflector()).canActivate({
      getHandler: () => controller.prototype[method],
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as any);

  const member = { role: 'USER', tenantRole: 'MEMBER' };

  it('allows the listed tenant roles and SUPER_ADMIN, and rejects anyone else', () => {
    expect(run(Sample, 'restricted', { role: 'USER', tenantRole: 'OWNER' })).toBe(true);
    expect(run(Sample, 'restricted', { role: 'SUPER_ADMIN', tenantRole: null })).toBe(true);
    expect(() => run(Sample, 'restricted', member)).toThrow(ForbiddenException);
    expect(() => run(Sample, 'restricted', { role: 'ADMIN', tenantRole: 'MEMBER' })).toThrow(
      ForbiddenException,
    );
    expect(() => run(Sample, 'restricted', undefined)).toThrow(ForbiddenException);
    expect(run(Sample, 'open', member)).toBe(true);
  });

  it.each([
    [VenuesController, 'create'],
    [VenuesController, 'update'],
    [VenuesController, 'remove'],
    [FieldsController, 'create'],
    [FieldsController, 'update'],
    [FieldsController, 'remove'],
    [ClientsController, 'remove'],
    [MercadoPagoController, 'createPreference'],
    [MercadoPagoController, 'createSubscription'],
  ])('keeps staff out of %p.%s', (controller: any, method) => {
    const guards = [
      ...(Reflect.getMetadata('__guards__', controller) ?? []),
      ...(Reflect.getMetadata('__guards__', controller.prototype[method]) ?? []),
    ];
    expect(guards).toContain(TenantRolesGuard);
    expect(() => run(controller, method, member)).toThrow(ForbiddenException);
  });

  it('lets staff work with bookings and clients', () => {
    expect(run(BookingsController, 'create', member)).toBe(true);
    expect(run(ClientsController, 'create', member)).toBe(true);
  });
});
