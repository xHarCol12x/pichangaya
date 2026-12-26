import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateTenantSubscriptionDto } from '../../users/dto/tenant-admin.dto';
import { CreatePlanDto, UpdatePlanDto } from './plan.dto';

const invalidFields = (dto: new () => object, value: object) =>
    validateSync(plainToInstance(dto, value), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

describe('admin input', () => {
    const plan = {
        code: ' club ', name: 'Club', priceMensual: 49.9, priceAnual: 39.9, limitVenues: 1, limitFields: 3,
        features: ['Soporte'], permissions: { canUseAI: true, limitBookings: 300 },
    };

    it('accepts the plan form and normalizes the code', () => {
        expect(invalidFields(CreatePlanDto, plan)).toEqual([]);
        expect(plainToInstance(CreatePlanDto, plan).code).toBe('CLUB');
    });

    it.each([
        ['priceMensual', -1], ['priceMensual', Number.NaN], ['limitFields', 1.5], ['code', 'a b'],
        ['features', 'x'], ['permissions', { canUseAI: 'yes' }], ['permissions', []], ['id', 'forced'],
    ])('rejects a plan with %s = %p', (field, value) => {
        expect(invalidFields(CreatePlanDto, { ...plan, [field]: value })).toEqual([field]);
    });

    it('accepts partial plan edits but not a null price', () => {
        expect(invalidFields(UpdatePlanDto, { isActive: false })).toEqual([]);
        expect(invalidFields(UpdatePlanDto, { priceMensual: null })).toEqual(['priceMensual']);
    });

    it.each([
        ['plan', 5], ['isActive', 'no'], ['extendDays', 0], ['extendDays', 1e9], ['subscriptionEndsAt', 'mañana'],
        ['featureOverrides', { x: { nested: true } }],
    ])('rejects a subscription change with %s = %p', (field, value) => {
        expect(invalidFields(UpdateTenantSubscriptionDto, { [field]: value })).toEqual([field]);
    });

    it('accepts a subscription without end date', () => {
        expect(invalidFields(UpdateTenantSubscriptionDto, { subscriptionEndsAt: null })).toEqual([]);
    });
});
