import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { limaMonthRange } from '../common/lima-time.util';
import { GetClientsQueryDto } from './dto/get-clients-query.dto';

export interface ClientStats {
    count: number;
    totalSpent: number;
    confirmed: number;
    cancelled: number;
    cancelRatio: number;
    pendingDebt: number;
    lastVisitAt: string | null;
}

export interface ClientsSummary {
    totalClients: number;
    totalBookings: number;
    totalRevenue: number;
    newThisMonth: number;
}

export interface PaginatedClientsResult<T = any> {
    data: T[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        summary: ClientsSummary;
    };
}

const RECENT_CLIENT_BOOKINGS_LIMIT = 8;
const MAX_UNPAGINATED_CLIENTS = 200;

@Injectable()
export class ClientsService {
    constructor(private prisma: PrismaService) { }

    private async attachClientStats<T extends { id: string; _count?: { bookings?: number } }>(
        clients: T[],
    ): Promise<Array<T & { stats: ClientStats }>> {
        if (clients.length === 0) {
            return [];
        }

        const clientIds = clients.map((c) => c.id);
        const groupedStats = await this.prisma.booking.groupBy({
            by: ['clientId', 'status'],
            where: {
                clientId: { in: clientIds },
                deletedAt: null,
            },
            _count: { _all: true },
            _sum: { totalPrice: true },
            _max: { startTime: true },
        });

        const statsMap = new Map<
            string,
            {
                count: number;
                totalSpent: number;
                confirmed: number;
                cancelled: number;
                pendingDebt: number;
                lastVisitAt: string | null;
                lastVisitTimeMs: number | null;
            }
        >();

        for (const row of groupedStats) {
            if (!row.clientId) continue;

            let acc = statsMap.get(row.clientId);
            if (!acc) {
                acc = {
                    count: 0,
                    totalSpent: 0,
                    confirmed: 0,
                    cancelled: 0,
                    pendingDebt: 0,
                    lastVisitAt: null,
                    lastVisitTimeMs: null,
                };
                statsMap.set(row.clientId, acc);
            }

            const rowCount = row._count?._all ?? 0;
            const rowSum = Number(row._sum?.totalPrice ?? 0);

            acc.count += rowCount;
            if (row.status === 'CONFIRMED') {
                acc.confirmed += rowCount;
                acc.totalSpent += rowSum;
            } else if (row.status === 'CANCELLED') {
                acc.cancelled += rowCount;
            } else if (row.status === 'PENDING') {
                acc.pendingDebt += rowSum;
            }

            if (row.status !== 'CANCELLED' && row._max?.startTime) {
                const visitDate = new Date(row._max.startTime);
                if (!Number.isNaN(visitDate.getTime())) {
                    const visitMs = visitDate.getTime();
                    if (acc.lastVisitTimeMs === null || visitMs > acc.lastVisitTimeMs) {
                        acc.lastVisitTimeMs = visitMs;
                        acc.lastVisitAt = visitDate.toISOString();
                    }
                }
            }
        }

        return clients.map((client) => {
            const acc = statsMap.get(client.id);
            const count = acc ? acc.count : client._count?.bookings ?? 0;
            const confirmed = acc?.confirmed ?? 0;
            const cancelled = acc?.cancelled ?? 0;
            const totalSpent = Number((acc?.totalSpent ?? 0).toFixed(2));
            const pendingDebt = Number((acc?.pendingDebt ?? 0).toFixed(2));
            const cancelRatio = count > 0 ? Math.round((cancelled / count) * 100) : 0;

            return {
                ...client,
                stats: {
                    count,
                    totalSpent,
                    confirmed,
                    cancelled,
                    cancelRatio,
                    pendingDebt,
                    lastVisitAt: acc?.lastVisitAt ?? null,
                },
            };
        });
    }

