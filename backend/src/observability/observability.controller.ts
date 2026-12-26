import { Controller, Get, Headers, HttpStatus, NotFoundException, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { HealthService } from './health.service';
import { canReadMetrics } from './metrics-access.util';
import { MetricsService } from './metrics.service';

@Controller()
@SkipThrottle()
export class ObservabilityController {
    constructor(
        private readonly health: HealthService,
        private readonly metrics: MetricsService,
    ) { }

    /** The process answers. Restart it only when this one fails. */
    @Get('health/live')
    live() {
        return { status: 'ok' };
    }

    /** The process can serve traffic. */
    @Get('health/ready')
    async ready(@Res({ passthrough: true }) res: Response) {
        const report = await this.health.check();
        if (report.status === 'down') res.status(HttpStatus.SERVICE_UNAVAILABLE);
        return report;
    }

    @Get('metrics')
    async readMetrics(@Headers('authorization') authorization: string | undefined, @Res() res: Response) {
        if (!canReadMetrics(authorization)) throw new NotFoundException();
        res.type(this.metrics.contentType).send(await this.metrics.render());
    }
}
