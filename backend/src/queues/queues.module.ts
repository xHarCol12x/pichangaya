import { Module, Provider } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { EmailProcessor } from './email.processor';
import { NotificationsProcessor } from './notifications.processor';
import { EmailModule } from '../email/email.module';
import { PasswordResetModule } from '../auth/password-reset.module';
import { NotificationsModule } from '../notifications/notifications.module';

const workerProviders: Provider[] =
    process.env.WORKER_ENABLED !== 'false'
        ? [EmailProcessor, NotificationsProcessor]
        : [];

@Module({
    imports: [
        BullModule.registerQueue(
            { name: 'email-queue' },
            { name: 'notifications-queue' },
        ),
        EmailModule,
        PasswordResetModule,
        NotificationsModule,
    ],
    providers: [...workerProviders],
    exports: [BullModule],
})
export class QueuesModule { }
