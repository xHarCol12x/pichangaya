import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { Prisma } from '@prisma/client';
import { firstValueFrom } from 'rxjs';
import { addDays, limaDate, limaDayRange } from '../common/lima-time.util';
import { PrismaService } from '../prisma.service';
import { DemandRow, DemandSummary, FORECAST_DAYS, FORECAST_WEEKS, summarizeDemand } from './demand-summary';

const PREDICTION_HISTORY_DAYS = 90;

@Injectable()
export class AnalyticsService {
    private readonly logger = new Logger(AnalyticsService.name);

    constructor(
        private prisma: PrismaService,
        private httpService: HttpService,
    ) { }

    async getDashboardStats(tenantId: string) {
        const ofTenant = { deletedAt: null, field: { venue: { tenantId } } };
        const [revenue, bookings, users] = await Promise.all([
            this.prisma.booking.aggregate({
                where: { ...ofTenant, status: 'CONFIRMED' },
                _sum: { totalPrice: true },
            }),
            this.prisma.booking.count({ where: ofTenant }),
            this.prisma.client.count({ where: { venue: { tenantId }, deletedAt: null } }),
        ]);
        return { revenue: Number(revenue._sum.totalPrice ?? 0), bookings, users };
    }

    async getSummary(tenantId: string, days: number, venueId?: string): Promise<DemandSummary> {
        const today = limaDate();
        const historyDays = Math.max(2 * days, FORECAST_WEEKS * 7);
        const rows = await this.loadDemand(
            tenantId, addDays(today, -historyDays), addDays(today, FORECAST_DAYS), venueId,
        );
        return summarizeDemand(rows, today, days);
    }

    async getAiPrediction(tenantId: string) {
        const today = limaDate();
        const from = addDays(today, -PREDICTION_HISTORY_DAYS);
        const perDay = new Map<string, number>();
        for (const row of await this.loadDemand(tenantId, from, today)) {
            perDay.set(row.date, (perDay.get(row.date) ?? 0) + row.bookings);
        }
        const historicalData: Array<{ date: string; bookings: number }> = [];
        const firstDay = [...perDay.keys()].sort()[0];
        for (let date = firstDay; date && date < today; date = addDays(date, 1)) {
            historicalData.push({ date, bookings: perDay.get(date) ?? 0 });
        }

        try {
            const aiServiceUrl = (process.env.AI_SERVICE_URL || 'http://ai-service:8000').replace(/\/$/, '');
            const response = await firstValueFrom(
                this.httpService.post(
                    `${aiServiceUrl}/predict`,
                    { historical_data: historicalData },
                    {
                        headers: { 'x-ai-token': process.env.AI_SERVICE_TOKEN || '' },
                        timeout: 5000,
                    },
                ),
            );
            return response.data;
        } catch (err: any) {
            this.logger.warn(`AI service unavailable: ${err?.message || err}`);
            throw new ServiceUnavailableException('La predicción no está disponible en este momento.');
        }
    }

    /** Bookings per Lima day and hour, from `from` (inclusive) to `to` (exclusive). */
    private async loadDemand(
        tenantId: string,
        from: string,
        to: string,
        venueId?: string,
    ): Promise<DemandRow[]> {
        const start = limaDayRange(from).start;
        const end = limaDayRange(to).start;
        const venueFilter = venueId ? Prisma.sql`AND v.id = ${venueId}` : Prisma.empty;
        // Columns store UTC without zone, so Lima time is a fixed subtraction
        return this.prisma.$queryRaw<DemandRow[]>`
            SELECT to_char(b."startTime" - interval '5 hours', 'YYYY-MM-DD') AS "date",
                   extract(hour FROM b."startTime" - interval '5 hours')::int AS "hour",
                   (count(*) FILTER (WHERE b.status <> 'CANCELLED'))::int AS "bookings",
                   (count(*) FILTER (WHERE b.status = 'CANCELLED'))::int AS "cancelled",
                   coalesce(sum(b."totalPrice") FILTER (WHERE b.status = 'CONFIRMED'), 0)::float8 AS "revenue"
            FROM "Booking" b
            JOIN "Field" f ON f.id = b."fieldId"
            JOIN "Venue" v ON v.id = f."venueId"
            WHERE v."tenantId" = ${tenantId} ${venueFilter}
              AND v."deletedAt" IS NULL AND f."deletedAt" IS NULL AND b."deletedAt" IS NULL
              AND b."startTime" >= ${start} AND b."startTime" < ${end}
            GROUP BY 1, 2`;
    }
}
