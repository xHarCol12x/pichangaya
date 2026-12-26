import { Injectable, UnauthorizedException, ConflictException, BadRequestException, NotFoundException, ForbiddenException, Optional } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { PrismaService } from '../prisma.service';
import { EmailService } from '../email/email.service';
import { AuditService } from '../audit/audit.service';
import { RedisService } from '../redis/redis.service';
import * as bcrypt from 'bcryptjs';
import { randomUUID, createHash } from 'crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class AuthService {
    constructor(
        private usersService: UsersService,
        private jwtService: JwtService,
        private prisma: PrismaService,
        private emailService: EmailService,
        private auditService: AuditService,
        @InjectQueue('email-queue') private emailQueue: Queue,
        @Optional() private redis?: RedisService,
    ) { }


    async validateUser(email: string, pass: string): Promise<any> {
        console.log(`[STABILITY-LOG] Validation attempt for: ${email}`);
        try {
            if (!email) {
                console.error('[STABILITY-LOG] Email is missing in validateUser');
                throw new BadRequestException('El correo es obligatorio');
            }
            
            const user = await this.usersService.findOne(email);
            if (!user) {
                console.log(`[STABILITY-LOG] User not found: ${email}`);
                throw new UnauthorizedException('No encontramos ninguna cuenta con ese correo.');
            }

            console.log(`[STABILITY-LOG] User found in DB, comparing passwords...`);
            const isMatch = await bcrypt.compare(pass, user.password);
            if (!isMatch) {
                console.log(`[STABILITY-LOG] Password mismatch for: ${email}`);
                throw new UnauthorizedException('Contraseña incorrecta. Por favor verifica e intenta de nuevo.');
            }

            console.log(`[STABILITY-LOG] Password matches. Success for: ${email}`);
            
            return user;
        } catch (err) {
            console.error('[STABILITY-LOG] ERROR in validateUser:', err.message, err.stack);
            throw err;
        }
    }

    private hashToken(token: string): string {
        return createHash('sha256').update(token).digest('hex');
    }

    async createSession(userId: string, userAgent?: string, ip?: string) {
        const refreshToken = randomUUID();
        const tokenHash = this.hashToken(refreshToken);
        
        // Session valid for 7 days
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);

        await this.prisma.session.create({
            data: {
                userId,
                tokenHash,
                userAgent,
                ipAddress: ip,
                expiresAt,
            },
        });

        return refreshToken;
    }

    async login(user: any, userAgent?: string, ip?: string) {
        console.log(`[STABILITY-LOG] Starting login construction for user: ${user.email}`);
        try {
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
                role: user.role,
                plan: effectivePlan,
                isActive: isActuallyActive,
                subscriptionEndsAt: effectiveSubscriptionEndsAt
                    ? new Date(effectiveSubscriptionEndsAt).toISOString()
                    : null,
                tenantId: defaultTenant?.id ?? null,
                tenantRole: defaultMembership?.role ?? null,
            };

            console.log(`[STABILITY-LOG] Payload constructed, fetching plan permissions...`);
            const planObjPermissions = await this.usersService.resolvePlanPermissions(effectivePlan);

            // Ensure featureOverrides is an object
            let featureOverrides = user.featureOverrides || {};
            if (typeof featureOverrides === 'string') {
                try {
                    featureOverrides = JSON.parse(featureOverrides);
                } catch (e) {
                    featureOverrides = {};
                }
            }

            const accessToken = this.jwtService.sign(payload);
            const refreshToken = await this.createSession(user.id, userAgent, ip);

            return {
                access_token: accessToken,
                refresh_token: refreshToken,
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
        } catch (err) {
            console.error('[STABILITY-LOG] Fatal error during login payload construction:', err.message, err.stack);
            throw err;
        }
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

        // Rotate atomically: of two concurrent refreshes only one consumes the old token
        const { count } = await this.prisma.session.deleteMany({ where: { id: session.id } });
        if (count === 0) {
            throw new UnauthorizedException('Sesión expirada o inválida');
        }

        return this.login(session.user, userAgent, ip);
    }

    async logout(token: string) {
        const tokenHash = this.hashToken(token);
        await this.prisma.session.deleteMany({
            where: { tokenHash },
        });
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

        try {
            await this.emailQueue.add('send-email', {
                type: 'welcome',
                to: user.email,
                data: { name: user.name || 'Usuario' }
            });
        } catch (err) {
            console.error('[STABILITY-LOG] Error queueing welcome email:', err);
        }

        return this.login(user, userAgent, ip);
    }

    async forgotPassword(email: string): Promise<void> {
        const user = await this.usersService.findOne(email).catch(() => null);
        if (!user) return; // Silent success for security

        // Create new token valid for 1 hour
        const token = randomUUID();
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); 

        // Invalidate previous tokens
        await this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }).catch(() => null);

        await this.prisma.passwordResetToken.create({
            data: { token, userId: user.id, expiresAt },
        });

        const resetLink = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
        
        try {
            await this.emailQueue.add('send-email', {
                type: 'password-reset',
                to: user.email,
                data: { link: resetLink }
            });
        } catch (err) {
            console.error('[STABILITY-LOG] Error queueing reset email:', err);
        }
    }


    async resetPassword(token: string, newPassword: string): Promise<void> {
        const record = await this.prisma.passwordResetToken.findUnique({ where: { token } });

        if (!record || record.used || new Date() > record.expiresAt) {
            throw new BadRequestException('El link no es válido o ya ha expirado.');
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);

        await this.prisma.$transaction(async (tx) => {
            const { count } = await tx.passwordResetToken.updateMany({
                where: { token, used: false },
                data: { used: true },
            });
            if (count === 0) {
                throw new BadRequestException('El link no es válido o ya ha expirado.');
            }
            await tx.user.update({
                where: { id: record.userId },
                data: { password: hashedPassword },
            });
            await tx.session.deleteMany({ where: { userId: record.userId } });
        });

        await this.redis?.invalidateUserAuthCache(record.userId);
    }

    /** Changes the password and closes every session except the one making the request. */
    async changePassword(
        userId: string,
        currentPassword: string,
        newPassword: string,
        currentRefreshToken?: string,
    ): Promise<void> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, password: true },
        });
        if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
            throw new BadRequestException('La contraseña actual no es correcta.');
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await this.prisma.$transaction(async (tx) => {
            await tx.user.update({ where: { id: userId }, data: { password: hashedPassword } });
            await tx.session.deleteMany({
                where: {
                    userId,
                    ...(currentRefreshToken
                        ? { tokenHash: { not: this.hashToken(currentRefreshToken) } }
                        : {}),
                },
            });
        });

        await this.redis?.invalidateUserAuthCache(userId);
    }
}
