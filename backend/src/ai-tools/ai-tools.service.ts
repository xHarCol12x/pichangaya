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

    async getAvailability(date: string, venueId: string, tenantId: string) {
        if (!date || !venueId) {
            throw new BadRequestException('date and venueId are required');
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

        const venue = await this.prisma.venue.findFirst({
            where: { id: venueId, tenantId, deletedAt: null },
            include: {
                tenant: {
                    select: { id: true, isActive: true, subscriptionEndsAt: true },
                },
            },
        });
        if (!venue) {
            throw new NotFoundException('Venue not found');
        }
        this.assertTenantActive(venue.tenant);

        const fields = await this.prisma.field.findMany({
            where: { venueId, deletedAt: null },
        });
        const bookings = await this.prisma.booking.findMany({
            where: {
                field: { venueId, deletedAt: null },
                deletedAt: null,
                startTime: { lt: day.end },
                endTime: { gt: day.start },
                status: { not: 'CANCELLED' },
            },
        });

        const summary = fields.map((f) => {
            const fieldBookings = bookings.filter((b) => b.fieldId === f.id);
            return {
                id: f.id,
                name: f.name,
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
        const { venueId, clientName, clientPhone, fieldId, startTime, endTime } = data;
        const sTime = new Date(startTime);
        const eTime = new Date(endTime);

        if (Number.isNaN(sTime.getTime()) || Number.isNaN(eTime.getTime()) || eTime <= sTime) {
            throw new BadRequestException('La hora de fin debe ser posterior a la hora de inicio.');
        }
        this.assertBotSchedule(sTime, eTime);

        const venue = await this.prisma.venue.findFirst({
            where: { id: venueId, tenantId, deletedAt: null },
            include: {
                tenant: {
                    select: { id: true, isActive: true, subscriptionEndsAt: true },
                },
            },
        });
        if (!venue) {
            throw new NotFoundException('Venue not found');
        }
        this.assertTenantActive(venue.tenant);

        const tenantMember = await this.prisma.tenantMembership.findFirst({
            where: { tenantId: venue.tenantId, role: { in: ['OWNER', 'ADMIN'] } },
            select: { userId: true },
        });

        if (!tenantMember) {
            throw new BadRequestException('No se encontró un administrador para este negocio.');
        }

        const field = await this.prisma.field.findFirst({
            where: { id: fieldId, venueId, deletedAt: null },
        });
        if (!field) {
            throw new NotFoundException('Field not found');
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
        const frontendBaseUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');

        return {
            success: true,
            bookingId: booking.id,
            mensaje_para_ia:
                'Reserva creada con éxito. Informa al cliente que el total es ' +
                price +
                ' y pásale el link de pago.',
            link_pago: `${frontendBaseUrl}/pagar/${booking.id}`,
        };
    }
}
