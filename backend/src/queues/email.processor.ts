import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PasswordResetService } from '../auth/password-reset.service';
import { EmailService } from '../email/email.service';

@Processor('email-queue', { concurrency: 5 })
export class EmailProcessor extends WorkerHost {
    private readonly logger = new Logger(EmailProcessor.name);

    constructor(
        private readonly emailService: EmailService,
        private readonly passwordReset: PasswordResetService,
    ) {
        super();
    }

    async process(job: Job<any, any, string>): Promise<any> {
        const { type, to, data, userId } = job.data;

        switch (type) {
            case 'welcome':
                return this.emailService.sendWelcomeEmail(data.name, to);
            case 'password-reset':
                return this.passwordReset.sendResetEmail(userId);
            default:
                this.logger.warn(`Unknown email job type: ${type}`);
        }
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job | undefined, error: Error) {
        this.logger.error(
            `Email job ${job?.id ?? 'unknown'} (${job?.name ?? 'n/a'}) failed on attempt ${job?.attemptsMade ?? 0}: ${error.message}`,
            error.stack,
        );
    }
}
