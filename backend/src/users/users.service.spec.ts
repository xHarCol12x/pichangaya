import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma.service';

describe('UsersService', () => {
    let service: UsersService;

    const mockPrismaService = {
        user: {
            findUnique: jest.fn(),
            update: jest.fn(),
        },
        tenant: {
            findUnique: jest.fn(),
            update: jest.fn(),
        },
        tenantMembership: {
            findMany: jest.fn(),
        },
        subscriptionPlan: {
            findUnique: jest.fn(),
        },
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UsersService,
                {
                    provide: PrismaService,
                    useValue: mockPrismaService,
                },
            ],
        }).compile();

        service = module.get<UsersService>(UsersService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('updateMySettings', () => {
        it('merges dashboardLayouts and dashboardVersion while preserving existing admin featureOverrides', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                featureOverrides: {
                    canDeleteBookings: true,
                    canUsePredictiveAI: false,
                    dashboardVersion: '8.0',
                },
            });

            const expectedLayouts = { lg: [{ i: 'kpis', x: 0, y: 0, w: 12, h: 6 }] };
            mockPrismaService.user.update.mockResolvedValue({
                id: 'user-1',
                name: 'Updated Name',
                themePreference: 'dark',
                emailNotifications: false,
                featureOverrides: {
                    canDeleteBookings: true,
                    canUsePredictiveAI: false,
                    dashboardLayouts: expectedLayouts,
                    dashboardVersion: '9.0',
                },
            });

            const result = await service.updateMySettings('user-1', {
                name: 'Updated Name',
                themePreference: 'dark',
                emailNotifications: false,
                dashboardLayouts: expectedLayouts,
                dashboardVersion: '9.0',
            });

            expect(mockPrismaService.user.findUnique).toHaveBeenCalledWith({
                where: { id: 'user-1' },
                select: { featureOverrides: true },
            });

            expect(mockPrismaService.user.update).toHaveBeenCalledWith({
                where: { id: 'user-1' },
                data: {
                    name: 'Updated Name',
                    themePreference: 'dark',
                    emailNotifications: false,
                    featureOverrides: {
                        canDeleteBookings: true,
                        canUsePredictiveAI: false,
                        dashboardLayouts: expectedLayouts,
                        dashboardVersion: '9.0',
                    },
                },
                select: {
                    id: true,
                    name: true,
                    themePreference: true,
                    emailNotifications: true,
                    featureOverrides: true,
                    updatedAt: true,
                },
            });

            expect(result.featureOverrides).toEqual({
                canDeleteBookings: true,
                canUsePredictiveAI: false,
                dashboardLayouts: expectedLayouts,
                dashboardVersion: '9.0',
            });
        });

        it('updates profile fields without querying featureOverrides when layout fields are omitted', async () => {
            mockPrismaService.user.update.mockResolvedValue({
                id: 'user-1',
                name: 'Jane Doe',
                themePreference: 'light',
                emailNotifications: true,
                featureOverrides: { canDeleteBookings: true },
            });

            await service.updateMySettings('user-1', {
                name: 'Jane Doe',
                themePreference: 'light',
                emailNotifications: true,
            });

            expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();
            expect(mockPrismaService.user.update).toHaveBeenCalledWith({
                where: { id: 'user-1' },
                data: {
                    name: 'Jane Doe',
                    themePreference: 'light',
                    emailNotifications: true,
                },
                select: {
                    id: true,
                    name: true,
                    themePreference: true,
                    emailNotifications: true,
                    featureOverrides: true,
                    updatedAt: true,
                },
            });
        });
    });
});
