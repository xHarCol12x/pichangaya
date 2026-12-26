import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { firstValueFrom, of } from 'rxjs';
import {
  DecimalSerializationInterceptor,
  serializeDecimals,
} from './decimal-serialization.interceptor';

describe('DecimalSerializationInterceptor', () => {
  let interceptor: DecimalSerializationInterceptor;

  const createHttpContext = (
    contentType?: string,
    sseMetadata = false,
  ): ExecutionContext => {
    const handler = () => undefined;
    if (sseMetadata) {
      Reflect.defineMetadata('__sse__', true, handler);
    }
    return {
      getType: () => 'http',
      getHandler: () => handler,
      switchToHttp: () => ({
        getResponse: () => ({
          getHeader: (name: string) =>
            name.toLowerCase() === 'content-type' ? contentType : undefined,
        }),
      }),
    } as unknown as ExecutionContext;
  };

  beforeEach(() => {
    interceptor = new DecimalSerializationInterceptor();
  });

  it('recursively converts Prisma.Decimal instances to numbers while preserving Dates and primitives', async () => {
    const createdAt = new Date('2026-06-12T10:00:00.000Z');
    const rawBuffer = Buffer.from('binary-data');
    const payload = {
      id: 'booking-1',
      totalPrice: new Prisma.Decimal('149.90'),
      createdAt,
      rawBuffer,
      isPaid: true,
      notes: null,
      field: {
        id: 'field-1',
        pricePerHour: new Prisma.Decimal('74.95'),
      },
      payments: [
        { amount: new Prisma.Decimal('100.00') },
        { amount: new Prisma.Decimal('49.90') },
      ],
    };

    const next: CallHandler = { handle: () => of(payload) };
    const result = await firstValueFrom(
      interceptor.intercept(createHttpContext('application/json'), next),
    );

    expect(result.totalPrice).toBe(149.9);
    expect(typeof result.totalPrice).toBe('number');
    expect(result.field.pricePerHour).toBe(74.95);
    expect(result.payments).toEqual([{ amount: 100 }, { amount: 49.9 }]);
    expect(result.createdAt).toBe(createdAt);
    expect(result.rawBuffer).toBe(rawBuffer);
    expect(result.isPaid).toBe(true);
    expect(result.notes).toBeNull();
  });

  it('skips transformation on SSE routes', async () => {
    const sseEvent = {
      data: { amount: new Prisma.Decimal('50.00') },
    };
    const next: CallHandler = { handle: () => of(sseEvent) };
    const result = await firstValueFrom(
      interceptor.intercept(createHttpContext('text/event-stream', true), next),
    );

    expect(result).toBe(sseEvent);
    expect(result.data.amount).toBeInstanceOf(Prisma.Decimal);
  });

  it('serializes repeated shared object references and handles circular references without stack overflow', () => {
    const shared = { price: new Prisma.Decimal('45.50'), label: 'hourly' };
    const serializedShared = serializeDecimals({ a: shared, b: shared }) as {
      a: { price: number; label: string };
      b: { price: number; label: string };
    };

    expect(serializedShared.a.price).toBe(45.5);
    expect(serializedShared.b.price).toBe(45.5);
    expect(typeof serializedShared.a.price).toBe('number');
    expect(typeof serializedShared.b.price).toBe('number');
    expect(serializedShared.a).toBe(serializedShared.b);

    const cyclic: Record<string, any> = { amount: new Prisma.Decimal('99.95') };
    cyclic.self = cyclic;
    const serializedCyclic = serializeDecimals(cyclic) as Record<string, any>;

    expect(serializedCyclic.amount).toBe(99.95);
    expect(serializedCyclic.self).toBe(serializedCyclic);
  });

  it('handles primitive and null top-level payloads safely', () => {
    expect(serializeDecimals(null)).toBeNull();
    expect(serializeDecimals(undefined)).toBeUndefined();
    expect(serializeDecimals('ok')).toBe('ok');
    expect(serializeDecimals(42)).toBe(42);
  });
});
