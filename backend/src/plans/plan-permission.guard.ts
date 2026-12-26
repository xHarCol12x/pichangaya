import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PlanAccessService, PlanPermission } from './plan-access.service';

const PLAN_PERMISSION_KEY = 'planPermission';

/** Restricts a route to tenants whose plan grants the permission. */
export const RequirePlanPermission = (permission: PlanPermission) =>
    SetMetadata(PLAN_PERMISSION_KEY, permission);

/** Must run after JwtAuthGuard. */
@Injectable()
export class PlanPermissionGuard implements CanActivate {
    constructor(
        private reflector: Reflector,
        private planAccess: PlanAccessService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const permission = this.reflector.getAllAndOverride<PlanPermission>(PLAN_PERMISSION_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!permission) {
            return true;
        }

        const { user } = context.switchToHttp().getRequest();
        if (
            user?.role === 'SUPER_ADMIN' ||
            (user?.tenantId && (await this.planAccess.hasPermission(user.tenantId, permission)))
        ) {
            return true;
        }
        throw new ForbiddenException('Tu plan actual no incluye esta función. Mejora tu suscripción.');
    }
}
