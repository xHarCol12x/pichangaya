import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersModule } from '../users/users.module';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { JwtStrategy } from './jwt.strategy';
import { LoginLimiterService } from './login-limiter.service';
import { PlansModule } from '../plans/plans.module';
import { QueuesModule } from '../queues/queues.module';

@Module({
    imports: [
        UsersModule,
        PassportModule,
        QueuesModule,
        PlansModule,
        JwtModule.registerAsync({
            useFactory: () => {
                const secret = process.env.JWT_SECRET;
                if (!secret) {
                    throw new Error('JWT_SECRET environment variable is required');
                }
                return {
                    secret,
                    signOptions: { expiresIn: '1d' },
                };
            },
        }),
    ],
    providers: [AuthService, JwtStrategy, LoginLimiterService],
    controllers: [AuthController],
    exports: [AuthService],
})
export class AuthModule { }
