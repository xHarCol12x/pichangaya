import { Test, TestingModule } from '@nestjs/testing';
import { TasksService } from './tasks.service';
import { PrismaService } from '../prisma.service';
import { RedisService } from '../redis/redis.service';

describe('TasksService', () => {
  let service: TasksService;

  const mockPrisma = {
    tenant: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    analyticsLog: {
      createMany: jest.fn(),
    },
    session: {
      deleteMany: jest.fn(),
    },
    passwordResetToken: {
      deleteMany: jest.fn(),
    },
  };

  const mockRedis = {
    acquireLock: jest.fn(),
    releaseLock: jest.fn(),
    isReady: jest.fn(),
    invalidateUsersAuthCache: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('handleSubscriptionExpiration', () => {
    it('skips execution when another replica holds the distributed lock', async () => {
      mockRedis.acquireLock.mockResolvedValue(null);
      mockRedis.isReady.mockReturnValue(true);

      await service.handleSubscriptionExpiration();

      expect(mockPrisma.tenant.findMany).not.toHaveBeenCalled();
      expect(mockRedis.releaseLock).not.toHaveBeenCalled();
    });

    it('deactivates expired tenants, invalidates member auth cache, and releases lock in finally', async () => {
      mockRedis.acquireLock.mockResolvedValue('lock-token-1');
      mockRedis.isReady.mockReturnValue(true);
      mockPrisma.tenant.findMany.mockResolvedValue([
        {
          id: 'tenant-1',
          name: 'Cancha Norte',
          members: [
            { userId: 'user-owner', role: 'OWNER' },
            { userId: 'user-staff', role: 'MEMBER' },
          ],
        },
        {
          id: 'tenant-2',
          name: 'Cancha Sur',
          members: [{ userId: 'user-admin', role: 'ADMIN' }],
        },
      ]);
      mockPrisma.tenant.updateMany.mockResolvedValue({ count: 2 });
      mockPrisma.analyticsLog.createMany.mockResolvedValue({ count: 2 });

      await service.handleSubscriptionExpiration();

      expect(mockPrisma.tenant.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['tenant-1', 'tenant-2'] } },
        data: { isActive: false },
      });
      expect(mockRedis.invalidateUsersAuthCache).toHaveBeenCalledWith([
        'user-owner',
        'user-staff',
        'user-admin',
      ]);
      expect(mockRedis.releaseLock).toHaveBeenCalledWith(
        'lock:cron:subscription-expiration',
        'lock-token-1',
      );
    });

    it('always releases distributed lock even when Prisma throws an error', async () => {
      mockRedis.acquireLock.mockResolvedValue('lock-token-err');
      mockRedis.isReady.mockReturnValue(true);
      mockPrisma.tenant.findMany.mockRejectedValue(new Error('DB connection lost'));

      await expect(service.handleSubscriptionExpiration()).rejects.toThrow('DB connection lost');

      expect(mockRedis.releaseLock).toHaveBeenCalledWith(
        'lock:cron:subscription-expiration',
        'lock-token-err',
      );
    });
  });

  describe('handleExpiredSessionCleanup', () => {
    it('skips cleanup when lock is held by another replica', async () => {
      mockRedis.acquireLock.mockResolvedValue(null);
      mockRedis.isReady.mockReturnValue(true);

      await service.handleExpiredSessionCleanup();

      expect(mockPrisma.session.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.passwordResetToken.deleteMany).not.toHaveBeenCalled();
    });

    it('purges expired sessions and expired/used password reset tokens and releases lock', async () => {
      mockRedis.acquireLock.mockResolvedValue('lock-token-cleanup');
      mockRedis.isReady.mockReturnValue(true);
      mockPrisma.session.deleteMany.mockResolvedValue({ count: 4 });
      mockPrisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 2 });

      await service.handleExpiredSessionCleanup();

      expect(mockPrisma.session.deleteMany).toHaveBeenCalledWith({
        where: { expiresAt: { lt: expect.any(Date) } },
      });
      expect(mockPrisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
        where: {
          OR: [{ expiresAt: { lt: expect.any(Date) } }, { used: true }],
        },
      });
      expect(mockRedis.releaseLock).toHaveBeenCalledWith(
        'lock:cron:session-cleanup',
        'lock-token-cleanup',
      );
    });
  });
});
