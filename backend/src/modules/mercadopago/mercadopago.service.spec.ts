import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { MercadoPagoService } from './mercadopago.service';
import { PrismaService } from '../../prisma.service';
import { BillingService } from '../billing/billing.service';

const mockPreferenceCreate = jest.fn();
const mockPreApprovalCreate = jest.fn();
const mockPaymentGet = jest.fn();

jest.mock('mercadopago', () => ({
    MercadoPagoConfig: jest.fn().mockImplementation(() => ({})),
    Preference: jest.fn().mockImplementation(() => ({
        create: mockPreferenceCreate,
    })),
    PreApproval: jest.fn().mockImplementation(() => ({
        create: mockPreApprovalCreate,
    })),
    Payment: jest.fn().mockImplementation(() => ({
        get: mockPaymentGet,
    })),
}));

describe('MercadoPagoService', () => {
    let service: MercadoPagoService;
    const originalEnv = { ...process.env };

    const mockPrisma = {
        user: {
            findUnique: jest.fn(),
        },
        subscriptionPlan: {
            findUnique: jest.fn(),
        },
        processedWebhook: {
            findUnique: jest.fn(),
        },
    };

    const mockBilling = {
        activatePlanForTenant: jest.fn(),
    };

    const signWebhook = (
        secret: string,
        dataId: string,
        requestId: string,
        ts: string,
    ): Record<string, string> => {
        const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
        const v1 = createHmac('sha256', secret).update(manifest).digest('hex');
        return {
            'x-signature': `ts=${ts},v1=${v1}`,
            'x-request-id': requestId,
        };
    };

    beforeEach(async () => {
        process.env = {
            ...originalEnv,
            NODE_ENV: 'test',
            MP_WEBHOOK_SECRET: 'test-webhook-secret',
            MP_ACCESS_TOKEN: 'test-access-token',
            FRONTEND_URL: 'https://app.pichangalibre.xyz',
            BACKEND_URL: 'https://api.pichangalibre.xyz',
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                MercadoPagoService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: BillingService, useValue: mockBilling },
            ],
        }).compile();

        service = module.get<MercadoPagoService>(MercadoPagoService);
    });

    afterEach(() => {
        jest.clearAllMocks();
        process.env = { ...originalEnv };
    });

    describe('webhook HMAC verification', () => {
        it('rejects webhook when signature headers are missing', async () => {
            await expect(
                service.handleWebhook({ type: 'payment', data: { id: '999' } }, {}, {}),
            ).rejects.toThrow(UnauthorizedException);
            expect(mockBilling.activatePlanForTenant).not.toHaveBeenCalled();
        });

        it('rejects webhook when HMAC signature is invalid', async () => {
            await expect(
                service.handleWebhook(
                    { type: 'payment', data: { id: '999' } },
                    {
                        'x-signature': 'ts=1700000000,v1=deadbeef',
                        'x-request-id': 'req-123',
                    },
                    {},
                ),
            ).rejects.toThrow(UnauthorizedException);
            expect(mockBilling.activatePlanForTenant).not.toHaveBeenCalled();
        });

        it('fails closed in production when MP_WEBHOOK_SECRET is missing', async () => {
            delete process.env.MP_WEBHOOK_SECRET;
            process.env.NODE_ENV = 'production';

            await expect(
                service.handleWebhook({ type: 'payment', data: { id: '999' } }, {}, {}),
            ).rejects.toThrow(UnauthorizedException);
        });

        it('fails closed unconditionally when MP_WEBHOOK_SECRET is missing in development or unset NODE_ENV', async () => {
            delete process.env.MP_WEBHOOK_SECRET;
            process.env.NODE_ENV = 'development';

            await expect(
                service.handleWebhook({ type: 'payment', data: { id: '999' } }, {}, {}),
            ).rejects.toThrow(UnauthorizedException);

            delete process.env.NODE_ENV;
            await expect(
                service.handleWebhook({ type: 'payment', data: { id: '999' } }, {}, {}),
            ).rejects.toThrow(UnauthorizedException);
        });

        it('lowercases alphanumeric dataId when verifying HMAC manifest', async () => {
            const headers = signWebhook('test-webhook-secret', 'PAY-UPPER-123', 'req-upper', '1700000010');
            mockPrisma.processedWebhook.findUnique.mockResolvedValue({ webhookId: 'mp_payment_PAY-UPPER-123' });

            const res = await service.handleWebhook(
                { type: 'payment', data: { id: 'PAY-UPPER-123' } },
                headers,
                {},
            );

            expect(res).toEqual({ received: true, duplicate: true });
        });

        it('accepts valid HMAC signature and activates plan with canonical webhookId', async () => {
            const headers = signWebhook('test-webhook-secret', 'pay-100', 'req-1', '1700000001');
            mockPrisma.processedWebhook.findUnique.mockResolvedValue(null);
            mockPaymentGet.mockResolvedValue({
                status: 'approved',
                currency_id: 'PEN',
                transaction_amount: 99,
                external_reference: 'tenant-1',
                metadata: {
                    user_id: 'user-1',
                    tenant_id: 'tenant-1',
                    plan_code: 'PRO',
                    interval: 'mensual',
                },
            });
            mockPrisma.subscriptionPlan.findUnique.mockResolvedValue({
                code: 'PRO',
                isActive: true,
                priceMensual: 99,
                priceAnual: 79,
            });
            mockBilling.activatePlanForTenant.mockResolvedValue({ id: 'tenant-1' });

            const res = await service.handleWebhook(
                { id: 'envelope-1', type: 'payment', data: { id: 'pay-100' } },
                headers,
                {},
            );

            expect(res).toEqual({ received: true });
            expect(mockBilling.activatePlanForTenant).toHaveBeenCalledWith(
                'tenant-1',
                'PRO',
                {
                    amount: 99,
                    transactionId: 'pay-100',
                    source: 'MERCADOPAGO',
                    userId: 'user-1',
                },
                {
                    webhookId: 'mp_payment_pay-100',
                    type: 'payment',
                    payload: { id: 'envelope-1', type: 'payment', data: { id: 'pay-100' } },
                },
                'mensual',
            );
        });
    });

    describe('webhook idempotency and payment validation', () => {
        it('returns duplicate response cleanly when Prisma throws P2002', async () => {
            const headers = signWebhook('test-webhook-secret', 'pay-dup', 'req-2', '1700000002');
            mockPrisma.processedWebhook.findUnique.mockResolvedValue(null);
            mockPaymentGet.mockResolvedValue({
                status: 'approved',
                currency_id: 'PEN',
                transaction_amount: 99,
                external_reference: 'tenant-1',
                metadata: {
                    user_id: 'user-1',
                    tenant_id: 'tenant-1',
                    plan_code: 'PRO',
                    interval: 'mensual',
                },
            });
            mockPrisma.subscriptionPlan.findUnique.mockResolvedValue({
                code: 'PRO',
                isActive: true,
                priceMensual: 99,
                priceAnual: 79,
            });
            mockBilling.activatePlanForTenant.mockRejectedValue({ code: 'P2002' });

            const res = await service.handleWebhook(
                { type: 'payment', data: { id: 'pay-dup' } },
                headers,
                {},
            );

            expect(res).toEqual({ received: true, duplicate: true });
        });

        it('rejects underpayment without activating tenant', async () => {
            const headers = signWebhook('test-webhook-secret', 'pay-low', 'req-3', '1700000003');
            mockPrisma.processedWebhook.findUnique.mockResolvedValue(null);
            mockPaymentGet.mockResolvedValue({
                status: 'approved',
                currency_id: 'PEN',
                transaction_amount: 10,
                external_reference: 'tenant-1',
                metadata: {
                    user_id: 'user-1',
                    tenant_id: 'tenant-1',
                    plan_code: 'PRO',
                    interval: 'mensual',
                },
            });
            mockPrisma.subscriptionPlan.findUnique.mockResolvedValue({
                code: 'PRO',
                isActive: true,
                priceMensual: 99,
                priceAnual: 79,
            });

            await expect(
                service.handleWebhook({ type: 'payment', data: { id: 'pay-low' } }, headers, {}),
            ).rejects.toThrow(BadRequestException);
            expect(mockBilling.activatePlanForTenant).not.toHaveBeenCalled();
        });

        it('rejects wrong currency without activating tenant', async () => {
            const headers = signWebhook('test-webhook-secret', 'pay-usd', 'req-4', '1700000004');
            mockPrisma.processedWebhook.findUnique.mockResolvedValue(null);
            mockPaymentGet.mockResolvedValue({
                status: 'approved',
                currency_id: 'ARS',
                transaction_amount: 99,
                external_reference: 'tenant-1',
                metadata: {
                    user_id: 'user-1',
                    tenant_id: 'tenant-1',
                    plan_code: 'PRO',
                    interval: 'mensual',
                },
            });

            await expect(
                service.handleWebhook({ type: 'payment', data: { id: 'pay-usd' } }, headers, {}),
            ).rejects.toThrow(BadRequestException);
            expect(mockBilling.activatePlanForTenant).not.toHaveBeenCalled();
        });

        it('rejects missing plan_code without defaulting to PRO or activating tenant', async () => {
            const headers = signWebhook('test-webhook-secret', 'pay-noplan', 'req-5', '1700000005');
            mockPrisma.processedWebhook.findUnique.mockResolvedValue(null);
            mockPaymentGet.mockResolvedValue({
                status: 'approved',
                currency_id: 'PEN',
                transaction_amount: 99,
                external_reference: 'tenant-1',
                metadata: {
                    user_id: 'user-1',
                    tenant_id: 'tenant-1',
                },
            });

            await expect(
                service.handleWebhook({ type: 'payment', data: { id: 'pay-noplan' } }, headers, {}),
            ).rejects.toThrow(BadRequestException);
            expect(mockBilling.activatePlanForTenant).not.toHaveBeenCalled();
        });
    });

    describe('createPreference pricing', () => {
        it('charges priceAnual * 12 for annual checkout', async () => {
            mockPrisma.user.findUnique.mockResolvedValue({
                id: 'user-1',
                email: 'owner@venue.pe',
                name: 'Owner',
            });
            mockPrisma.subscriptionPlan.findUnique.mockResolvedValue({
                code: 'PRO',
                name: 'Pro',
                isActive: true,
                priceMensual: 99,
                priceAnual: 79.5,
            });
            mockPreferenceCreate.mockResolvedValue({ init_point: 'https://mp.test/checkout' });

            const result = await service.createPreference('user-1', 'tenant-1', 'PRO', 'anual');

            expect(result).toEqual({ init_point: 'https://mp.test/checkout' });
            expect(mockPreferenceCreate).toHaveBeenCalledWith(
                expect.objectContaining({
                    body: expect.objectContaining({
                        items: [
                            expect.objectContaining({
                                id: 'PRO',
                                unit_price: 954,
                                currency_id: 'PEN',
                            }),
                        ],
                        metadata: expect.objectContaining({
                            plan_code: 'PRO',
                            interval: 'anual',
                        }),
                    }),
                }),
            );
        });
    });
});
