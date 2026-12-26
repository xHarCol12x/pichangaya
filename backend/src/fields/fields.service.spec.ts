import { ConflictException } from '@nestjs/common';
import { FieldsService } from './fields.service';
import { VenuesService } from '../venues/venues.service';

describe('removing fields and venues', () => {
    const build = (upcoming: number) => {
        const calls: string[] = [];
        const tx: any = {
            $executeRaw: jest.fn(async (_sql: unknown, key: string) => { calls.push(`lock ${key}`); }),
            booking: { count: jest.fn(async () => { calls.push('count'); return upcoming; }) },
            field: {
                findFirst: jest.fn().mockResolvedValue({ id: 'f-1' }),
                findMany: jest.fn().mockResolvedValue([{ id: 'f-2' }, { id: 'f-1' }]),
                update: jest.fn(),
            },
            venue: { findFirst: jest.fn().mockResolvedValue({ id: 'v-1' }), update: jest.fn() },
        };
        tx.$transaction = jest.fn((fn: any) => fn(tx));
        return { tx, calls };
    };

    it('keeps a field with upcoming bookings', async () => {
        const { tx } = build(2);
        await expect(new FieldsService(tx).remove('f-1', 't-1')).rejects.toThrow(ConflictException);
        expect(tx.field.update).not.toHaveBeenCalled();
    });

    it('locks the schedule before counting, then removes the field', async () => {
        const { tx, calls } = build(0);
        await new FieldsService(tx).remove('f-1', 't-1');
        expect(calls).toEqual(['lock f-1', 'count']);
        expect(tx.field.update).toHaveBeenCalledTimes(1);
    });

    it('keeps a venue when any of its fields has upcoming bookings', async () => {
        const { tx, calls } = build(1);
        await expect(new VenuesService(tx).remove('v-1', 't-1')).rejects.toThrow('1 reserva pendiente');
        expect(calls).toEqual(['lock f-1', 'lock f-2', 'count']);
        expect(tx.venue.update).not.toHaveBeenCalled();
    });
});
