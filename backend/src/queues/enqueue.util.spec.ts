import { enqueueBounded } from './enqueue.util';

describe('enqueueBounded', () => {
    const logger = { warn: jest.fn(), error: jest.fn() } as any;

    it('reports a queued job', async () => {
        const queue = { add: jest.fn().mockResolvedValue({}) } as any;
        await expect(enqueueBounded(queue, 'job', {}, logger)).resolves.toBe(true);
    });

    it('gives up waiting when Redis never answers', async () => {
        const queue = { add: () => new Promise(() => undefined) } as any;
        await expect(enqueueBounded(queue, 'job', {}, logger, undefined, 10)).resolves.toBe(false);
    });

    it('reports a rejected job instead of throwing', async () => {
        const queue = { add: jest.fn().mockRejectedValue(new Error('down')) } as any;
        await expect(enqueueBounded(queue, 'job', {}, logger)).resolves.toBe(false);
    });
});
