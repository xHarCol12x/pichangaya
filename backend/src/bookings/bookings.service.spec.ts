import { Test, TestingModule } from '@nestjs/testing';
import { BookingsService } from './bookings.service';
import { PrismaService } from '../prisma.service';
import { PlanAccessService } from '../plans/plan-access.service';
import { Prisma } from '@prisma/client';
import { ConflictException, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';

describe('BookingsService', () => {
  let service: BookingsService;

  const mockPrismaService = {
    booking: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    field: {
      findFirst: jest.fn(),
    },
    client: {
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const mockPlanAccess = { getMonthlyBookingLimit: jest.fn() };

  beforeEach(async () => {
    mockPlanAccess.getMonthlyBookingLimit.mockResolvedValue(null);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        { provide: PlanAccessService, useValue: mockPlanAccess },
      ],
    }).compile();

    service = module.get<BookingsService>(BookingsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const userId = 'user-1';
    const tenantId = 'tenant-1';
    const bookingData = {
      startTime: '2026-06-12T10:00:00Z',
      endTime: '2026-06-12T12:00:00Z',
      totalPrice: 1, // Tampered client price that must be ignored
      status: 'CONFIRMED',
      fieldId: 'field-1',
    };

    it('should throw BadRequestException if endTime is before startTime', async () => {
      const invalidData = { ...bookingData, endTime: '2026-06-12T09:00:00Z' };
      await expect(service.create(userId, tenantId, invalidData)).rejects.toThrow(BadRequestException);
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });

    it('should lookup field inside transaction and throw NotFoundException if missing or not owned', async () => {
      const txFieldFindFirst = jest.fn().mockResolvedValue(null);
      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          field: { findFirst: txFieldFindFirst },
          client: { findFirst: jest.fn() },
          booking: { findFirst: jest.fn(), create: jest.fn() },
        };
        return callback(tx);
      });

      await expect(service.create(userId, tenantId, bookingData)).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.field.findFirst).not.toHaveBeenCalled();
      expect(txFieldFindFirst).toHaveBeenCalledTimes(1);
    });

    it('should lookup client inside transaction and throw NotFoundException if client or venue is deleted', async () => {
      const txClientFindFirst = jest.fn().mockResolvedValue(null);
      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          field: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'field-1',
              pricePerHour: new Prisma.Decimal('80.00'),
              venue: { tenantId },
            }),
          },
          client: { findFirst: txClientFindFirst },
          booking: { findFirst: jest.fn(), create: jest.fn() },
        };
        return callback(tx);
      });

      const dataWithClient = { ...bookingData, clientId: 'client-1' };
      await expect(service.create(userId, tenantId, dataWithClient)).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.client.findFirst).not.toHaveBeenCalled();
      expect(txClientFindFirst).toHaveBeenCalledWith({
        where: {
          id: 'client-1',
          venue: { tenantId, deletedAt: null },
          deletedAt: null,
        },
      });
    });

    it('should throw ConflictException if there is an overlapping booking', async () => {
      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          field: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'field-1',
              pricePerHour: new Prisma.Decimal('75.00'),
              venue: { tenantId },
            }),
          },
          client: { findFirst: jest.fn() },
          booking: {
            findFirst: jest.fn().mockResolvedValue({ id: 'existing-1' }),
          },
        };
        return callback(tx);
      });

      await expect(service.create(userId, tenantId, bookingData)).rejects.toThrow(ConflictException);
    });

    it('should compute authoritative server-side totalPrice inside transaction from field.pricePerHour', async () => {
      const txCreate = jest.fn().mockResolvedValue({
        id: 'booking-1',
        totalPrice: new Prisma.Decimal('160.00'),
        status: 'CONFIRMED',
      });
      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          field: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'field-1',
              pricePerHour: new Prisma.Decimal('80.00'),
              venue: { tenantId },
            }),
          },
          client: { findFirst: jest.fn() },
          booking: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: txCreate,
          },
        };
        return callback(tx);
      });

      const result = await service.create(userId, tenantId, bookingData);

      expect(result.id).toBe('booking-1');
      expect(txCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            totalPrice: 160,
          }),
        }),
      );
    });

    it('should retry on Prisma P2034 serialization conflict and succeed on subsequent attempt', async () => {
      const createdBooking = { id: 'booking-retry-ok', totalPrice: 160 };

      let attempt = 0;
      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        attempt += 1;
        if (attempt === 1) {
          const err: any = new Error('Transaction failed due to a write conflict or a deadlock');
          err.code = 'P2034';
          throw err;
        }
        const tx = {
          $executeRaw: jest.fn(),
          field: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'field-1',
              pricePerHour: 80,
              venue: { tenantId },
            }),
          },
          client: { findFirst: jest.fn() },
          booking: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(createdBooking),
          },
        };
        return callback(tx);
      });

      const result = await service.create(userId, tenantId, bookingData);

      expect(result).toEqual(createdBooking);
      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(2);
    });

    it('takes the field lock before looking for overlaps', async () => {
      const calls: string[] = [];
      mockPrismaService.$transaction.mockImplementation(async (callback) =>
        callback({
          $executeRaw: jest.fn(async () => calls.push('lock')),
          field: { findFirst: jest.fn().mockResolvedValue({ id: 'field-1', pricePerHour: 80 }) },
          client: { findFirst: jest.fn() },
          booking: {
            findFirst: jest.fn(async () => {
              calls.push('overlap-check');
              return null;
            }),
            create: jest.fn(async () => calls.push('insert')),
          },
        }),
      );
      await service.create(userId, tenantId, bookingData);
      expect(calls).toEqual(['lock', 'overlap-check', 'insert']);
      expect(mockPrismaService.$transaction).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ isolationLevel: 'ReadCommitted' }),
      );
    });

    it('retries when Postgres aborts the transaction as a deadlock victim', async () => {
      mockPrismaService.$transaction
        .mockRejectedValueOnce(new Error('PostgresError { code: "40P01", message: "deadlock detected" }'))
        .mockResolvedValueOnce({ id: 'after-deadlock' });
      await expect(service.create(userId, tenantId, bookingData)).resolves.toEqual({ id: 'after-deadlock' });
    });

    it('should throw ConflictException after exhausting P2034 retries', async () => {
      const p2034Error: any = new Error('Write conflict');
      p2034Error.code = 'P2034';
      mockPrismaService.$transaction.mockRejectedValue(p2034Error);

      await expect(service.create(userId, tenantId, bookingData)).rejects.toThrow(ConflictException);
      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(4);
    });

    it('should immediately throw ConflictException on Postgres 23P01 exclusion constraint without retrying', async () => {
      const exclusionError: any = new Error(
        'conflicting key value violates exclusion constraint "booking_no_overlapping_active_slots"',
      );
      exclusionError.code = '23P01';
      mockPrismaService.$transaction.mockRejectedValue(exclusionError);

      await expect(service.create(userId, tenantId, bookingData)).rejects.toThrow(ConflictException);
      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('update', () => {
    const id = 'booking-1';
    const userId = 'user-1';
    const tenantId = 'tenant-1';
    const existingBooking = {
      id,
      fieldId: 'field-1',
      startTime: new Date('2026-06-12T10:00:00Z'),
      endTime: new Date('2026-06-12T11:00:00Z'),
      status: 'CONFIRMED',
      userId,
      field: { id: 'field-1', pricePerHour: new Prisma.Decimal('90.00') },
    };

    it('should read existing booking inside $transaction and throw NotFoundException if missing', async () => {
      const txBookingFindFirst = jest.fn().mockResolvedValue(null);
      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          booking: { findFirst: txBookingFindFirst, update: jest.fn() },
          field: { findFirst: jest.fn() },
          client: { findFirst: jest.fn() },
        };
        return callback(tx);
      });

      await expect(service.update(id, tenantId, {})).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.booking.findFirst).not.toHaveBeenCalled();
      expect(txBookingFindFirst).toHaveBeenCalledTimes(1);
    });

    it('should prevent cross-tenant field update inside transaction', async () => {
      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          booking: { findFirst: jest.fn().mockResolvedValue(existingBooking), update: jest.fn() },
          field: { findFirst: jest.fn().mockResolvedValue(null) },
          client: { findFirst: jest.fn() },
        };
        return callback(tx);
      });

      await expect(service.update(id, tenantId, { fieldId: 'field-other' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should skip overlap collision check when updating status to CANCELLED', async () => {
      const txBookingFindFirst = jest.fn().mockResolvedValueOnce(existingBooking);
      const txBookingUpdate = jest.fn().mockResolvedValue({ ...existingBooking, status: 'CANCELLED' });

      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          booking: {
            findFirst: txBookingFindFirst,
            update: txBookingUpdate,
          },
          field: { findFirst: jest.fn() },
          client: { findFirst: jest.fn() },
        };
        return callback(tx);
      });

      const result = await service.update(id, tenantId, { status: 'CANCELLED' });

      expect(result.status).toBe('CANCELLED');
      expect(txBookingFindFirst).toHaveBeenCalledTimes(1);
      expect(txBookingUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id },
          data: expect.objectContaining({ status: 'CANCELLED' }),
        }),
      );
    });

    it('should ignore tampered client totalPrice when times and field do not change', async () => {
      const txBookingFindFirst = jest
        .fn()
        .mockResolvedValueOnce(existingBooking)
        .mockResolvedValueOnce(null);
      const txBookingUpdate = jest.fn().mockResolvedValue({
        ...existingBooking,
        paymentMethod: 'YAPE',
      });

      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          booking: {
            findFirst: txBookingFindFirst,
            update: txBookingUpdate,
          },
          field: { findFirst: jest.fn() },
          client: { findFirst: jest.fn() },
        };
        return callback(tx);
      });

      await service.update(id, tenantId, {
        paymentMethod: 'YAPE',
        totalPrice: 0.01,
      });

      const updateCallArg = txBookingUpdate.mock.calls[0][0];
      expect(updateCallArg.data).toEqual({ paymentMethod: 'YAPE' });
      expect(updateCallArg.data.totalPrice).toBeUndefined();
    });

    it('should ignore tampered client totalPrice and recompute server-side when endTime or field changes', async () => {
      const txBookingFindFirst = jest
        .fn()
        .mockResolvedValueOnce(existingBooking)
        .mockResolvedValueOnce(null);
      const txBookingUpdate = jest.fn().mockResolvedValue({
        ...existingBooking,
        endTime: new Date('2026-06-12T12:00:00Z'),
        totalPrice: 180,
      });

      mockPrismaService.$transaction.mockImplementation(async (callback) => {
        const tx = {
          $executeRaw: jest.fn(),
          booking: {
            findFirst: txBookingFindFirst,
            update: txBookingUpdate,
          },
          field: { findFirst: jest.fn() },
          client: { findFirst: jest.fn() },
        };
        return callback(tx);
      });

      await service.update(id, tenantId, {
        endTime: '2026-06-12T12:00:00Z',
        totalPrice: 0.01,
      });

      expect(txBookingUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ totalPrice: 180 }),
        }),
      );
    });
  });

  describe('update pricing for bookings in progress', () => {
    const inProgress = () => ({
      id: 'b-1',
      fieldId: 'field-1',
      startTime: new Date(Date.now() - 30 * 60_000),
      endTime: new Date(Date.now() + 90 * 60_000),
      status: 'CONFIRMED',
      totalPrice: 180,
      field: { id: 'field-1', pricePerHour: 90 },
    });

    const runUpdate = async (existing: any, data: any) => {
      const update = jest.fn().mockResolvedValue(existing);
      mockPrismaService.$transaction.mockImplementation(async (callback) =>
        callback({
          $executeRaw: jest.fn(),
          booking: {
            findFirst: jest.fn().mockResolvedValueOnce(existing).mockResolvedValueOnce(null),
            update,
          },
          field: { findFirst: jest.fn() },
          client: { findFirst: jest.fn() },
        }),
      );
      await service.update('b-1', 'tenant-1', data);
      return update.mock.calls[0][0].data;
    };

    it('keeps the agreed price when a booking in progress is finished early', async () => {
      const data = await runUpdate(inProgress(), { endTime: new Date().toISOString() });
      expect(data.endTime).toBeInstanceOf(Date);
      expect(data).not.toHaveProperty('totalPrice');
    });

    it('charges the extra time when a booking in progress is extended', async () => {
      const existing = inProgress();
      const data = await runUpdate(existing, {
        endTime: new Date(existing.endTime.getTime() + 30 * 60_000).toISOString(),
      });
      expect(data.totalPrice).toBe(225);
    });

    it('does not reprice when the same times and field are sent back', async () => {
      const existing = { ...inProgress(), field: { id: 'field-1', pricePerHour: 200 } };
      const data = await runUpdate(existing, {
        fieldId: 'field-1',
        startTime: existing.startTime.toISOString(),
        endTime: existing.endTime.toISOString(),
        status: 'CONFIRMED',
      });
      expect(data).not.toHaveProperty('totalPrice');
    });
  });

  describe('write limits and locks', () => {
    const booking = {
      startTime: '2027-02-10T15:00:00.000Z',
      endTime: '2027-02-10T16:00:00.000Z',
      status: 'PENDING',
      fieldId: 'field-1',
    };

    const buildTx = (count: number) => ({
      $executeRaw: jest.fn(),
      booking: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(count),
        create: jest.fn().mockResolvedValue({ id: 'b-1' }),
      },
      field: { findFirst: jest.fn().mockResolvedValue({ id: 'field-1', pricePerHour: 90 }) },
      client: { findFirst: jest.fn() },
    });
    const useTx = (tx: any) =>
      mockPrismaService.$transaction.mockImplementation(async (callback) => callback(tx));

    it('locks the booking row before reading it on update', async () => {
      const order: string[] = [];
      useTx({
        $executeRaw: jest.fn(async (sql: TemplateStringsArray) => {
          order.push(sql.join('?').includes('FOR UPDATE') ? 'row-lock' : 'field-lock');
        }),
        booking: {
          findFirst: jest.fn(async () => {
            order.push('read');
            return null;
          }),
        },
      });
      await expect(service.update('b-1', 'tenant-1', {})).rejects.toThrow(NotFoundException);
      expect(order).toEqual(['row-lock', 'read']);
    });

    it('rejects a booking once the plan reached its limit for that month', async () => {
      mockPlanAccess.getMonthlyBookingLimit.mockResolvedValue(50);
      const tx = buildTx(50);
      useTx(tx);
      await expect(service.create('u', 'tenant-1', booking)).rejects.toThrow(ForbiddenException);
      expect(tx.booking.create).not.toHaveBeenCalled();
      expect(tx.booking.count.mock.calls[0][0].where.startTime).toEqual({
        gte: new Date('2027-02-01T05:00:00.000Z'),
        lt: new Date('2027-03-01T05:00:00.000Z'),
      });
    });

    it('accepts a booking below the monthly limit', async () => {
      mockPlanAccess.getMonthlyBookingLimit.mockResolvedValue(50);
      useTx(buildTx(49));
      await expect(service.create('u', 'tenant-1', booking)).resolves.toEqual({ id: 'b-1' });
    });

    it('rejects a phone that already holds the maximum of upcoming bookings', async () => {
      const tx = buildTx(3);
      useTx(tx);
      await expect(
        service.create('u', 'tenant-1', booking, { phone: '999', maxUpcoming: 3 }),
      ).rejects.toThrow(ConflictException);
      expect(tx.booking.create).not.toHaveBeenCalled();
    });
  });

  describe('PII protection on booking reads', () => {
    it('findAllForTenant should select safe user fields and never use user: true', async () => {
      mockPrismaService.booking.findMany.mockResolvedValue([]);

      await service.findAllForTenant('tenant-1');

      expect(mockPrismaService.booking.findMany).toHaveBeenCalledTimes(1);
      const queryArgs = mockPrismaService.booking.findMany.mock.calls[0][0];
      expect(queryArgs.include.user).not.toBe(true);
      expect(queryArgs.include.user).toEqual({
        select: { id: true, name: true, email: true, role: true },
      });
      expect(queryArgs.include.user.select.password).toBeUndefined();
    });

    it('findOne should select safe user fields and never use user: true', async () => {
      mockPrismaService.booking.findFirst.mockResolvedValue({ id: 'booking-1' });

      await service.findOne('booking-1', 'tenant-1');

      expect(mockPrismaService.booking.findFirst).toHaveBeenCalledTimes(1);
      const queryArgs = mockPrismaService.booking.findFirst.mock.calls[0][0];
      expect(queryArgs.include.user).not.toBe(true);
      expect(queryArgs.include.user).toEqual({
        select: { id: true, name: true, email: true, role: true },
      });
      expect(queryArgs.include.user.select.password).toBeUndefined();
    });
  });

  describe('findAllForTenant filtering and pagination', () => {
    const tenantId = 'tenant-1';
    const venueId = '11111111-1111-4111-8111-111111111111';
    const fieldId = '22222222-2222-4222-8222-222222222222';

    it('caps unpaginated reads that have no bounded window', async () => {
      mockPrismaService.booking.findMany.mockResolvedValue([]);
      await service.findAllForTenant(tenantId);
      await service.findAllForTenant(tenantId, { from: '2026-01-01T00:00:00.000Z' });
      await service.findAllForTenant(tenantId, {
        from: '2020-01-01T00:00:00.000Z',
        to: '2026-01-01T00:00:00.000Z',
      });
      for (const [args] of mockPrismaService.booking.findMany.mock.calls) {
        expect(args.take).toBe(200);
      }
    });

    it('returns every booking of a month-sized window so totals are not truncated', async () => {
      mockPrismaService.booking.findMany.mockResolvedValue([]);
      await service.findAllForTenant(tenantId, {
        from: '2026-07-01T05:00:00.000Z',
        to: '2026-08-01T04:59:59.999Z',
      });
      expect(mockPrismaService.booking.findMany.mock.calls[0][0].take).toBeUndefined();
    });

    it('returns Booking[] directly and does not call count when page is omitted', async () => {
      const bookings = [{ id: 'booking-1' }];
      mockPrismaService.booking.findMany.mockResolvedValue(bookings);

      const result = await service.findAllForTenant(tenantId, {
        venueId,
        limit: 50,
      });

      expect(result).toEqual(bookings);
      expect(mockPrismaService.booking.count).not.toHaveBeenCalled();
      expect(mockPrismaService.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deletedAt: null,
            field: {
              deletedAt: null,
              venue: { tenantId, deletedAt: null, id: venueId },
            },
          },
          orderBy: { startTime: 'asc' },
          take: 50,
        }),
      );
    });

    it('returns paginated { data, meta } with overlap window filters and currentMonthCount when page is provided', async () => {
      const from = '2026-06-01T00:00:00.000Z';
      const to = '2026-06-08T00:00:00.000Z';
      const pageData = [{ id: 'booking-1' }, { id: 'booking-2' }];

      mockPrismaService.booking.findMany.mockResolvedValue(pageData);
      mockPrismaService.booking.count
        .mockResolvedValueOnce(25)
        .mockResolvedValueOnce(14);

      const result = await service.findAllForTenant(tenantId, {
        venueId,
        fieldId,
        from,
        to,
        status: 'CONFIRMED',
        page: 1,
        limit: 10,
      });

      expect(result).toEqual({
        data: pageData,
        meta: {
          total: 25,
          page: 1,
          limit: 10,
          totalPages: 3,
          currentMonthCount: 14,
        },
      });

      expect(mockPrismaService.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deletedAt: null,
            field: {
              deletedAt: null,
              venue: { tenantId, deletedAt: null, id: venueId },
            },
            fieldId,
            status: 'CONFIRMED',
            startTime: { lt: new Date(to) },
            endTime: { gt: new Date(from) },
          },
          orderBy: { startTime: 'desc' },
          skip: 0,
          take: 10,
        }),
      );

      expect(mockPrismaService.booking.count).toHaveBeenCalledTimes(2);
      const currentMonthCall = mockPrismaService.booking.count.mock.calls[1][0];
      expect(currentMonthCall.where.deletedAt).toBeNull();
      expect(currentMonthCall.where.field).toEqual({
        deletedAt: null,
        venue: { tenantId, deletedAt: null, id: venueId },
      });
      expect(currentMonthCall.where.startTime.gte).toBeInstanceOf(Date);
      expect(currentMonthCall.where.startTime.lt).toBeInstanceOf(Date);
      expect(currentMonthCall.where.startTime.lt.getTime()).toBeGreaterThan(
        currentMonthCall.where.startTime.gte.getTime(),
      );
    });

    it('applies only endTime > from when only from is provided and only startTime < to when only to is provided', async () => {
      const from = '2026-06-10T00:00:00.000Z';
      const to = '2026-06-15T00:00:00.000Z';
      mockPrismaService.booking.findMany.mockResolvedValue([]);

      await service.findAllForTenant(tenantId, { from });
      const fromWhere = mockPrismaService.booking.findMany.mock.calls[0][0].where;
      expect(fromWhere.endTime).toEqual({ gt: new Date(from) });
      expect(fromWhere.startTime).toBeUndefined();

      await service.findAllForTenant(tenantId, { to });
      const toWhere = mockPrismaService.booking.findMany.mock.calls[1][0].where;
      expect(toWhere.startTime).toEqual({ lt: new Date(to) });
      expect(toWhere.endTime).toBeUndefined();
    });
  });
});
