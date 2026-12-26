import { Injectable, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { firstValueFrom, isObservable } from 'rxjs';
import { ALLOW_INACTIVE_SUBSCRIPTION_KEY } from './allow-inactive-subscription.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
    constructor(private reflector: Reflector) {
        super();
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const result = super.canActivate(context);
        const valid = isObservable(result) ? await firstValueFrom(result) : await result;
        if (!valid) {
            return false;
        }

        const allowInactive = this.reflector.getAllAndOverride<boolean>(
            ALLOW_INACTIVE_SUBSCRIPTION_KEY,
            [context.getHandler(), context.getClass()],
        );

        const req = context.switchToHttp().getRequest();
        if (
            !allowInactive &&
            req.user &&
            req.user.role !== 'SUPER_ADMIN' &&
            !req.user.subscriptionActive
        ) {
            throw new ForbiddenException(
                'Tu suscripción está inactiva o ha expirado. Por favor renueva tu plan.',
            );
        }

        return true;
    }
}
