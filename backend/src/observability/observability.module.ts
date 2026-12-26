import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { HealthService } from './health.service';
import { MetricsService } from './metrics.service';

/** Shared by the API and the worker; the API adds ObservabilityController. */
@Module({
    imports: [BullModule.registerQueue({ name: 'email-queue' }, { name: 'notifications-queue' })],
    providers: [HealthService, MetricsService],
    exports: [HealthService, MetricsService],
})
export class ObservabilityModule { }
