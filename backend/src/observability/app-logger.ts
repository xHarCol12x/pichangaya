import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { currentRequestId } from './request-context';

/** One JSON object per line in production, readable text elsewhere. Adds the id of the current request. */
export class AppLogger extends ConsoleLogger {
    constructor(json = process.env.NODE_ENV === 'production') {
        super({ json });
    }

    protected getJsonLogObject(
        message: unknown,
        options: {
            context: string;
            logLevel: LogLevel;
            writeStreamType?: 'stdout' | 'stderr';
            errorStack?: unknown;
        },
    ) {
        const requestId = currentRequestId();
        return {
            ...super.getJsonLogObject(message, options),
            ...(requestId ? { requestId } : {}),
        };
    }
}
