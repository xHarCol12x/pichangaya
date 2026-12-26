import { Logger } from '@nestjs/common';
import type { JobsOptions, Queue } from 'bullmq';

const ENQUEUE_TIMEOUT_MS = 2_000;

/**
 * Adds a job without letting a Redis outage hold the caller: BullMQ waits for the connection with no
 * limit. After a timeout the job stays in this process and is sent if Redis comes back.
 */
export async function enqueueBounded(
    queue: Queue,
    name: string,
    data: unknown,
    logger: Logger,
    options?: JobsOptions,
    timeoutMs = ENQUEUE_TIMEOUT_MS,
): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const added = queue.add(name, data, options).then(
        () => true,
        (err: any) => {
            logger.error(`Could not enqueue ${name}: ${err?.message || err}`);
            return false;
        },
    );
    const timedOut = new Promise<boolean>((resolve) => {
        timer = setTimeout(() => {
            logger.warn(`Redis did not accept ${name} within ${timeoutMs} ms`);
            resolve(false);
        }, timeoutMs);
    });
    try {
        return await Promise.race([added, timedOut]);
    } finally {
        clearTimeout(timer);
    }
}