    async findAll(tenantId: string, query?: GetClientsQueryDto) {
        if (query?.venueId) {
            const venue = await this.prisma.venue.findFirst({
                where: { id: query.venueId, tenantId, deletedAt: null },
            });
            if (!venue) {
                throw new NotFoundException('Sede no encontrada o no tienes permisos.');
            }
        }

        const scopeWhere: Prisma.ClientWhereInput = query?.venueId
            ? { venueId: query.venueId, deletedAt: null }
            : { venue: { tenantId, deletedAt: null }, deletedAt: null };

        const search = query?.search?.trim();
        const where: Prisma.ClientWhereInput = search
            ? {
                  ...scopeWhere,
                  OR: [
                      { name: { contains: search, mode: 'insensitive' } },
                      { phone: { contains: search, mode: 'insensitive' } },
                      { email: { contains: search, mode: 'insensitive' } },
                  ],
              }
            : scopeWhere;

        const include = {
            _count: { select: { bookings: { where: { deletedAt: null } } } },
            bookings: {
                where: { deletedAt: null },
                orderBy: { startTime: 'desc' as const },
                take: RECENT_CLIENT_BOOKINGS_LIMIT,
                select: {
                    id: true,
                    status: true,
                    startTime: true,
                    endTime: true,
                    totalPrice: true,
                },
            },
        };

        if (query?.page !== undefined) {
            const page = query.page;
            const limit = query.limit ?? 20;
            const { start: startOfMonth, end: startOfNextMonth } = limaMonthRange();

            const [clients, total, scopeClientCount, totalBookings, revenueAgg, newThisMonth] =
                await Promise.all([
                    this.prisma.client.findMany({
                        where,
                        include,
                        orderBy: { createdAt: 'desc' },
                        skip: (page - 1) * limit,
                        take: limit,
                    }),
                    this.prisma.client.count({ where }),
                    search ? this.prisma.client.count({ where: scopeWhere }) : Promise.resolve(null),
                    this.prisma.booking.count({
                        where: {
                            deletedAt: null,
                            client: scopeWhere,
                        },
                    }),
                    this.prisma.booking.aggregate({
                        where: {
                            deletedAt: null,
                            status: 'CONFIRMED',
                            client: scopeWhere,
                        },
                        _sum: { totalPrice: true },
                    }),
                    this.prisma.client.count({
                        where: {
                            ...scopeWhere,
                            createdAt: {
                                gte: startOfMonth,
                                lt: startOfNextMonth,
                            },
                        },
                    }),
                ]);

            const enrichedClients = await this.attachClientStats(clients);

            return {
                data: enrichedClients,
                meta: {
                    total,
                    page,
                    limit,
                    totalPages: Math.max(1, Math.ceil(total / limit)),
                    summary: {
                        totalClients: scopeClientCount ?? total,
                        totalBookings,
                        totalRevenue: Number(Number(revenueAgg._sum?.totalPrice ?? 0).toFixed(2)),
                        newThisMonth,
                    },
                },
            };
        }

        const clients = await this.prisma.client.findMany({
            where,
            include,
            orderBy: { createdAt: 'desc' },
            take: query?.limit ?? MAX_UNPAGINATED_CLIENTS,
        });

        return this.attachClientStats(clients);
    }

    async findByVenue(venueId: string, tenantId: string) {
        return this.findAll(tenantId, { venueId });
    }

    async findByTenant(tenantId: string) {
        return this.findAll(tenantId);
    }

    async create(tenantId: string, data: { name: string; phone: string; email?: string; notes?: string; venueId: string }) {
        const venue = await this.prisma.venue.findFirst({
            where: { id: data.venueId, tenantId, deletedAt: null }
        });
        if (!venue) {
            throw new NotFoundException('Sede no encontrada o no tienes permisos.');
        }
        return this.prisma.client.create({ data });
    }

    async update(id: string, tenantId: string, data: { name?: string; phone?: string; email?: string; notes?: string; venueId?: string }) {
        const existing = await this.prisma.client.findFirst({
            where: { id, venue: { tenantId, deletedAt: null }, deletedAt: null }
        });
        if (!existing) {
            throw new NotFoundException('Cliente no encontrado o no tienes permisos.');
        }

        if (data.venueId && data.venueId !== existing.venueId) {
            const venue = await this.prisma.venue.findFirst({ where: { id: data.venueId, tenantId, deletedAt: null } });
            if (!venue) {
                throw new NotFoundException('La nueva sede no pertenece a tu organización.');
            }
        }

        return this.prisma.client.update({ where: { id }, data });
    }

    async remove(id: string, tenantId: string) {
        const existing = await this.prisma.client.findFirst({
            where: { id, venue: { tenantId, deletedAt: null }, deletedAt: null }
        });
        if (!existing) {
            throw new NotFoundException('Cliente no encontrado o no tienes permisos.');
        }
        
        // Soft delete
        return this.prisma.client.update({
            where: { id },
            data: { deletedAt: new Date() }
        });
    }
}

