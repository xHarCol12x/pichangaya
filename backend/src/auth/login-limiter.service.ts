import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { RedisThrottlerStorage } from '../redis/redis-throttler.storage';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = { password: 10, reset: 3 } as const;

export type AccountAction = keyof typeof MAX_ATTEMPTS;

/**
 * Limits attempts per account. The per-IP throttle alone does not stop an attacker who changes address.
 * Unknown accounts are counted too, so a block does not reveal which ones exist.
 */
@Injectable()
export class LoginLimiterService {
    constructor(private readonly storage: RedisThrottlerStorage) { }

    /** Counts an attempt and returns false once the account is over its limit. */
    async tryConsume(action: AccountAction, account: string): Promise<boolean> {
        const { isBlocked } = await this.storage.increment(
            this.key(account), WINDOW_MS, MAX_ATTEMPTS[action], WINDOW_MS, this.name(action),
        );
        return !isBlocked;
    }

    async consumePasswordAttempt(account: string): Promise<void> {
        if (!(await this.tryConsume('password', account))) {
            throw new HttpException(
                'Demasiados intentos fallidos. Espera 15 minutos o restablece tu contraseña.',
                HttpStatus.TOO_MANY_REQUESTS,
            );
        }
    }

    async clearPasswordAttempts(account: string): Promise<void> {
        await this.storage.reset(this.key(account), this.name('password'));
    }

    private name(action: AccountAction): string {
        return `account-${action}`;
    }

    private key(account: string): string {
        return createHash('sha256').update(account.trim().toLowerCase()).digest('hex');
    }
}
