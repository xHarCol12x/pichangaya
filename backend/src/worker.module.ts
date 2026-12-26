import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PrismaModule } from './prisma.module';
import { RedisModule } from './redis/redis.module';
import { buildRedisConnectionOptions } from './redis/redis.config';
import { EmailModule } from './email/email.module';
import { PasswordResetModule } from './auth/password-reset.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ObservabilityModule } from './observability/observability.module';
import { EmailProcessor } from './queues/email.processor';
import { NotificationsProcessor } from './queues/notifications.processor';

@Module({
  imports: [
    PrismaModule,
    RedisModule,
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
    BullModule.registerQueue(
      { name: 'email-queue' },
      { name: 'notifications-queue' },
    ),
    EmailModule,
    PasswordResetModule,
    NotificationsModule,
    ObservabilityModule,
  ],
  providers: [EmailProcessor, NotificationsProcessor],
})
export class WorkerModule {}
