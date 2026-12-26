import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma.service';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

/** Only this hash is stored: reading the database is not enough to use a reset link. */
export function hashResetToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
}

/** Runs inside the email job, so the link never travels through Redis. */
@Injectable()
export class PasswordResetService {
    constructor(
        private prisma: PrismaService,
        private emailService: EmailService,
    ) { }

    async sendResetEmail(userId: string): Promise<void> {
        const frontendUrl = process.env.FRONTEND_URL?.trim().replace(/\/$/, '');
        if (!frontendUrl) {
            throw new Error('FRONTEND_URL is required to send password reset emails');
        }
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true },
        });
        if (!user) return;

        const token = randomBytes(32).toString('hex');
        await this.prisma.$transaction([
            this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
            this.prisma.passwordResetToken.create({
                data: {
                    token: hashResetToken(token),
                    userId: user.id,
                    expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
                },
            }),
        ]);
        await this.emailService.sendPasswordResetEmail(
            user.email,
            `${frontendUrl}/reset-password?token=${token}`,
        );
    }
}
