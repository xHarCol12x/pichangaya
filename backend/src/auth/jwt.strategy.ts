import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis/redis.service';

interface CachedAuthUser {
    id: string;
    email: string;
    role: string;
    isActive: boolean;
    sessions: Array<{ id: string }>;
    memberships: Array<{
        tenantId: string;
        role: string;
        tenant: {
            id: string;
            isActive: boolean;
            plan: string;
            subscriptionEndsAt: string | Date | null;
        };
    }>;
}

const AUTH_USER_CACHE_TTL_SECONDS = 30;

export const extractJwtFromRequest = ExtractJwt.fromExtractors([
    (req) => {
        const cookieToken = req?.cookies?.access_token;
        return typeof cookieToken === 'string' && cookieToken.length > 0 ? cookieToken : null;
    },
    ExtractJwt.fromAuthHeaderAsBearerToken(),
]);

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(
        private prisma: PrismaService,
        @Optional() private redis?: RedisService,
    ) {
        const secret = process.env.JWT_SECRET;
        if (!secret) {
            throw new Error('JWT_SECRET environment variable is required');
        }

        super({
            jwtFromRequest: extractJwtFromRequest,
            ignoreExpiration: false,
            secretOrKey: secret,
        });
    }

    async validate(payload: any) {
        // Tokens issued before sessions were tracked have no `sid`: the client renews them on this 401
        const hasSession = (candidate: CachedAuthUser | null) =>
            Boolean(payload.sid && candidate?.sessions?.some((s) => s.id === payload.sid));

        const cacheKey = `auth:user:${payload.sub}`;
        let user: CachedAuthUser | null =
            (await this.redis?.getJson<CachedAuthUser>(cacheKey)) ?? null;

        // A session missing from the cache may have just been opened
        if (!hasSession(user)) {
            user = await this.prisma.user.findUnique({
                where: { id: payload.sub },
                select: {
                    id: true,
                    email: true,
                    role: true,
                    isActive: true,
                    sessions: {
                        where: { expiresAt: { gt: new Date() } },
                        select: { id: true },
                    },
                    memberships: {
                        select: {
                            tenantId: true,
                            role: true,
                            tenant: {
                                select: {
                                    id: true,
                                    isActive: true,
                                    plan: true,
                                    subscriptionEndsAt: true,
                                },
                            },
                        },
                    },
                },
            });

            if (user) {
                await this.redis?.setJson(cacheKey, user, AUTH_USER_CACHE_TTL_SECONDS);
            }
        }

        if (!user || !user.isActive) {
            throw new UnauthorizedException('Cuenta no encontrada o desactivada.');
        }

        if (!hasSession(user)) {
            throw new UnauthorizedException('La sesión fue cerrada. Inicia sesión nuevamente.');
        }

        let membership = user.memberships[0] ?? null;
        if (payload.tenantId) {
            const matched = user.memberships.find((m) => m.tenantId === payload.tenantId);
            if (!matched) {
                throw new UnauthorizedException('No tienes acceso a la empresa especificada.');
            }
            membership = matched;
        }

        if (user.role !== 'SUPER_ADMIN' && !membership) {
            throw new UnauthorizedException('El usuario no tiene una empresa asignada.');
        }

        const tenant = membership?.tenant ?? null;
        const subscriptionActive =
            user.role === 'SUPER_ADMIN'
                ? true
                : Boolean(
                      tenant &&
                          tenant.isActive &&
                          (!tenant.subscriptionEndsAt ||
                              new Date(tenant.subscriptionEndsAt).getTime() > Date.now()),
                  );

        return {
            userId: user.id,
            sessionId: payload.sid as string,
            email: user.email,
            role: user.role,
            tenantId: membership?.tenantId ?? null,
            tenantRole: membership?.role ?? null,
            subscriptionActive,
        };
    }
}
