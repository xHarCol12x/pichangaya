import { createServer, type Server } from 'http';
import type { HealthService } from './health.service';
import { canReadMetrics } from './metrics-access.util';
import type { MetricsService } from './metrics.service';

/** The worker has no API, so health and metrics get a small server of their own. */
export function createWorkerProbeServer(health: HealthService, metrics: MetricsService): Server {
    return createServer((req, res) => {
        const reply = (status: number, body: string, type = 'application/json') =>
            res.writeHead(status, { 'content-type': type }).end(body);

        const handle = async () => {
            switch (req.url) {
                case '/health/live':
                    return reply(200, JSON.stringify({ status: 'ok' }));
                case '/health/ready': {
                    const report = await health.check({ redisRequired: true });
                    return reply(report.status === 'down' ? 503 : 200, JSON.stringify(report));
                }
                case '/metrics':
                    if (canReadMetrics(req.headers.authorization)) {
                        return reply(200, await metrics.render(), metrics.contentType);
                    }
            }
            return reply(404, JSON.stringify({ statusCode: 404 }));
        };
        handle().catch(() => reply(500, JSON.stringify({ statusCode: 500 })));
    });
}
