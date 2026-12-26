import {
    Injectable,
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { BookingsService } from '../bookings/bookings.service';
import { CreateAiBookingDto } from './dto/create-ai-booking.dto';
import { InstantRange, limaDayRange, toLimaIso } from '../common/lima-time.util';

const HOUR_MS = 3_600_000;
/** Limits for bookings made by the bot, which any WhatsApp user can reach. */
const MAX_BOT_BOOKING_HOURS = 4;
const MAX_BOT_DAYS_AHEAD = 60;
const MAX_BOT_UPCOMING_BOOKINGS = 3;

@Injectable()
export class AiToolsService {
    constructor(
        private prisma: PrismaService,
        private bookingsService: BookingsService,
    ) { }

    private assertTenantActive(
        tenant: { isActive: boolean; subscriptionEndsAt: Date | null } | null | undefined,
    ) {
        if (
            !tenant ||
            !tenant.isActive ||
            (tenant.subscriptionEndsAt && new Date(tenant.subscriptionEndsAt) <= new Date())
        ) {
            throw new ForbiddenException('La suscripción de esta empresa está inactiva o ha expirado.');
        }
    }

    private assertBotSchedule(start: Date, end: Date) {
        const now = Date.now();
        if (start.getTime() <= now) {
            throw new BadRequestException('La reserva debe ser para una fecha y hora futuras.');
        }
        if (start.getTime() > now + MAX_BOT_DAYS_AHEAD * 24 * HOUR_MS) {
            throw new BadRequestException(
                `Solo se puede reservar con un máximo de ${MAX_BOT_DAYS_AHEAD} días de anticipación.`,
            );
        }
        if (end.getTime() - start.getTime() > MAX_BOT_BOOKING_HOURS * HOUR_MS) {
            throw new BadRequestException(
                `La reserva no puede durar más de ${MAX_BOT_BOOKING_HOURS} horas.`,
            );
        }
    }

    async getAvailability(date: string, venueId: string | undefined, tenantId: string) {
        if (!date) {
            throw new BadRequestException('date is required');
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            throw new BadRequestException('Invalid date format. Expected YYYY-MM-DD.');
        }

        let day: InstantRange;
        try {
            day = limaDayRange(date);
        } catch {
            throw new BadRequestException('Invalid date value.');
        }

        // Without a venue, the bot gets the fields of every venue and lets the customer choose
        const venues = await this.prisma.venue.findMany({
            where: { tenantId, deletedAt: null, ...(venueId ? { id: venueId } : {}) },
            select: {
                id: true,
                name: true,
                tenant: { select: { isActive: true, subscriptionEndsAt: true } },
            },
        });
        if (venues.length === 0) {
            throw new NotFoundException('Venue not found');
        }
        this.assertTenantActive(venues[0].tenant);

        const venueNames = new Map(venues.map((venue) => [venue.id, venue.name]));
        const inVenues = { venueId: { in: [...venueNames.keys()] }, deletedAt: null };
        const [fields, bookings] = await Promise.all([
            this.prisma.field.findMany({ where: inVenues }),
            this.prisma.booking.findMany({
                where: {
                    field: inVenues,
                    deletedAt: null,
                    startTime: { lt: day.end },
                    endTime: { gt: day.start },
                    status: { not: 'CANCELLED' },
                },
            }),
        ]);

        const summary = fields.map((f) => {
            const fieldBookings = bookings.filter((b) => b.fieldId === f.id);
            return {
                id: f.id,
                name: f.name,
                sede: venueNames.get(f.venueId),
                type: f.type,
                pricePerHour: Number(f.pricePerHour),
                ocupado_en_estos_horarios: fieldBookings.map((b) => ({
                    desde: toLimaIso(b.startTime),
                    hasta: toLimaIso(b.endTime),
                })),
            };
        });

        return {
            fecha: date,
            instruccion_para_ia:
                'Revisa las horas ocupadas. Si la hora pedida por el cliente NO está ocupada, significa que está libre y puedes ofrecerla. Devuelve el id de la cancha al reservar.',
            canchas: summary,
        };
    }

    async getPrice(fieldId: string, hours: number, tenantId: string) {
        if (!fieldId) {
            throw new BadRequestException('fieldId is required');
        }
        if (!Number.isFinite(hours) || hours <= 0) {
            throw new BadRequestException('hours must be greater than 0');
        }

        const field = await this.prisma.field.findFirst({
            where: {
                id: fieldId,
                deletedAt: null,
                venue: { tenantId, deletedAt: null },
            },
            include: {
                venue: {
                    include: {
                        tenant: {
                            select: { id: true, isActive: true, subscriptionEndsAt: true },
                        },
                    },
                },
            },
        });
        if (!field) {
            throw new NotFoundException('Field not found');
        }
        this.assertTenantActive(field.venue.tenant);

        return {
            fieldId,
            precio_total: Number((Number(field.pricePerHour) * hours).toFixed(2)),
            moneda: 'PEN',
        };
    }

    async createBooking(data: CreateAiBookingDto, tenantId: string) {
        const { clientName, clientPhone, fieldId, startTime, endTime } = data;
        const sTime = new Date(startTime);
        const eTime = new Date(endTime);

        if (Number.isNaN(sTime.getTime()) || Number.isNaN(eTime.getTime()) || eTime <= sTime) {
            throw new BadRequestException('La hora de fin debe ser posterior a la hora de inicio.');
        }
        this.assertBotSchedule(sTime, eTime);

        const field = await this.prisma.field.findFirst({
            where: {
                id: fieldId,
                deletedAt: null,
                venue: { tenantId, deletedAt: null, ...(data.venueId ? { id: data.venueId } : {}) },
            },
            include: {
                venue: {
                    select: { tenant: { select: { isActive: true, subscriptionEndsAt: true } } },
                },
            },
        });
        if (!field) {
            throw new NotFoundException('Field not found');
        }
        this.assertTenantActive(field.venue.tenant);
        const { venueId } = field;

        const tenantMember = await this.prisma.tenantMembership.findFirst({
            where: { tenantId, role: { in: ['OWNER', 'ADMIN'] } },
            select: { userId: true },
        });
        if (!tenantMember) {
            throw new BadRequestException('No se encontró un administrador para este negocio.');
        }

        let client = await this.prisma.client.findFirst({
            where: { phone: clientPhone, venueId, deletedAt: null },
        });

        if (!client) {
            try {
                client = await this.prisma.client.create({
                    data: {
                        name: clientName,
                        phone: clientPhone,
                        venueId,
                    },
                });
            } catch (error: any) {
                if (error?.code === 'P2002') {
                    client = await this.prisma.client.findFirst({
                        where: { phone: clientPhone, venueId, deletedAt: null },
                    });
                    if (!client) {
                        throw error;
                    }
                } else {
                    throw error;
                }
            }
        }

        const booking = await this.bookingsService.create(
            tenantMember.userId,
            tenantId,
            {
                startTime: sTime.toISOString(),
                endTime: eTime.toISOString(),
                status: 'PENDING',
                fieldId,
                clientId: client.id,
            },
            { phone: clientPhone, maxUpcoming: MAX_BOT_UPCOMING_BOOKINGS },
        );

        const hours = (eTime.getTime() - sTime.getTime()) / 3600000;
        const price =
            booking.totalPrice !== undefined && booking.totalPrice !== null
                ? Number(booking.totalPrice)
                : Number((Number(field.pricePerHour) * hours).toFixed(2));

        return {
            success: true,
            bookingId: booking.id,
            mensaje_para_ia:
                `Reserva registrada, pendiente de confirmación. Informa al cliente que el total es S/ ${price} ` +
                'y que el pago se coordina directamente con el local. No envíes ningún link de pago.',
            total: price,
        };
    }
}
