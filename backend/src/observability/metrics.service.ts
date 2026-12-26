import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { collectDefaultMetrics, Gauge, Histogram, Registry } from 'prom-client';
import { withTimeout } from './with-timeout';

const QUEUE_STATES = ['waiting', 'active', 'delayed', 'failed'] as const;
const QUEUE_TIMEOUT_MS = 2_000;

@Injectable()
export class MetricsService {
    private readonly registry = new Registry();
    private readonly httpDuration = new Histogram({
        name: 'http_request_duration_seconds',
        help: 'Duration of HTTP requests',
        labelNames: ['method', 'route', 'status'] as const,
        buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
        registers: [this.registry],
    });
    private readonly queueJobs = new Gauge({
        name: 'queue_jobs',
        help: 'Jobs per queue and state',
        labelNames: ['queue', 'state'] as const,
        registers: [this.registry],
    });
    private readonly queueUp = new Gauge({
        name: 'queue_backend_up',
        help: '1 when the queues can be read from Redis',
        registers: [this.registry],
    });

    constructor(
        @InjectQueue('email-queue') private readonly emailQueue: Queue,
        @InjectQueue('notifications-queue') private readonly notificationsQueue: Queue,
    ) {
        collectDefaultMetrics({ register: this.registry });
    }

    get contentType(): string {
        return this.registry.contentType;
    }

    observeRequest(method: string, route: string, status: number, seconds: number): void {
        this.httpDuration.observe({ method, route, status: String(status) }, seconds);
    }

    async render(): Promise<string> {
        await this.readQueues();
        return this.registry.metrics();
    }

    private async readQueues(): Promise<void> {
        const queues = [this.emailQueue, this.notificationsQueue];
        try {
            const counts = await withTimeout(
                Promise.all(queues.map((queue) => queue.getJobCounts(...QUEUE_STATES))),
                QUEUE_TIMEOUT_MS,
            );
            counts.forEach((count, index) => {
                for (const state of QUEUE_STATES) {
                    this.queueJobs.set({ queue: queues[index].name, state }, count[state] ?? 0);
                }
            });
            this.queueUp.set(1);
        } catch {
            // Old counts would look like a healthy queue
            this.queueJobs.reset();
            this.queueUp.set(0);
        }
    }
}
