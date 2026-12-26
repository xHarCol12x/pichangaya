import { Test, TestingModule } from '@nestjs/testing';
import { VenuesService } from './venues.service';
import { PrismaService } from '../prisma.service';

describe('VenuesService', () => {
  let service: VenuesService;

  const mockPrismaService = {
    venue: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    booking: {
      groupBy: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VenuesService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<VenuesService>(VenuesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    const tenantId = 'tenant-1';

    it('returns venues with stats { fields, clients, bookings } using a single booking.groupBy query without N+1', async () => {
      mockPrismaService.venue.findMany.mockResolvedValue([
        {
          id: 'venue-1',
          name: 'Sede Norte',
          address: 'Av. Principal 100',
          tenantId,
          fields: [
            { id: 'field-1', name: 'Cancha 1' },
            { id: 'field-2', name: 'Cancha 2' },
          ],
          _count: { fields: 2, clients: 18 },
        },
        {
          id: 'venue-2',
          name: 'Sede Sur',
          address: 'Av. Secundaria 200',
          tenantId,
          fields: [{ id: 'field-3', name: 'Cancha 3' }],
          _count: { fields: 1, clients: 4 },
        },
      ]);

      mockPrismaService.booking.groupBy.mockResolvedValue([
        { fieldId: 'field-1', _count: { _all: 11 } },
        { fieldId: 'field-2', _count: { _all: 7 } },
      ]);

      const result = await service.findAll(tenantId);

      expect(mockPrismaService.venue.findMany).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.venue.findMany).toHaveBeenCalledWith({
        where: { tenantId, deletedAt: null },
        include: {
          fields: { where: { deletedAt: null } },
          _count: {
            select: {
              fields: { where: { deletedAt: null } },
              clients: { where: { deletedAt: null } },
            },
          },
        },
      });

      expect(mockPrismaService.booking.groupBy).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.booking.groupBy).toHaveBeenCalledWith({
        by: ['fieldId'],
        where: {
          deletedAt: null,
          field: {
            deletedAt: null,
            venue: { tenantId, deletedAt: null },
          },
        },
        _count: { _all: true },
      });

      expect(result).toEqual([
        expect.objectContaining({
          id: 'venue-1',
          stats: { fields: 2, clients: 18, bookings: 18 },
        }),
        expect.objectContaining({
          id: 'venue-2',
          stats: { fields: 1, clients: 4, bookings: 0 },
        }),
      ]);
    });

    it('returns empty array and skips booking.groupBy when tenant has no active venues', async () => {
      mockPrismaService.venue.findMany.mockResolvedValue([]);

      const result = await service.findAll(tenantId);

      expect(result).toEqual([]);
      expect(mockPrismaService.booking.groupBy).not.toHaveBeenCalled();
    });
  });
});
