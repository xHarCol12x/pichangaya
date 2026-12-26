import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Observable, map } from 'rxjs';
import { Stream } from 'stream';

const SSE_METADATA_KEY = '__sse__';

function isPrismaDecimal(value: unknown): value is Prisma.Decimal {
  if (!value || typeof value !== 'object') {
    return false;
  }
  if (value instanceof Prisma.Decimal) {
    return true;
  }
  return typeof Prisma.Decimal.isDecimal === 'function' && Prisma.Decimal.isDecimal(value);
}

export function serializeDecimals(
  value: unknown,
  seen = new WeakMap<object, unknown>(),
): unknown {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (isPrismaDecimal(value)) {
    return Number(value.toString());
  }

  if (
    value instanceof Date ||
    Buffer.isBuffer(value) ||
    ArrayBuffer.isView(value) ||
    value instanceof RegExp ||
    value instanceof Map ||
    value instanceof Set ||
    value instanceof Error ||
    value instanceof Stream ||
    typeof (value as any).pipe === 'function' ||
    typeof (value as any).getStream === 'function'
  ) {
    return value;
  }

  if (seen.has(value)) {
    return seen.get(value);
  }

  if (Array.isArray(value)) {
    const result: unknown[] = [];
    seen.set(value, result);
    for (let i = 0; i < value.length; i++) {
      result[i] = serializeDecimals(value[i], seen);
    }
    return result;
  }

  const result: Record<string, unknown> = {};
  seen.set(value, result);
  for (const [key, entry] of Object.entries(value)) {
    result[key] = serializeDecimals(entry, seen);
  }
  return result;
}

@Injectable()
export class DecimalSerializationInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const handler = context.getHandler();
    if (handler && Reflect.getMetadata(SSE_METADATA_KEY, handler)) {
      return next.handle();
    }

    const response = context.switchToHttp().getResponse();
    const contentType = response?.getHeader?.('content-type');
    if (
      typeof contentType === 'string' &&
      contentType.toLowerCase().includes('text/event-stream')
    ) {
      return next.handle();
    }

    return next.handle().pipe(map((data) => serializeDecimals(data)));
  }
}
