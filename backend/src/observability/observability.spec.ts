import { Logger } from '@nestjs/common';
import { EventEmitter } from 'events';
import type { AddressInfo } from 'net';
import { AppLogger } from './app-logger';
import { HealthService } from './health.service';
import { MetricsService } from './metrics.service';
import { currentRequestId, runWithRequestId } from './request-context';
import { createRequestObserver } from './request-observer.middleware';
import { createWorkerProbeServer } from './worker-probe.server';

const queue = (name: string, counts: () => Promise<any>) => ({ name, getJobCounts: counts }) as any;
const buildMetrics = (counts: () => Promise<any> = async () => ({ failed: 2 })) =>
    new MetricsService(queue('email-queue', counts), queue('notifications-queue', counts));
const buildHealth = (database: () => Promise<any>, redis: () => Promise<any>) => {
    const service = new HealthService({ $queryRaw: database } as any, { ping: redis } as any);
    (service as any).logger = { warn: jest.fn() };
    return service;
};
const up = async () => undefined;
const fail = async () => { throw new Error('down'); };

beforeAll(() => Logger.overrideLogger(false));

describe('HealthService', () => {
    it.each([
        ['everything answers', up, up, false, 'ok'],
        ['the API loses Redis', up, fail, false, 'degraded'],
        ['the worker loses Redis', up, fail, true, 'down'],
        ['the database fails', fail, up, false, 'down'],
    ])('when %s', async (_name, database, redis, redisRequired, status) => {
        await expect(buildHealth(database, redis).check({ redisRequired })).resolves.toMatchObject({ status });
    });

    it('does not wait forever for a silent database', async () => {
        jest.useFakeTimers();
        const check = buildHealth(() => new Promise(() => undefined), up).check();
        await jest.advanceTimersByTimeAsync(2_000);
        await expect(check).resolves.toMatchObject({ status: 'down', database: false });
        jest.useRealTimers();
    });
});

describe('MetricsService', () => {
    it('reports queue depth', async () => {
        const text = await buildMetrics().render();
        expect(text).toContain('queue_jobs{queue="email-queue",state="failed"} 2');
        expect(text).toContain('queue_backend_up 1');
    });

    it('drops old queue counts when Redis fails', async () => {
        const counts = jest.fn().mockResolvedValue({ failed: 2 });
        const metrics = buildMetrics(counts);
        await metrics.render();
        counts.mockRejectedValue(new Error('down'));
        const text = await metrics.render();
        expect(text).toContain('queue_backend_up 0');
        expect(text).not.toContain('queue_jobs{');
    });
});

describe('request observer', () => {
    const run = (overrides: { req?: any; res?: any; during?: () => void } = {}) => {
        const metrics = { observeRequest: jest.fn() };
        const headers: Record<string, string> = {};
        const res: any = Object.assign(new EventEmitter(), {
            statusCode: 200,
            writableFinished: true,
            setHeader: (name: string, value: string) => { headers[name.toLowerCase()] = value; },
            getHeader: (name: string) => headers[name],
            ...overrides.res,
        });
        const req: any = {
            method: 'GET',
            path: '/bookings/123',
            baseUrl: '',
            route: { path: '/bookings/:id' },
            get: () => undefined,
            ...overrides.req,
        };
        createRequestObserver(metrics)(req, res, overrides.during ?? jest.fn());
        res.emit('close');
        return { metrics, headers };
    };

    it('measures the route pattern, not the path', () => {
        const { metrics } = run();
        expect(metrics.observeRequest).toHaveBeenCalledWith('GET', '/bookings/:id', 200, expect.any(Number));
    });

    it('groups unknown paths', () => {
        const { metrics } = run({ req: { route: undefined }, res: { statusCode: 404 } });
        expect(metrics.observeRequest).toHaveBeenCalledWith('GET', 'unmatched', 404, expect.any(Number));
    });

    it('ignores health checks and streams', () => {
        expect(run({ req: { path: '/health/ready' } }).metrics.observeRequest).not.toHaveBeenCalled();
        const stream = run({ res: { getHeader: () => 'text/event-stream; charset=utf-8' } });
        expect(stream.metrics.observeRequest).not.toHaveBeenCalled();
    });

    it('makes the request id available to every log and keeps a valid one from the proxy', () => {
        let seen: string | undefined;
        const during = () => { seen = currentRequestId(); };
        const { headers } = run({ req: { get: () => 'proxy-id-1234' }, during });
        expect(seen).toBe('proxy-id-1234');
        expect(headers['x-request-id']).toBe('proxy-id-1234');
        expect(run({ req: { get: () => 'bad\nid' } }).headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });
});

describe('AppLogger', () => {
    it('writes JSON with the request id', () => {
        const write = jest.spyOn(process.stdout, 'write').mockReturnValue(true);
        runWithRequestId('request-1', () => new AppLogger(true).log({ message: 'request', status: 200 }, 'HTTP'));
        const line = JSON.parse(String(write.mock.calls[0][0]));
        write.mockRestore();
        expect(line).toMatchObject({ level: 'log', context: 'HTTP', requestId: 'request-1', message: { status: 200 } });
    });
});

describe('worker probe server', () => {
    const previous = process.env.METRICS_TOKEN;
    afterEach(() => {
        if (previous === undefined) delete process.env.METRICS_TOKEN;
        else process.env.METRICS_TOKEN = previous;
    });

    const get = async (path: string, headers: Record<string, string> = {}, redis: () => Promise<any> = up) => {
        const server = createWorkerProbeServer(buildHealth(up, redis), buildMetrics()).listen(0);
        try {
            return (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, { headers })).status;
        } finally {
            server.close();
        }
    };

    it('fails readiness without Redis but stays alive', async () => {
        await expect(get('/health/ready', {}, fail)).resolves.toBe(503);
        await expect(get('/health/live', {}, fail)).resolves.toBe(200);
    });

    it('hides metrics without the right token', async () => {
        delete process.env.METRICS_TOKEN;
        await expect(get('/metrics', { authorization: 'Bearer undefined' })).resolves.toBe(404);
        process.env.METRICS_TOKEN = 'metrics-test-token';
        await expect(get('/metrics', { authorization: 'Bearer wrong' })).resolves.toBe(404);
        await expect(get('/metrics', { authorization: 'Bearer metrics-test-token' })).resolves.toBe(200);
    });
});
