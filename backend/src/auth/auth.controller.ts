import { Controller, Post, Body, UseGuards, Request, Get, HttpCode, Param, UnauthorizedException, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AllowInactiveSubscription } from './allow-inactive-subscription.decorator';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto } from './dto/password.dto';
import type { CookieOptions, Request as ExpressRequest, Response as ExpressResponse } from 'express';

const ACCESS_TOKEN_COOKIE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const REFRESH_TOKEN_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function getClearCookieOptions(): CookieOptions {
    const isProd = process.env.NODE_ENV === 'production';
    const rawSameSite = (process.env.COOKIE_SAMESITE || '').trim().toLowerCase();
    const sameSite: 'lax' | 'strict' | 'none' =
        rawSameSite === 'strict' || rawSameSite === 'none' || rawSameSite === 'lax'
            ? rawSameSite
            : 'lax';
    const secure = isProd || sameSite === 'none';
    const domain = process.env.COOKIE_DOMAIN?.trim() || undefined;

    return {
        httpOnly: true,
        secure,
        sameSite,
        path: '/',
        ...(domain ? { domain } : {}),
    };
}

export function getAuthCookieOptions(maxAgeMs: number): CookieOptions {
    return {
        ...getClearCookieOptions(),
        maxAge: maxAgeMs,
    };
}

@Controller('auth')
export class AuthController {
    constructor(private authService: AuthService) { }

    private setAuthCookies(res: ExpressResponse, accessToken: string, refreshToken: string) {
        res.cookie('access_token', accessToken, getAuthCookieOptions(ACCESS_TOKEN_COOKIE_MAX_AGE_MS));
        res.cookie('refresh_token', refreshToken, getAuthCookieOptions(REFRESH_TOKEN_COOKIE_MAX_AGE_MS));
    }

    @Throttle({ default: { ttl: 60000, limit: 10 } })
    @Post('register')
    async register(
        @Body() registerDto: RegisterDto, 
        @Res({ passthrough: true }) res: ExpressResponse,
        @Request() req: ExpressRequest
    ) {
        const result = await this.authService.register(
            registerDto, 
            req.headers['user-agent'], 
            req.ip
        );
        this.setAuthCookies(res, result.access_token, result.refresh_token);
        const { refresh_token, ...response } = result;
        return response;
    }

    @Throttle({ default: { ttl: 60000, limit: 10 } })
    @Post('login')
    @HttpCode(200)
    async login(
        @Body() loginDto: LoginDto, 
        @Res({ passthrough: true }) res: ExpressResponse,
        @Request() req: ExpressRequest
    ) {
        const user = await this.authService.validateUser(loginDto.email, loginDto.password);
        const result = await this.authService.login(
            user, 
            req.headers['user-agent'], 
            req.ip
        );
        this.setAuthCookies(res, result.access_token, result.refresh_token);
        const { refresh_token, ...response } = result;
        return response;
    }

    @Throttle({ default: { ttl: 60000, limit: 20 } })
    @Post('refresh')
    @HttpCode(200)
    async refresh(
        @Request() req: ExpressRequest,
        @Res({ passthrough: true }) res: ExpressResponse
    ) {
        const token = req.cookies?.['refresh_token'];
        if (!token) throw new UnauthorizedException('No hay token de refresco');

        const result = await this.authService.refresh(
            token, 
            req.headers['user-agent'], 
            req.ip
        );
        this.setAuthCookies(res, result.access_token, result.refresh_token);
        const { refresh_token, ...response } = result;
        return response;
    }

    @Throttle({ default: { ttl: 60000, limit: 10 } })
    @Post('forgot-password')
    @HttpCode(200)
    async forgotPassword(@Body() body: ForgotPasswordDto) {
        await this.authService.forgotPassword(body.email);
        return { message: 'Si ese correo está registrado, recibirás las instrucciones en breve.' };
    }

    @Throttle({ default: { ttl: 60000, limit: 10 } })
    @Post('reset-password')
    @HttpCode(200)
    async resetPassword(@Body() body: ResetPasswordDto) {
        await this.authService.resetPassword(body.token, body.newPassword);
        return { message: 'Contraseña restablecida exitosamente. Ya puedes iniciar sesión.' };
    }

    @Throttle({ default: { ttl: 60000, limit: 10 } })
    @UseGuards(JwtAuthGuard)
    @AllowInactiveSubscription()
    @Post('change-password')
    @HttpCode(200)
    async changePassword(
        @Request() req: ExpressRequest & { user?: any },
        @Body() body: ChangePasswordDto,
    ) {
        await this.authService.changePassword(
            req.user.userId,
            body.currentPassword,
            body.newPassword,
            req.cookies?.['refresh_token'],
        );
        return { message: 'Contraseña actualizada correctamente.' };
    }

    @UseGuards(JwtAuthGuard)
    @AllowInactiveSubscription()
    @Get('profile')
    getProfile(@Request() req) {
        return req.user;
    }

    @AllowInactiveSubscription()
    @Post('logout')
    @HttpCode(200)
    async logout(
        @Request() req: ExpressRequest,
        @Res({ passthrough: true }) res: ExpressResponse
    ) {
        const token = req.cookies?.['refresh_token'];
        if (token) {
            await this.authService.logout(token);
        }
        const clearOpts = getClearCookieOptions();
        res.clearCookie('access_token', clearOpts);
        res.clearCookie('refresh_token', clearOpts);
        return { message: 'Sesión cerrada exitosamente.' };
    }

    @UseGuards(JwtAuthGuard)
    @Post('impersonate/:id')
    @HttpCode(200)
    async impersonate(
        @Param('id') targetUserId: string,
        @Request() req: ExpressRequest & { user?: any },
        @Res({ passthrough: true }) res: ExpressResponse
    ) {
        if (req.user.role !== 'SUPER_ADMIN') {
            throw new UnauthorizedException('No tienes permisos suficientes para esta acción estratégica.');
        }
        const result = await this.authService.impersonate(
            targetUserId,
            req.headers['user-agent'],
            req.ip,
            req.user.userId,
        );
        this.setAuthCookies(res, result.access_token, result.refresh_token);
        const { refresh_token, ...response } = result;
        return response;
    }
}
