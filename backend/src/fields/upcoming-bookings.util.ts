import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lockFieldSchedule } from '../common/prisma-concurrency.util';

/**
 * Call before removing fields. Bookings of a removed field disappear from every screen, so customers
 * would arrive to a slot nobody expects. The locks keep new bookings out until the removal commits.
 */
export async function assertNoUpcomingBookings(
    tx: Prisma.TransactionClient,
    fieldIds: string[],
    subject: string,
): Promise<void> {
    // Same order everywhere, so two removals cannot wait for each other
    for (const id of [...fieldIds].sort()) {
        await lockFieldSchedule(tx, id);
    }
    const count = await tx.booking.count({
        where: {
            fieldId: { in: fieldIds },
            deletedAt: null,
            status: { in: ['CONFIRMED', 'PENDING'] },
            endTime: { gt: new Date() },
        },
    });
    if (count > 0) {
        throw new ConflictException(
            `No se puede eliminar ${subject}: tiene ${count} ${count === 1 ? 'reserva pendiente' : 'reservas pendientes'} de jugar. ${count === 1 ? 'Cancélala o muévela' : 'Cancélalas o muévelas'} primero.`,
        );
    }
}
