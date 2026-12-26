import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ALLOW_INACTIVE_SUBSCRIPTION_KEY } from './allow-inactive-subscription.decorator';
import { JwtStrategy, extractJwtFromRequest } from './jwt.strategy';
import { AuthController, getAuthCookieOptions, getClearCookieOptions } from './auth.controller';
import { PrismaService } from '../prisma.service';
import { AuthService } from './auth.service';

describe('JwtAuthGuard', () => {
    let guard: JwtAuthGuard;
    let reflector: { getAllAndOverride: jest.Mock };
    let superCanActivateSpy: jest.SpyInstance;

    const createContext = (user: any): ExecutionContext => {
        const handler = () => undefined;
        class DummyController {}
        return {
            getHandler: () => handler,
            getClass: () => DummyController,
            switchToHttp: () => ({
                getRequest: () => ({ user }),
            }),
        } as unknown as ExecutionContext;
    };

    beforeEach(() => {
        reflector = {
            getAllAndOverride: jest.fn().mockReturnValue(false),
        };
        guard = new JwtAuthGuard(reflector as unknown as Reflector);
        const parentProto = Object.getPrototypeOf(JwtAuthGuard.prototype);
        superCanActivateSpy = jest.spyOn(parentProto, 'canActivate').mockResolvedValue(true);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('allows requests for an active tenant subscription', async () => {
        const ctx = createContext({
            userId: 'user-1',
            role: 'ADMIN',
            tenantId: 'tenant-1',
            subscriptionActive: true,
        });

        await expect(guard.canActivate(ctx)).resolves.toBe(true);
    });

    it('throws 403 ForbiddenException for an inactive or expired tenant when route is not exempt', async () => {
        const ctx = createContext({
            userId: 'user-1',
            role: 'ADMIN',
            tenantId: 'tenant-1',
            subscriptionActive: false,
        });

        await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    });

    it('allows inactive or expired tenant through when @AllowInactiveSubscription() metadata is set', async () => {
        reflector.getAllAndOverride.mockImplementation((key: string) =>
            key === ALLOW_INACTIVE_SUBSCRIPTION_KEY ? true : false,
        );

        const ctx = createContext({
            userId: 'user-1',
            role: 'ADMIN',
            tenantId: 'tenant-1',
            subscriptionActive: false,
        });

        await expect(guard.canActivate(ctx)).resolves.toBe(true);
    });

    it('allows SUPER_ADMIN without a tenant to pass', async () => {
        const ctx = createContext({
            userId: 'super-admin-1',
            role: 'SUPER_ADMIN',
            tenantId: null,
            subscriptionActive: true,
        });

        await expect(guard.canActivate(ctx)).resolves.toBe(true);
    });

    it('returns false when base passport authentication returns false', async () => {
        superCanActivateSpy.mockResolvedValue(false);
        const ctx = createContext(null);

        await expect(guard.canActivate(ctx)).resolves.toBe(false);
    });
});

describe('JwtStrategy cookie-first token extraction', () => {
    const originalSecret = process.env.JWT_SECRET;

    beforeEach(() => {
        process.env.JWT_SECRET = 'test-jwt-secret';
    });

    afterEach(() => {
        if (originalSecret === undefined) {
            delete process.env.JWT_SECRET;
        } else {
            process.env.JWT_SECRET = originalSecret;
        }
    });

    it('extracts req.cookies.access_token before Authorization Bearer header', () => {
        const strategy = new JwtStrategy({} as PrismaService);
        const req = {
            cookies: { access_token: 'cookie-jwt-token' },
            headers: { authorization: 'Bearer header-jwt-token' },
            method: 'GET',
            path: '/bookings',
        } as any;

        expect((strategy as any)._jwtFromRequest(req)).toBe('cookie-jwt-token');
        expect(extractJwtFromRequest(req)).toBe('cookie-jwt-token');
    });

    it('falls back to Authorization Bearer header when access_token cookie is absent', () => {
        const req = {
            cookies: {},
            headers: { authorization: 'Bearer header-jwt-token' },
            method: 'GET',
            path: '/bookings',
        } as any;

        expect(extractJwtFromRequest(req)).toBe('header-jwt-token');
    });

    it('never reads the token from the query string, where logs and history keep it', () => {
        const req = {
            method: 'GET',
            path: '/notifications/stream',
            headers: {},
            query: { token: 'sse-jwt-token' },
        } as any;
        expect(extractJwtFromRequest(req)).toBeNull();
    });
});

describe('JwtStrategy session check', () => {
    const activeUser = {
        id: 'user-1', email: 'a@b.pe', role: 'ADMIN', isActive: true,
        sessions: [{ id: 's-1' }],
        memberships: [{
            tenantId: 't-1', role: 'ADMIN',
            tenant: { id: 't-1', isActive: true, plan: 'PRO', subscriptionEndsAt: null },
        }],
    };
    const build = (cached: any, stored: any) => {
        process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
        const prisma = { user: { findUnique: jest.fn().mockResolvedValue(stored) } };
        const redis = { getJson: jest.fn().mockResolvedValue(cached), setJson: jest.fn() };
        return { prisma, strategy: new JwtStrategy(prisma as any, redis as any) };
    };

    it('accepts a token whose session is open, from the cache', async () => {
        const { strategy, prisma } = build(activeUser, null);
        await expect(strategy.validate({ sub: 'user-1', sid: 's-1', tenantId: 't-1' })).resolves.toMatchObject({
            userId: 'user-1', sessionId: 's-1', tenantId: 't-1',
        });
        expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('looks in the database for a session the cache does not know yet', async () => {
        const { strategy } = build({ ...activeUser, sessions: [] }, activeUser);
        await expect(strategy.validate({ sub: 'user-1', sid: 's-1' })).resolves.toMatchObject({ sessionId: 's-1' });
    });

    it.each([['a closed session', 's-closed'], ['no session at all', undefined]])(
        'rejects a token with %s',
        async (_case, sid) => {
            const { strategy } = build(null, activeUser);
            await expect(strategy.validate({ sub: 'user-1', sid })).rejects.toThrow('La sesión fue cerrada');
        },
    );
});

describe('AuthController HttpOnly cookie hygiene', () => {
    const originalEnv = {
        NODE_ENV: process.env.NODE_ENV,
        COOKIE_SAMESITE: process.env.COOKIE_SAMESITE,
        COOKIE_DOMAIN: process.env.COOKIE_DOMAIN,
    };

    afterEach(() => {
        for (const [key, val] of Object.entries(originalEnv)) {
            if (val === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = val;
            }
        }
    });

    it('computes secure=true when COOKIE_SAMESITE=none and omits maxAge from clear options', () => {
        process.env.NODE_ENV = 'development';
        process.env.COOKIE_SAMESITE = 'none';
        process.env.COOKIE_DOMAIN = '.example.com';

        const authOpts = getAuthCookieOptions(60_000);
        const clearOpts = getClearCookieOptions();

        expect(authOpts).toEqual({
            httpOnly: true,
            secure: true,
            sameSite: 'none',
            path: '/',
            domain: '.example.com',
            maxAge: 60_000,
        });
        expect(clearOpts).toEqual({
            httpOnly: true,
            secure: true,
            sameSite: 'none',
            path: '/',
            domain: '.example.com',
        });
        expect('maxAge' in clearOpts).toBe(false);
    });

    it('sets access_token and refresh_token cookies on login and clears both with matching attributes on logout', async () => {
        process.env.NODE_ENV = 'development';
        delete process.env.COOKIE_SAMESITE;
        delete process.env.COOKIE_DOMAIN;

        const mockAuthService = {
            validateUser: jest.fn().mockResolvedValue({ id: 'user-1', email: 'test@example.com' }),
            login: jest.fn().mockResolvedValue({
                access_token: 'access-jwt',
                refresh_token: 'refresh-uuid',
                user: { id: 'user-1', email: 'test@example.com' },
            }),
            logout: jest.fn().mockResolvedValue(undefined),
        };

        const controller = new AuthController(mockAuthService as unknown as AuthService);
        const res = {
            cookie: jest.fn(),
            clearCookie: jest.fn(),
        } as any;

        const loginBody = await controller.login(
            { email: 'test@example.com', password: 'secret' } as any,
            res,
            { headers: { 'user-agent': 'jest' }, ip: '127.0.0.1' } as any,
        );

        expect(loginBody).toEqual({
            user: { id: 'user-1', email: 'test@example.com' },
        });
        expect(res.cookie).toHaveBeenCalledWith(
            'access_token',
            'access-jwt',
            getAuthCookieOptions(24 * 60 * 60 * 1000),
        );
        expect(res.cookie).toHaveBeenCalledWith(
            'refresh_token',
            'refresh-uuid',
            getAuthCookieOptions(7 * 24 * 60 * 60 * 1000),
        );

        await controller.logout(
            { cookies: { refresh_token: 'refresh-uuid', access_token: 'access-jwt' } } as any,
            res,
        );

        const expectedClearOpts = getClearCookieOptions();
        expect(mockAuthService.logout).toHaveBeenCalledWith('refresh-uuid', 'access-jwt');
        expect(res.clearCookie).toHaveBeenCalledWith('access_token', expectedClearOpts);
        expect(res.clearCookie).toHaveBeenCalledWith('refresh_token', expectedClearOpts);
    });
});
