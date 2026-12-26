import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import {
  NotificationPayload,
  NotificationsService,
} from '../notifications/notifications.service';

export interface WebPushJobData {
  userId: string;
  payload: NotificationPayload;
}

@Processor('notifications-queue', { concurrency: 5 })
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(private readonly notificationsService: NotificationsService) {
    super();
  }

  async process(job: Job<WebPushJobData, any, string>): Promise<any> {
    const { userId, payload } = job.data;
    return this.notificationsService.deliverWebPush(userId, payload);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `Notification job ${job?.id ?? 'unknown'} (${job?.name ?? 'n/a'}) failed on attempt ${job?.attemptsMade ?? 0}: ${error.message}`,
      error.stack,
    );
  }
}
