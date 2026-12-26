import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { MetricsService } from './metrics.service';
import { runWithRequestId } from './request-context';

const QUIET_PATHS = /^\/(health\/|metrics$)/;
const VALID_REQUEST_ID = /^[\w-]{8,64}$/;

/** Gives each request an id, writes one log line when it ends and measures how long it took. */
export function createRequestObserver(metrics: Pick<MetricsService, 'observeRequest'>) {
    const logger = new Logger('HTTP');

    return (req: Request, res: Response, next: NextFunction) => {
        const received = req.get('x-request-id');
        const requestId = received && VALID_REQUEST_ID.test(received) ? received : randomUUID();
        res.setHeader('X-Request-Id', requestId);

        if (QUIET_PATHS.test(req.path)) return runWithRequestId(requestId, next);

        const { method, path } = req;
        const startedAt = process.hrtime.bigint();
        res.once('close', () =>
            runWithRequestId(requestId, () => {
                const seconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
                // The pattern, not the path: ids would create one series per record
                const route = req.route ? `${req.baseUrl}${req.route.path}` : 'unmatched';
                // The path has no query string, which may carry personal data
                const line = {
                    message: 'request',
                    method,
                    path,
                    status: res.statusCode,
                    durationMs: Math.round(seconds * 1000),
                    ...(res.writableFinished ? {} : { aborted: true }),
                };
                const entry =
                    process.env.NODE_ENV === 'production'
                        ? line
                        : `${method} ${path} ${line.status} ${line.durationMs}ms`;
                if (res.statusCode >= 500) logger.error(entry);
                else logger.log(entry);

                // A stream stays open for minutes by design and would hide slow requests
                const isStream = String(res.getHeader('content-type') ?? '').startsWith('text/event-stream');
                if (!isStream) metrics.observeRequest(method, route, res.statusCode, seconds);
            }),
        );
        runWithRequestId(requestId, next);
    };
}
