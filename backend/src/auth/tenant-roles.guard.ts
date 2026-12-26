import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export type TenantRole = 'OWNER' | 'ADMIN' | 'MEMBER';

const TENANT_ROLES_KEY = 'tenantRoles';

/** Restricts a route to members holding one of these roles in the active tenant. */
export const TenantRoles = (...roles: TenantRole[]) => SetMetadata(TENANT_ROLES_KEY, roles);

/** Must run after JwtAuthGuard. `User.role` is the platform role; the tenant role is what counts here. */
@Injectable()
export class TenantRolesGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const allowed = this.reflector.getAllAndOverride<TenantRole[]>(TENANT_ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!allowed) {
            return true;
        }

        const { user } = context.switchToHttp().getRequest();
        if (user?.role === 'SUPER_ADMIN' || allowed.includes(user?.tenantRole)) {
            return true;
        }
        throw new ForbiddenException('Solo un administrador de la empresa puede realizar esta acción.');
    }
}
