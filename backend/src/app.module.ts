import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { VenuesModule } from './venues/venues.module';
import { FieldsModule } from './fields/fields.module';
import { BookingsModule } from './bookings/bookings.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { PrismaModule } from './prisma.module';
import { RedisModule } from './redis/redis.module';
import { buildRedisConnectionOptions } from './redis/redis.config';
import { RedisThrottlerStorage } from './redis/redis-throttler.storage';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TasksModule } from './tasks/tasks.module';
import { MercadoPagoModule } from './modules/mercadopago/mercadopago.module';
import { BillingModule } from './modules/billing/billing.module';
import { ClientsModule } from './clients/clients.module';
import { PlansModule } from './plans/plans.module';
import { AuditModule } from './audit/audit.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AiToolsModule } from './ai-tools/ai-tools.module';
import { QueuesModule } from './queues/queues.module';
import { ObservabilityModule } from './observability/observability.module';
import { ObservabilityController } from './observability/observability.controller';
import { BullModule } from '@nestjs/bullmq';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { DecimalSerializationInterceptor } from './common/interceptors/decimal-serialization.interceptor';

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    BullModule.forRootAsync({
      useFactory: () => ({
        connection: buildRedisConnectionOptions({ forBullMq: true }),
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: {
            count: 1000,
            age: 86400,
          },
          removeOnFail: {
            count: 5000,
            age: 604800,
          },
        },
      }),
    }),
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        throttlers: [
          {
            name: 'default',
            ttl: 60000,
            limit: 100,
          },
        ],
        storage,
      }),
    }),
    AuthModule,
    UsersModule,
    VenuesModule,
    FieldsModule,
    BookingsModule,
    AnalyticsModule,
    TasksModule,
    BillingModule,
    MercadoPagoModule,
    ClientsModule,
    PlansModule,
    AuditModule,
    NotificationsModule,
    AiToolsModule,
    QueuesModule,
    ObservabilityModule,
  ],
  controllers: [AppController, ObservabilityController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: PrismaExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: DecimalSerializationInterceptor,
    },
  ],
})
export class AppModule { }
