import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { EmailService } from '../email/email.service';

@Processor('email-queue', { concurrency: 5 })
export class EmailProcessor extends WorkerHost {
    private readonly logger = new Logger(EmailProcessor.name);

    constructor(private readonly emailService: EmailService) {
        super();
    }

    async process(job: Job<any, any, string>): Promise<any> {
        const { type, to, data } = job.data;

        switch (type) {
            case 'welcome':
                return this.emailService.sendWelcomeEmail(data.name, to);
            case 'password-reset':
                return this.emailService.sendPasswordResetEmail(to, data.link);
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
