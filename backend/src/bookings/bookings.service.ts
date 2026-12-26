import { Injectable, ConflictException, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { Booking, Prisma } from '@prisma/client';
import {
    lockBookingQuota,
    lockBookingRow,
    lockFieldSchedule,
    runScheduleWriteWithRetry,
} from '../common/prisma-concurrency.util';
import { PlanAccessService } from '../plans/plan-access.service';
import { limaMonthRange } from '../common/lima-time.util';
import { GetBookingsQueryDto } from './dto/get-bookings-query.dto';

export interface PaginatedBookingsResult {
    data: Booking[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        currentMonthCount: number;
    };
}

/** Caps the upcoming bookings one phone number can hold across the tenant. */
export interface PhoneBookingLimit {
    phone: string;
    maxUpcoming: number;
}

/** Row cap for unpaginated reads that are not limited to a short date window. */
const MAX_UNPAGINATED_BOOKINGS = 200;
/** Windows up to this length are returned whole: truncating them would corrupt totals. */
const MAX_COMPLETE_WINDOW_MS = 124 * 24 * 60 * 60 * 1000;

@Injectable()
export class BookingsService {
    constructor(
        private prisma: PrismaService,
        private planAccess: PlanAccessService,
    ) { }

    private async assertMonthlyLimit(
        tx: Prisma.TransactionClient,
        tenantId: string,
        startTime: Date,
        limit: number,
    ): Promise<void> {
        await lockBookingQuota(tx, tenantId);
        const month = limaMonthRange(startTime);
        const count = await tx.booking.count({
            where: {
                deletedAt: null,
                field: { deletedAt: null, venue: { tenantId, deletedAt: null } },
                startTime: { gte: month.start, lt: month.end },
            },
        });
        if (count >= limit) {
            throw new ForbiddenException(
                `Tu plan permite un máximo de ${limit} reservas por mes. Mejora tu suscripción.`,
            );
        }
    }

    private async assertPhoneLimit(
        tx: Prisma.TransactionClient,
        tenantId: string,
        { phone, maxUpcoming }: PhoneBookingLimit,
    ): Promise<void> {
        await lockBookingQuota(tx, `${tenantId}:${phone}`);
        const count = await tx.booking.count({
            where: {
                deletedAt: null,
                status: { in: ['CONFIRMED', 'PENDING'] },
                endTime: { gt: new Date() },
                client: { phone },
                field: { venue: { tenantId } },
            },
        });
        if (count >= maxUpcoming) {
            throw new ConflictException(
                `Este número ya tiene ${maxUpcoming} reservas pendientes de jugar. No se pueden agregar más.`,
            );
        }
    }

    private calculateAuthoritativeTotalPrice(
        startTime: Date,
        endTime: Date,
        pricePerHour: unknown,
    ): number {
        const durationHours = (endTime.getTime() - startTime.getTime()) / 3600000;
        const computed = Number((durationHours * Number(pricePerHour)).toFixed(2));
        if (!Number.isFinite(computed) || computed <= 0) {
            throw new BadRequestException('El precio calculado para la reserva no es válido.');
        }
        return computed;
    }

    async findAllForTenant(
        tenantId: string,
        query?: GetBookingsQueryDto,
    ): Promise<Booking[] | PaginatedBookingsResult> {
        const venueWhere: Prisma.VenueWhereInput = {
            tenantId,
            deletedAt: null,
            ...(query?.venueId ? { id: query.venueId } : {}),
        };

        const where: Prisma.BookingWhereInput = {
            deletedAt: null,
            field: {
                deletedAt: null,
                venue: venueWhere,
            },
            ...(query?.fieldId ? { fieldId: query.fieldId } : {}),
            ...(query?.status ? { status: query.status } : {}),
        };

        let fromDate: Date | undefined;
        let toDate: Date | undefined;

        if (query?.from) {
            fromDate = new Date(query.from);
            if (Number.isNaN(fromDate.getTime())) {
                throw new BadRequestException('La fecha inicial no es válida.');
            }
            where.endTime = { gt: fromDate };
        }

        if (query?.to) {
            toDate = new Date(query.to);
            if (Number.isNaN(toDate.getTime())) {
                throw new BadRequestException('La fecha final no es válida.');
            }
            where.startTime = { lt: toDate };
        }

        const include = {
            user: { select: { id: true, name: true, email: true, role: true } },
            field: { include: { venue: true } },
            client: true,
        };

        if (query?.page !== undefined) {
            const page = query.page;
            const limit = query.limit ?? 20;
            const { start: startOfMonth, end: startOfNextMonth } = limaMonthRange();

            const currentMonthWhere: Prisma.BookingWhereInput = {
                deletedAt: null,
                field: {
                    deletedAt: null,
                    venue: venueWhere,
                },
                startTime: {
                    gte: startOfMonth,
                    lt: startOfNextMonth,
                },
            };

            const [data, total, currentMonthCount] = await Promise.all([
                this.prisma.booking.findMany({
                    where,
                    include,
                    orderBy: { startTime: query.sortOrder ?? 'desc' },
                    skip: (page - 1) * limit,
                    take: limit,
                }),
                this.prisma.booking.count({ where }),
                this.prisma.booking.count({ where: currentMonthWhere }),
            ]);

            return {
                data,
                meta: {
                    total,
                    page,
                    limit,
                    totalPages: Math.max(1, Math.ceil(total / limit)),
                    currentMonthCount,
                },
            };
        }

        const isShortWindow = Boolean(
            fromDate &&
                toDate &&
                toDate.getTime() - fromDate.getTime() <= MAX_COMPLETE_WINDOW_MS,
        );
        const take = query?.limit ?? (isShortWindow ? undefined : MAX_UNPAGINATED_BOOKINGS);

        return this.prisma.booking.findMany({
            where,
            include,
            orderBy: { startTime: query?.sortOrder ?? 'asc' },
            ...(take !== undefined ? { take } : {}),
        });
    }

    async findByUser(userId: string): Promise<Booking[]> {
        return this.prisma.booking.findMany({
            where: { 
                userId,
                deletedAt: null
            },
            include: { field: { include: { venue: true } } },
        });
    }

    async findOne(id: string, tenantId: string): Promise<Booking | null> {
        const booking = await this.prisma.booking.findFirst({
            where: {
                id,
                deletedAt: null,
                field: { venue: { tenantId } }
            },
            include: {
                user: { select: { id: true, name: true, email: true, role: true } },
                field: { include: { venue: true } },
                client: true,
            },
        });
        if (!booking) {
            throw new NotFoundException('Reserva no encontrada.');
        }
        return booking;
    }

    async create(
        userId: string,
        tenantId: string,
        data: {
            startTime: string;
            endTime: string;
            totalPrice?: number;
            status: string;
            paymentMethod?: string;
            fieldId: string;
            clientId?: string | null;
        },
        phoneLimit?: PhoneBookingLimit,
    ): Promise<Booking> {
        const startTime = new Date(data.startTime);
        const endTime = new Date(data.endTime);

        if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime()) || endTime <= startTime) {
            throw new BadRequestException('La hora de fin debe ser posterior a la hora de inicio.');
        }

        const hasClientId = Boolean(data.clientId && data.clientId !== '');
        const monthlyLimit = await this.planAccess.getMonthlyBookingLimit(tenantId);

        return runScheduleWriteWithRetry(
            this.prisma,
            async (tx) => {
                // Locked before reading it, so a field being removed is seen as removed
                if (data.status !== 'CANCELLED') {
                    await lockFieldSchedule(tx, data.fieldId);
                }
                const field = await tx.field.findFirst({
                    where: {
                        id: data.fieldId,
                        deletedAt: null,
                        venue: { tenantId, deletedAt: null },
                    },
                });
                if (!field) {
                    throw new NotFoundException('La cancha seleccionada no existe o no pertenece a tu organización.');
                }

                const authoritativeTotalPrice = this.calculateAuthoritativeTotalPrice(
                    startTime,
                    endTime,
                    field.pricePerHour,
                );

                if (hasClientId) {
                    const client = await tx.client.findFirst({
                        where: {
                            id: data.clientId!,
                            venue: { tenantId, deletedAt: null },
                            deletedAt: null,
                        },
                    });
                    if (!client) {
                        throw new NotFoundException('El cliente seleccionado no existe o no pertenece a tu organización.');
                    }
                }

                if (monthlyLimit !== null) {
                    await this.assertMonthlyLimit(tx, tenantId, startTime, monthlyLimit);
                }
                if (phoneLimit) {
                    await this.assertPhoneLimit(tx, tenantId, phoneLimit);
                }

                if (data.status !== 'CANCELLED') {
                    const existing = await tx.booking.findFirst({
                        where: {
                            fieldId: data.fieldId,
                            startTime: { lt: endTime },
                            endTime: { gt: startTime },
                            status: { in: ['CONFIRMED', 'PENDING'] },
                            deletedAt: null,
                        },
                    });

                    if (existing) {
                        throw new ConflictException('Esta cancha ya esta reservada para ese horario.');
                    }
                }

                return tx.booking.create({
                    data: {
                        startTime,
                        endTime,
                        totalPrice: authoritativeTotalPrice,
                        status: data.status,
                        paymentMethod: data.paymentMethod,
                        field: { connect: { id: data.fieldId } },
                        user: { connect: { id: userId } },
                        ...(hasClientId ? { client: { connect: { id: data.clientId! } } } : {}),
                    },
                });
            },
            { conflictMessage: 'Esta cancha ya esta reservada para ese horario.' },
        );
    }

    async update(
        id: string,
        tenantId: string,
        data: {
            startTime?: string;
            endTime?: string;
            totalPrice?: number;
            status?: string;
            paymentMethod?: string;
            fieldId?: string;
            clientId?: string | null;
        },
    ): Promise<Booking> {
        return runScheduleWriteWithRetry(
            this.prisma,
            async (tx) => {
                await lockBookingRow(tx, id);
                const existing = await tx.booking.findFirst({
                    where: {
                        id,
                        deletedAt: null,
                        field: { venue: { tenantId, deletedAt: null } },
                    },
                    include: {
                        field: { select: { id: true, pricePerHour: true } },
                    },
                });
                if (!existing) {
                    throw new NotFoundException('Reserva no encontrada o no tienes permisos.');
                }

                const nextFieldId = data.fieldId || existing.fieldId;
                const nextStatus = data.status ?? existing.status;
                if (nextStatus !== 'CANCELLED') {
                    await lockFieldSchedule(tx, nextFieldId);
                }

                let targetFieldPrice: unknown = existing.field?.pricePerHour;

                if (data.fieldId && data.fieldId !== existing.fieldId) {
                    const field = await tx.field.findFirst({
                        where: {
                            id: data.fieldId,
                            deletedAt: null,
                            venue: { tenantId, deletedAt: null },
                        },
                    });
                    if (!field) {
                        throw new NotFoundException(
                            'La cancha especificada no existe o no pertenece a tu organización.',
                        );
                    }
                    targetFieldPrice = field.pricePerHour;
                }

                if (data.clientId !== undefined && data.clientId && data.clientId !== '') {
                    const client = await tx.client.findFirst({
                        where: {
                            id: data.clientId,
                            venue: { tenantId, deletedAt: null },
                            deletedAt: null,
                        },
                    });
                    if (!client) {
                        throw new NotFoundException(
                            'El cliente especificado no pertenece a tu organización.',
                        );
                    }
                }

                const nextStartTime = data.startTime ? new Date(data.startTime) : existing.startTime;
                const nextEndTime = data.endTime ? new Date(data.endTime) : existing.endTime;

                if (
                    Number.isNaN(nextStartTime.getTime()) ||
                    Number.isNaN(nextEndTime.getTime()) ||
                    nextEndTime <= nextStartTime
                ) {
                    throw new BadRequestException(
                        'La hora de fin debe ser posterior a la hora de inicio.',
                    );
                }

                let nextTotalPrice: number | undefined;
                const fieldChanged = nextFieldId !== existing.fieldId;
                const startChanged = nextStartTime.getTime() !== existing.startTime.getTime();
                const endChanged = nextEndTime.getTime() !== existing.endTime.getTime();
                // Releasing the field early does not refund the hours already agreed.
                const isFinishedEarly =
                    !fieldChanged &&
                    !startChanged &&
                    nextEndTime < existing.endTime &&
                    existing.startTime <= new Date();

                if ((fieldChanged || startChanged || endChanged) && !isFinishedEarly) {
                    if (targetFieldPrice === undefined) {
                        const currentField = await tx.field.findFirst({
                            where: {
                                id: nextFieldId,
                                deletedAt: null,
                                venue: { tenantId, deletedAt: null },
                            },
                        });
                        if (!currentField) {
                            throw new NotFoundException(
                                'La cancha especificada no existe o no pertenece a tu organización.',
                            );
                        }
                        targetFieldPrice = currentField.pricePerHour;
                    }
                    nextTotalPrice = this.calculateAuthoritativeTotalPrice(
                        nextStartTime,
                        nextEndTime,
                        targetFieldPrice,
                    );
                }

                if (nextStatus !== 'CANCELLED') {
                    const collision = await tx.booking.findFirst({
                        where: {
                            id: { not: id },
                            fieldId: nextFieldId,
                            startTime: { lt: nextEndTime },
                            endTime: { gt: nextStartTime },
                            status: { in: ['CONFIRMED', 'PENDING'] },
                            deletedAt: null,
                        },
                    });

                    if (collision) {
                        throw new ConflictException(
                            'Esta cancha ya esta reservada para ese horario.',
                        );
                    }
                }

                return tx.booking.update({
                    where: { id },
                    data: {
                        ...(data.startTime ? { startTime: nextStartTime } : {}),
                        ...(data.endTime ? { endTime: nextEndTime } : {}),
                        ...(nextTotalPrice !== undefined ? { totalPrice: nextTotalPrice } : {}),
                        ...(data.status ? { status: data.status } : {}),
                        ...(data.paymentMethod ? { paymentMethod: data.paymentMethod } : {}),
                        ...(data.fieldId ? { field: { connect: { id: data.fieldId } } } : {}),
                        ...(data.clientId === null || data.clientId === ''
                            ? { client: { disconnect: true } }
                            : data.clientId
                              ? { client: { connect: { id: data.clientId } } }
                              : {}),
                    },
                });
            },
            { conflictMessage: 'Esta cancha ya esta reservada para ese horario.' },
        );
    }

    async remove(id: string, tenantId: string): Promise<Booking> {
        const existing = await this.prisma.booking.findFirst({
            where: {
                id,
                deletedAt: null,
                field: { venue: { tenantId } }
            }
        });
        if (!existing) {
            throw new NotFoundException('Reserva no encontrada o no tienes permisos.');
        }
        
        // Perform Soft Delete
        return this.prisma.booking.update({
            where: { id },
            data: { deletedAt: new Date() }
        });
    }
}
