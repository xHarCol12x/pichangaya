import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { Field, Venue } from '@prisma/client';
import { assertNoUpcomingBookings } from '../fields/upcoming-bookings.util';

export interface VenueStats {
    fields: number;
    clients: number;
    bookings: number;
}

export type VenueWithStats = Venue & {
    fields: Field[];
    _count: {
        fields: number;
        clients: number;
    };
    stats: VenueStats;
};

@Injectable()
export class VenuesService {
    constructor(private prisma: PrismaService) { }

    async findAll(tenantId: string): Promise<VenueWithStats[]> {
        const venues = await this.prisma.venue.findMany({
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

        if (venues.length === 0) {
            return [];
        }

        const bookingCountsByField = await this.prisma.booking.groupBy({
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

        const fieldToVenueId = new Map<string, string>();
        for (const venue of venues) {
            for (const field of venue.fields) {
                fieldToVenueId.set(field.id, venue.id);
            }
        }

        const bookingsByVenue = new Map<string, number>();
        for (const row of bookingCountsByField) {
            const venueId = fieldToVenueId.get(row.fieldId);
            if (!venueId) continue;
            const count = row._count?._all ?? 0;
            bookingsByVenue.set(venueId, (bookingsByVenue.get(venueId) ?? 0) + count);
        }

        return venues.map((venue) => ({
            ...venue,
            stats: {
                fields: venue._count.fields,
                clients: venue._count.clients,
                bookings: bookingsByVenue.get(venue.id) ?? 0,
            },
        }));
    }

    async findOne(id: string, tenantId: string): Promise<Venue | null> {
        const venue = await this.prisma.venue.findFirst({
            where: { id, tenantId, deletedAt: null },
            include: { fields: { where: { deletedAt: null } } },
        });
        if (!venue) {
            throw new NotFoundException('Sede no encontrada.');
        }
        return venue;
    }

    async create(tenantId: string, data: { name: string; address: string; description?: string }): Promise<Venue> {
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM "Tenant" WHERE id = ${tenantId} FOR UPDATE`;

            // 1. Get tenant and their plan
            const tenant = await tx.tenant.findUnique({
                where: { id: tenantId },
                select: { plan: true }
            });

            if (!tenant) throw new NotFoundException('Tenant no encontrado');

            const plan = await tx.subscriptionPlan.findUnique({
                where: { code: tenant.plan }
            });

            if (!plan) throw new ForbiddenException('Plan de suscripción no válido');

            // 2. Count current active venues
            const currentVenuesCount = await tx.venue.count({
                where: { tenantId, deletedAt: null }
            });

            // 3. Validate limit
            if (currentVenuesCount >= plan.limitVenues) {
                throw new ForbiddenException(
                    `Has alcanzado el límite de sedes (${plan.limitVenues}) para el plan ${plan.name}. Mejora tu suscripción.`
                );
            }

            return tx.venue.create({
                data: {
                    ...data,
                    tenant: { connect: { id: tenantId } }
                }
            });
        });
    }

    async update(id: string, tenantId: string, data: { name?: string; address?: string; description?: string }): Promise<Venue> {
        const existing = await this.prisma.venue.findFirst({ where: { id, tenantId, deletedAt: null } });
        if (!existing) {
            throw new NotFoundException('Sede no encontrada o no tienes permisos.');
        }
        return this.prisma.venue.update({
            where: { id },
            data,
        });
    }

    async remove(id: string, tenantId: string): Promise<Venue> {
        return this.prisma.$transaction(async (tx) => {
            const existing = await tx.venue.findFirst({
                where: { id, tenantId, deletedAt: null },
                select: { id: true },
            });
            if (!existing) {
                throw new NotFoundException('Sede no encontrada o no tienes permisos.');
            }
            const fields = await tx.field.findMany({
                where: { venueId: id, deletedAt: null },
                select: { id: true },
            });
            await assertNoUpcomingBookings(tx, fields.map((field) => field.id), 'la sede');
            return tx.venue.update({ where: { id }, data: { deletedAt: new Date() } });
        });
    }
}
