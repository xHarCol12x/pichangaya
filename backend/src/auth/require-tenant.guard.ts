import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/**
 * For routes that read or write one tenant's data. A super admin belongs to none, and a query with an
 * empty tenant id fails or, worse, matches everything. Must run after JwtAuthGuard.
 */
@Injectable()
export class RequireTenantGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const { user } = context.switchToHttp().getRequest();
        if (user?.tenantId) {
            return true;
        }
        throw new ForbiddenException(
            'Tu cuenta no pertenece a ninguna empresa. Ingresa como un cliente para ver sus datos.',
        );
    }
}
