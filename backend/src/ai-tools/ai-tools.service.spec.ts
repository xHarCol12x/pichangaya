import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AiToolsService } from './ai-tools.service';
import { PrismaService } from '../prisma.service';
import { BookingsService } from '../bookings/bookings.service';

describe('AiToolsService', () => {
  let service: AiToolsService;

  const mockPrisma = {
    venue: {
      findFirst: jest.fn(),
    },
    tenantMembership: {
      findFirst: jest.fn(),
    },
    field: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    client: {
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    booking: {
      findMany: jest.fn(),
    },
  };

  const mockBookingsService = {
    create: jest.fn(),
  };

  const activeVenue = {
    id: 'venue-1',
    tenantId: 'tenant-1',
    tenant: {
      id: 'tenant-1',
      isActive: true,
      subscriptionEndsAt: new Date(Date.now() + 86_400_000),
    },
  };

  beforeEach(async () => {
    jest.useFakeTimers({ now: new Date('2026-06-20T12:00:00.000Z'), advanceTimers: true });
    process.env.FRONTEND_URL = 'https://app.pichangalibre.xyz';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiToolsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: BookingsService, useValue: mockBookingsService },
      ],
    }).compile();

    service = module.get<AiToolsService>(AiToolsService);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('delegates booking creation to BookingsService.create and preserves response shape', async () => {
    mockPrisma.venue.findFirst.mockResolvedValue(activeVenue);
    mockPrisma.tenantMembership.findFirst.mockResolvedValue({ userId: 'admin-1' });
    mockPrisma.field.findFirst.mockResolvedValue({
      id: 'field-1',
      venueId: 'venue-1',
      pricePerHour: new Prisma.Decimal('65.00'),
    });
    mockPrisma.client.findFirst.mockResolvedValue({ id: 'client-1', phone: '999111222' });
    mockBookingsService.create.mockResolvedValue({
      id: 'booking-123',
      totalPrice: new Prisma.Decimal('130.00'),
    });

    const result = await service.createBooking(
      {
        venueId: 'venue-1',
        fieldId: 'field-1',
        clientName: 'Carlos',
        clientPhone: '999111222',
        startTime: '2026-07-01T18:00:00.000Z',
        endTime: '2026-07-01T20:00:00.000Z',
      },
      'tenant-1',
    );

    expect(mockBookingsService.create).toHaveBeenCalledWith('admin-1', 'tenant-1', {
      startTime: '2026-07-01T18:00:00.000Z',
      endTime: '2026-07-01T20:00:00.000Z',
      status: 'PENDING',
      fieldId: 'field-1',
      clientId: 'client-1',
    }, {
      phone: '999111222',
      maxUpcoming: 3,
    });

    expect(result).toEqual({
      success: true,
      bookingId: 'booking-123',
      mensaje_para_ia:
        'Reserva creada con éxito. Informa al cliente que el total es 130 y pásale el link de pago.',
      link_pago: 'https://app.pichangalibre.xyz/pagar/booking-123',
    });
  });

  it('recovers cleanly from a concurrent P2002 client-creation race by re-fetching active client', async () => {
    mockPrisma.venue.findFirst.mockResolvedValue(activeVenue);
    mockPrisma.tenantMembership.findFirst.mockResolvedValue({ userId: 'admin-1' });
    mockPrisma.field.findFirst.mockResolvedValue({
      id: 'field-1',
      venueId: 'venue-1',
      pricePerHour: new Prisma.Decimal('50.00'),
    });
    mockPrisma.client.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'client-raced', phone: '988777666' });

    const p2002Error: any = new Error('Unique constraint failed');
    p2002Error.code = 'P2002';
    mockPrisma.client.create.mockRejectedValue(p2002Error);

    mockBookingsService.create.mockResolvedValue({
      id: 'booking-race-ok',
      totalPrice: new Prisma.Decimal('50.00'),
    });

    const result = await service.createBooking(
      {
        venueId: 'venue-1',
        fieldId: 'field-1',
        clientName: 'Ana',
        clientPhone: '988777666',
        startTime: '2026-07-01T18:00:00.000Z',
        endTime: '2026-07-01T19:00:00.000Z',
      },
      'tenant-1',
    );

    expect(mockPrisma.client.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.client.findFirst).toHaveBeenCalledTimes(2);
    expect(mockBookingsService.create).toHaveBeenCalledWith('admin-1', 'tenant-1', {
      startTime: '2026-07-01T18:00:00.000Z',
      endTime: '2026-07-01T19:00:00.000Z',
      status: 'PENDING',
      fieldId: 'field-1',
      clientId: 'client-raced',
    }, {
      phone: '988777666',
      maxUpcoming: 3,
    });
    expect(result.bookingId).toBe('booking-race-ok');
  });

  it.each([
    ['in the past', '2026-06-19T18:00:00.000Z', '2026-06-19T19:00:00.000Z'],
    ['more than 60 days ahead', '2026-09-01T18:00:00.000Z', '2026-09-01T19:00:00.000Z'],
    ['longer than 4 hours', '2026-07-01T10:00:00.000Z', '2026-07-01T14:30:00.000Z'],
  ])('rejects a booking %s before writing anything', async (_case, startTime, endTime) => {
    mockPrisma.venue.findFirst.mockResolvedValue(activeVenue);
    await expect(
      service.createBooking(
        {
          venueId: 'venue-1',
          fieldId: 'field-1',
          clientName: 'Ana',
          clientPhone: '988777666',
          startTime,
          endTime,
        },
        'tenant-1',
      ),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.client.create).not.toHaveBeenCalled();
    expect(mockBookingsService.create).not.toHaveBeenCalled();
  });

  it('reports availability for the Lima day, including bookings that overlap its edges', async () => {
    mockPrisma.venue.findFirst.mockResolvedValue(activeVenue);
    mockPrisma.field.findMany.mockResolvedValue([
      { id: 'field-1', name: 'Cancha 1', type: 'F5', pricePerHour: new Prisma.Decimal('80') },
    ]);
    mockPrisma.booking.findMany.mockResolvedValue([
      {
        fieldId: 'field-1',
        startTime: new Date('2026-07-02T01:00:00.000Z'),
        endTime: new Date('2026-07-02T02:00:00.000Z'),
      },
    ]);

    const res = await service.getAvailability('2026-07-01', 'venue-1', 'tenant-1');

    expect(mockPrisma.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          startTime: { lt: new Date('2026-07-02T05:00:00.000Z') },
          endTime: { gt: new Date('2026-07-01T05:00:00.000Z') },
        }),
      }),
    );
    expect(res.canchas[0].ocupado_en_estos_horarios).toEqual([
      { desde: '2026-07-01T20:00:00-05:00', hasta: '2026-07-01T21:00:00-05:00' },
    ]);
  });

  it('computes price cleanly from Decimal field.pricePerHour in getPrice', async () => {
    mockPrisma.field.findFirst.mockResolvedValue({
      id: 'field-1',
      pricePerHour: new Prisma.Decimal('72.50'),
      venue: activeVenue,
    });

    const res = await service.getPrice('field-1', 2, 'tenant-1');
    expect(res).toEqual({
      fieldId: 'field-1',
      precio_total: 145,
      moneda: 'PEN',
    });
  });
});
