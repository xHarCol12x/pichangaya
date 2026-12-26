import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ClientsService } from './clients.service';
import { PrismaService } from '../prisma.service';

describe('ClientsService', () => {
  let service: ClientsService;

  const mockPrismaService = {
    venue: {
      findFirst: jest.fn(),
    },
    client: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    booking: {
      groupBy: jest.fn(),
      count: jest.fn(),
      aggregate: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClientsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<ClientsService>(ClientsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    const tenantId = 'tenant-1';
    const venueId = '11111111-1111-4111-8111-111111111111';

    it('throws NotFoundException when venueId does not belong to tenant', async () => {
      mockPrismaService.venue.findFirst.mockResolvedValue(null);

      await expect(service.findAll(tenantId, { venueId, page: 1 })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrismaService.client.findMany).not.toHaveBeenCalled();
    });

    it('supports pagination, case-insensitive search, capped top-8 bookings with startTime/endTime, and SQL stats aggregation', async () => {
      mockPrismaService.venue.findFirst.mockResolvedValue({ id: venueId, tenantId });

      const recentBookings = [
        {
          id: 'booking-1',
          status: 'CONFIRMED',
          startTime: new Date('2026-06-12T18:00:00.000Z'),
          endTime: new Date('2026-06-12T19:00:00.000Z'),
          totalPrice: new Prisma.Decimal('120.00'),
        },
      ];

      mockPrismaService.client.findMany.mockResolvedValue([
        {
          id: 'client-1',
          name: 'Juan Perez',
          phone: '999888777',
          email: 'juan@example.com',
          venueId,
          _count: { bookings: 5 },
          bookings: recentBookings,
        },
        {
          id: 'client-2',
          name: 'Juana Gomez',
          phone: '999111222',
          email: 'juana@example.com',
          venueId,
          _count: { bookings: 0 },
          bookings: [],
        },
      ]);

      mockPrismaService.client.count
        .mockResolvedValueOnce(12) // filtered search total
        .mockResolvedValueOnce(40) // scope totalClients
        .mockResolvedValueOnce(6); // newThisMonth

      mockPrismaService.booking.count.mockResolvedValue(85);
      mockPrismaService.booking.aggregate.mockResolvedValue({
        _sum: { totalPrice: new Prisma.Decimal('9450.50') },
      });

      mockPrismaService.booking.groupBy.mockResolvedValue([
        {
          clientId: 'client-1',
          status: 'CONFIRMED',
          _count: { _all: 3 },
          _sum: { totalPrice: new Prisma.Decimal('360.00') },
          _max: { startTime: new Date('2026-06-12T18:00:00.000Z') },
        },
        {
          clientId: 'client-1',
          status: 'PENDING',
          _count: { _all: 1 },
          _sum: { totalPrice: new Prisma.Decimal('100.50') },
          _max: { startTime: new Date('2026-06-15T20:00:00.000Z') },
        },
        {
          clientId: 'client-1',
          status: 'CANCELLED',
          _count: { _all: 1 },
          _sum: { totalPrice: new Prisma.Decimal('80.00') },
          _max: { startTime: new Date('2026-06-20T20:00:00.000Z') },
        },
      ]);

      const result = await service.findAll(tenantId, {
        venueId,
        search: 'juan',
        page: 2,
        limit: 10,
      });

      expect(mockPrismaService.client.findMany).toHaveBeenCalledWith({
        where: {
          venueId,
          deletedAt: null,
          OR: [
            { name: { contains: 'juan', mode: 'insensitive' } },
            { phone: { contains: 'juan', mode: 'insensitive' } },
            { email: { contains: 'juan', mode: 'insensitive' } },
          ],
        },
        include: {
          _count: { select: { bookings: { where: { deletedAt: null } } } },
          bookings: {
            where: { deletedAt: null },
            orderBy: { startTime: 'desc' },
            take: 8,
            select: {
              id: true,
              status: true,
              startTime: true,
              endTime: true,
              totalPrice: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: 10,
        take: 10,
      });

      expect(mockPrismaService.booking.groupBy).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.booking.groupBy).toHaveBeenCalledWith({
        by: ['clientId', 'status'],
        where: {
          clientId: { in: ['client-1', 'client-2'] },
          deletedAt: null,
        },
        _count: { _all: true },
        _sum: { totalPrice: true },
        _max: { startTime: true },
      });

      expect(result).toEqual({
        data: [
          expect.objectContaining({
            id: 'client-1',
            bookings: recentBookings,
            stats: {
              count: 5,
              totalSpent: 360,
              confirmed: 3,
              cancelled: 1,
              cancelRatio: 20,
              pendingDebt: 100.5,
              lastVisitAt: '2026-06-15T20:00:00.000Z',
            },
          }),
          expect.objectContaining({
            id: 'client-2',
            stats: {
              count: 0,
              totalSpent: 0,
              confirmed: 0,
              cancelled: 0,
              cancelRatio: 0,
              pendingDebt: 0,
              lastVisitAt: null,
            },
          }),
        ],
        meta: {
          total: 12,
          page: 2,
          limit: 10,
          totalPages: 2,
          summary: {
            totalClients: 40,
            totalBookings: 85,
            totalRevenue: 9450.5,
            newThisMonth: 6,
          },
        },
      });
    });

    it('returns enriched array directly when page is omitted and skips booking.groupBy when empty', async () => {
      mockPrismaService.client.findMany.mockResolvedValue([]);

      const result = await service.findByTenant(tenantId);

      expect(result).toEqual([]);
      expect(mockPrismaService.client.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 200 }),
      );
      expect(mockPrismaService.booking.groupBy).not.toHaveBeenCalled();
      expect(mockPrismaService.booking.aggregate).not.toHaveBeenCalled();
    });
  });
});
