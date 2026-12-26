import { Injectable, UnauthorizedException, ConflictException, BadRequestException, NotFoundException, ForbiddenException, Logger, Optional } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../audit/audit.service';
import { RedisService } from '../redis/redis.service';
import * as bcrypt from 'bcryptjs';
import { randomUUID, createHash } from 'crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import type { User } from '@prisma/client';
import { enqueueBounded } from '../queues/enqueue.util';
import { PlanAccessService } from '../plans/plan-access.service';
import { LoginLimiterService } from './login-limiter.service';
import { hashResetToken } from './password-reset.service';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Compared when the account does not exist, so that answer takes as long as a wrong password. */
const UNKNOWN_USER_HASH = bcrypt.hashSync(randomUUID(), 10);

interface IssuedSession {
    id: string;
    refreshToken: string;
}

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);

    constructor(
        private usersService: UsersService,
        private jwtService: JwtService,
        private prisma: PrismaService,
        private auditService: AuditService,
        private loginLimiter: LoginLimiterService,
        private planAccess: PlanAccessService,
        @InjectQueue('email-queue') private emailQueue: Queue,
        @Optional() private redis?: RedisService,
    ) { }


    /** Every rejection looks and costs the same, so it does not reveal which accounts exist. */
    async validateUser(email: string, pass: string): Promise<User> {
        await this.loginLimiter.consumePasswordAttempt(email);
        const user = await this.usersService.findOne(email);
        const isMatch = await bcrypt.compare(pass, user?.password ?? UNKNOWN_USER_HASH);
        if (!user || !isMatch) {
            throw new UnauthorizedException('Correo o contraseña incorrectos.');
        }
        await this.loginLimiter.clearPasswordAttempts(email);
        return user;
    }

    private hashToken(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }

    private newSessionExpiry(): Date {
        return new Date(Date.now() + SESSION_TTL_MS);
    }

    async createSession(userId: string, userAgent?: string, ip?: string): Promise<IssuedSession> {
        const refreshToken = randomUUID();
        const { id } = await this.prisma.session.create({
            data: {
                userId,
                tokenHash: this.hashToken(refreshToken),
                userAgent,
                ipAddress: ip,
                expiresAt: this.newSessionExpiry(),
            },
            select: { id: true },
        });
        return { id, refreshToken };
    }

    async login(user: User, userAgent?: string, ip?: string) {
        const session = await this.createSession(user.id, userAgent, ip);
        return this.issueTokens(user, session);
    }

    private async issueTokens(user: User, session: IssuedSession) {
        // Fetch user with memberships to get tenant info
        const userWithMemberships = await this.prisma.user.findUnique({
            where: { id: user.id },
            include: { memberships: { include: { tenant: true } } },
        });

        const memberships = userWithMemberships?.memberships || [];
        // Use the first tenant as the default context
        const defaultMembership = memberships[0];
        const defaultTenant = defaultMembership?.tenant ?? null;

        const useTenantSource = user.role !== 'SUPER_ADMIN' && Boolean(defaultTenant);
        const effectivePlan = useTenantSource ? defaultTenant!.plan : user.plan;
        const effectiveSubscriptionEndsAt = useTenantSource
            ? defaultTenant!.subscriptionEndsAt
            : user.subscriptionEndsAt;
        const isActuallyActive = useTenantSource
            ? this.usersService.calculateEffectiveStatus(defaultTenant!)
            : this.usersService.calculateEffectiveStatus(user);

        const payload = {
            email: user.email,
            sub: user.id,
            sid: session.id,
            role: user.role,
            plan: effectivePlan,
            isActive: isActuallyActive,
            subscriptionEndsAt: effectiveSubscriptionEndsAt
                ? new Date(effectiveSubscriptionEndsAt).toISOString()
                : null,
            tenantId: defaultTenant?.id ?? null,
            tenantRole: defaultMembership?.role ?? null,
        };

        const planObjPermissions = await this.usersService.resolvePlanPermissions(effectivePlan);

        // Ensure featureOverrides is an object
        let featureOverrides: any = user.featureOverrides || {};
        if (typeof featureOverrides === 'string') {
            try {
                featureOverrides = JSON.parse(featureOverrides);
            } catch (e) {
                featureOverrides = {};
            }
        }

        const accessToken = this.jwtService.sign(payload);

        return {
            access_token: accessToken,
            refresh_token: session.refreshToken,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                plan: effectivePlan,
                isActive: isActuallyActive,
                subscriptionEndsAt: effectiveSubscriptionEndsAt,
                tenantId: defaultTenant?.id ?? null,
                featureOverrides: featureOverrides,
                planPermissions: planObjPermissions,
            },
        };
    }

    async refresh(token: string, userAgent?: string, ip?: string) {
        const tokenHash = this.hashToken(token);
        const session = await this.prisma.session.findUnique({
            where: { tokenHash },
            include: { user: true },
        });

        if (!session || session.expiresAt < new Date() || !session.user.isActive) {
            if (session) await this.prisma.session.deleteMany({ where: { id: session.id } });
            throw new UnauthorizedException('Sesión expirada o inválida');
        }

        // Rotate atomically: of two concurrent refreshes only one consumes the old token. The session keeps
        // its id, so requests already sent with the previous access token still work.
        const refreshToken = randomUUID();
        const { count } = await this.prisma.session.updateMany({
            where: { id: session.id, tokenHash },
            data: {
                tokenHash: this.hashToken(refreshToken),
                expiresAt: this.newSessionExpiry(),
                userAgent,
                ipAddress: ip,
            },
        });
        if (count === 0) {
            throw new UnauthorizedException('Sesión expirada o inválida');
        }

        return this.issueTokens(session.user, { id: session.id, refreshToken });
    }

    /** Closes the session named by either cookie: one of them may have expired or be missing. */
    async logout(refreshToken?: string, accessToken?: string): Promise<void> {
        const session = refreshToken
            ? await this.prisma.session.findUnique({
                where: { tokenHash: this.hashToken(refreshToken) },
                select: { id: true, userId: true },
            })
            : null;
        const target = session ?? this.readSession(accessToken);
        if (!target) return;

        await this.prisma.session.deleteMany({ where: { id: target.id, userId: target.userId } });
        await this.redis?.invalidateUserAuthCache(target.userId);
    }

    private readSession(accessToken?: string): { id: string; userId: string } | null {
        if (!accessToken) return null;
        try {
            const { sid, sub } = this.jwtService.verify(accessToken, { ignoreExpiration: true });
            return sid && sub ? { id: sid, userId: sub } : null;
        } catch {
            return null;
        }
    }

    async impersonate(targetId: string, userAgent?: string, ip?: string, actorUserId?: string) {
        let user = await this.usersService.findById(targetId);
        let resolvedTenantId: string | null = null;

        if (!user) {
            const membership = await this.prisma.tenantMembership.findFirst({
                where: {
                    tenantId: targetId,
                    role: { in: ['OWNER', 'ADMIN'] },
                },
                include: { user: true },
                orderBy: { createdAt: 'asc' },
            });
            if (membership?.user) {
                user = membership.user;
                resolvedTenantId = membership.tenantId;
            }
        }

        if (!user) {
            throw new NotFoundException('Usuario o empresa no encontrados.');
        }

        if (user.role === 'SUPER_ADMIN') {
            throw new ForbiddenException('No está permitido suplantar a un SUPER_ADMIN.');
        }

        await this.auditService.log(
            'IMPERSONATE_USER',
            user.id,
            'User',
            actorUserId,
            {
                targetId,
                impersonatedUserId: user.id,
                impersonatedEmail: user.email,
                tenantId: resolvedTenantId,
                ip,
            },
        );

        return this.login(user, userAgent, ip);
    }

    async register(data: any, userAgent?: string, ip?: string) {
        const existingUser = await this.usersService.findOne(data.email).catch(() => null);
        if (existingUser) {
            throw new ConflictException('Este correo ya tiene una cuenta registrada.');
        }

        const hashedPassword = await bcrypt.hash(data.password, 10);
        let subscriptionEndsAt: Date | null = null;
        let plan = data.plan ? data.plan.toUpperCase() : 'FREE_TRIAL';
        let tenantIsActive = true;

        if (plan === 'TRIAL' || plan === 'FREE_TRIAL' || plan === 'PRUEBA') {
            const date = new Date();
            date.setDate(date.getDate() + 7);
            subscriptionEndsAt = date;
            plan = 'FREE_TRIAL';
            tenantIsActive = true;
        } else {
            await this.planAccess.assertPlanExists(plan, { onlyActive: true });
            tenantIsActive = false;
        }

        const user = await this.usersService.create({
            email: data.email,
            password: hashedPassword,
            name: data.name,
            role: 'ADMIN',
            plan: plan as any,
            subscriptionEndsAt: subscriptionEndsAt,
            isActive: true,
            memberships: {
                create: {
                    role: 'ADMIN',
                    tenant: {
                        create: {
                            name: `Empresa de ${data.name || data.email.split('@')[0]}`,
                            plan: plan as any,
                            isActive: tenantIsActive,
                            subscriptionEndsAt: subscriptionEndsAt,
                        },
                    },
                },
            },
        });

        await enqueueBounded(
            this.emailQueue,
            'send-email',
            { type: 'welcome', to: user.email, data: { name: user.name || 'Usuario' } },
            this.logger,
        );

        return this.login(user, userAgent, ip);
    }

    /** Never throws: the caller answers the same whatever happens here. */
    async forgotPassword(email: string): Promise<void> {
        try {
            if (!(await this.loginLimiter.tryConsume('reset', email))) return;
            const user = await this.usersService.findOne(email);
            if (!user) return;
            await enqueueBounded(
                this.emailQueue,
                'send-email',
                { type: 'password-reset', userId: user.id },
                this.logger,
            );
        } catch (err: any) {
            this.logger.error(`Password reset request failed: ${err?.message || err}`);
        }
    }

    async resetPassword(rawToken: string, newPassword: string): Promise<void> {
        const token = hashResetToken(rawToken);
        const record = await this.prisma.passwordResetToken.findUnique({ where: { token } });

        if (!record || record.used || new Date() > record.expiresAt) {
            throw new BadRequestException('El link no es válido o ya ha expirado.');
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);

        const { email } = await this.prisma.$transaction(async (tx) => {
            const { count } = await tx.passwordResetToken.updateMany({
                where: { token, used: false },
                data: { used: true },
            });
            if (count === 0) {
                throw new BadRequestException('El link no es válido o ya ha expirado.');
            }
            const user = await tx.user.update({
                where: { id: record.userId },
                data: { password: hashedPassword },
                select: { email: true },
            });
            await tx.session.deleteMany({ where: { userId: record.userId } });
            return user;
        });

        await this.redis?.invalidateUserAuthCache(record.userId);
        await this.loginLimiter.clearPasswordAttempts(email);
    }

    /** Changes the password and closes every session except the one making the request. */
    async changePassword(
        userId: string,
        currentPassword: string,
        newPassword: string,
        currentSessionId?: string,
    ): Promise<void> {
        await this.loginLimiter.consumePasswordAttempt(userId);
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, password: true },
        });
        if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
            throw new BadRequestException('La contraseña actual no es correcta.');
        }

        await this.loginLimiter.clearPasswordAttempts(userId);

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await this.prisma.$transaction(async (tx) => {
            await tx.user.update({ where: { id: userId }, data: { password: hashedPassword } });
            await tx.session.deleteMany({
                where: {
                    userId,
                    ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
                },
            });
        });

        await this.redis?.invalidateUserAuthCache(userId);
    }
}
