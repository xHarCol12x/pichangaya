import {
    Injectable,
    Logger,
    HttpException,
    HttpStatus,
    NotFoundException,
    BadRequestException,
    UnauthorizedException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { MercadoPagoConfig, Preference, PreApproval, Payment } from 'mercadopago';
import { PrismaService } from '../../prisma.service';
import { BillingService } from '../billing/billing.service';

@Injectable()
export class MercadoPagoService {
    private client: MercadoPagoConfig;
    private readonly logger = new Logger(MercadoPagoService.name);

    constructor(
        private prisma: PrismaService,
        private billing: BillingService,
    ) {
        this.client = new MercadoPagoConfig({
            accessToken: process.env.MP_ACCESS_TOKEN || '',
            options: { timeout: 10000 },
        });
    }

    private getHeaderValue(headers: Record<string, any> | undefined, name: string): string | undefined {
        if (!headers) return undefined;
        const target = name.toLowerCase();
        for (const key of Object.keys(headers)) {
            if (key.toLowerCase() === target) {
                const value = headers[key];
                return Array.isArray(value) ? value[0] : value?.toString();
            }
        }
        return undefined;
    }

    private verifyWebhookSignature(
        data: any,
        headers?: Record<string, any>,
        query?: Record<string, any>,
    ): void {
        const webhookSecret = process.env.MP_WEBHOOK_SECRET;
        if (!webhookSecret) {
            this.logger.error('MP_WEBHOOK_SECRET is not configured');
            throw new UnauthorizedException('MP_WEBHOOK_SECRET no configurado.');
        }

        const xSignature = this.getHeaderValue(headers, 'x-signature');
        const xRequestId = this.getHeaderValue(headers, 'x-request-id');

        if (!xSignature || !xRequestId) {
            throw new UnauthorizedException('Missing MercadoPago webhook signature headers');
        }

        let ts: string | undefined;
        let v1: string | undefined;
        for (const part of xSignature.split(',')) {
            const [rawKey, ...rawValueParts] = part.split('=');
            const key = rawKey?.trim();
            const value = rawValueParts.join('=').trim();
            if (key === 'ts') ts = value;
            if (key === 'v1') v1 = value;
        }

        if (!ts || !v1) {
            throw new UnauthorizedException('Invalid MercadoPago x-signature format');
        }

        const dataId = (data?.data?.id ?? query?.['data.id'] ?? data?.id)?.toString();
        const manifestParts: string[] = [];
        if (dataId) manifestParts.push(`id:${dataId.toLowerCase()};`);
        manifestParts.push(`request-id:${xRequestId};`);
        manifestParts.push(`ts:${ts};`);
        const manifest = manifestParts.join('');

        const expectedHex = createHmac('sha256', webhookSecret).update(manifest).digest('hex');
        const receivedBuf = Buffer.from(v1, 'utf8');
        const expectedBuf = Buffer.from(expectedHex, 'utf8');

        if (
            receivedBuf.length !== expectedBuf.length ||
            !timingSafeEqual(receivedBuf, expectedBuf)
        ) {
            throw new UnauthorizedException('Invalid MercadoPago webhook signature');
        }
    }

    async createPreference(
        userId: string,
        tenantId: string,
        planCode: string,
        interval: 'mensual' | 'anual' = 'mensual',
    ) {
        try {
            if (!tenantId) {
                throw new BadRequestException('El usuario no tiene una empresa asociada.');
            }

            const user = await this.prisma.user.findUnique({ where: { id: userId } });
            if (!user) throw new NotFoundException('Usuario no encontrado');

            const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code: planCode } });
            if (!plan || !plan.isActive || Number(plan.priceMensual) <= 0) {
                throw new BadRequestException('El plan seleccionado no está disponible para compra.');
            }

            const price =
                interval === 'anual'
                    ? Number((Number(plan.priceAnual) * 12).toFixed(2))
                    : Number(Number(plan.priceMensual).toFixed(2));

            if (!Number.isFinite(price) || price <= 0) {
                throw new BadRequestException('El precio del plan seleccionado no es válido.');
            }

            const frontendBaseUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
            const backendUrl = process.env.BACKEND_URL?.trim().replace(/\/$/, '');

            const preference = new Preference(this.client);
            const result = await preference.create({
                body: {
                    items: [
                        {
                            id: plan.code,
                            title: `Plan ${plan.name} (${interval}) - PichangaLibre`,
                            quantity: 1,
                            unit_price: price,
                            currency_id: 'PEN',
                        },
                    ],
                    payer: {
                        email: user.email,
                        name: user.name || undefined,
                    },
                    back_urls: {
                        success: `${frontendBaseUrl}/dashboard?status=success`,
                        failure: `${frontendBaseUrl}/dashboard/billing?status=failure`,
                        pending: `${frontendBaseUrl}/dashboard?status=pending`,
                    },
                    auto_return: 'approved',
                    ...(backendUrl ? { notification_url: `${backendUrl}/mercadopago/webhook` } : {}),
                    external_reference: tenantId,
                    metadata: {
                        user_id: userId,
                        tenant_id: tenantId,
                        plan_code: plan.code,
                        interval,
                    },
                },
            });

            return result;
        } catch (error: any) {
            this.logger.error(`Error creando preferencia de MP: ${error.message || JSON.stringify(error)}`);
            if (error instanceof HttpException) throw error;
            throw new HttpException(
                error.message || 'Error al conectar con Mercado Pago.',
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }

    async createSubscription(userId: string, tenantId: string, planCode: string) {
        try {
            if (!tenantId) {
                throw new BadRequestException('El usuario no tiene una empresa asociada.');
            }

            const user = await this.prisma.user.findUnique({ where: { id: userId } });
            if (!user) throw new NotFoundException('Usuario no encontrado');

            const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code: planCode } });
            if (!plan || !plan.isActive || Number(plan.priceMensual) <= 0) {
                throw new BadRequestException('El plan seleccionado no está disponible para suscripción.');
            }

            const frontendBaseUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');

            const preApproval = new PreApproval(this.client);
            const result = await preApproval.create({
                body: {
                    back_url: `${frontendBaseUrl}/dashboard`,
                    reason: `Suscripción Plan ${plan.name} - PichangaLibre`,
                    auto_recurring: {
                        frequency: 1,
                        frequency_type: 'months',
                        transaction_amount: Number(Number(plan.priceMensual).toFixed(2)),
                        currency_id: 'PEN',
                    },
                    payer_email: user.email,
                    status: 'pending',
                    external_reference: tenantId,
                },
            });

            return result;
        } catch (error: any) {
            this.logger.error(`Error creando suscripción de MP: ${error.message || JSON.stringify(error)}`);
            if (error instanceof HttpException) throw error;
            throw new HttpException(
                error.message || 'Error al conectar con Mercado Pago.',
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }

    async handleWebhook(data: any, headers?: Record<string, any>, query?: Record<string, any>) {
        this.verifyWebhookSignature(data, headers, query);

        const eventType = data?.type || data?.topic || query?.type || query?.topic;
        const paymentId = (data?.data?.id ?? query?.['data.id'] ?? data?.id)?.toString();

        this.logger.log(`Webhook de MP recibido (type=${eventType}, paymentId=${paymentId ?? 'n/a'})`);

        if (eventType !== 'payment' || !paymentId) {
            return { received: true };
        }

        const webhookId = `mp_payment_${paymentId}`;
        const alreadyProcessed = await this.prisma.processedWebhook.findUnique({
            where: { webhookId },
        });
        if (alreadyProcessed) {
            this.logger.log(`Webhook ${webhookId} ya procesado anteriormente.`);
            return { received: true, duplicate: true };
        }

        const mpPayment = new Payment(this.client);
        const paymentInfo = await mpPayment.get({ id: paymentId });

        if (paymentInfo.status !== 'approved') {
            return { received: true };
        }

        if (paymentInfo.currency_id !== 'PEN') {
            this.logger.warn(`Pago ${paymentId} rechazado: moneda inválida (${paymentInfo.currency_id})`);
            throw new BadRequestException('Moneda de pago inválida.');
        }

        const tenantId = (paymentInfo.external_reference || paymentInfo.metadata?.tenant_id)?.toString();
        const userId = paymentInfo.metadata?.user_id?.toString();
        const planCode = paymentInfo.metadata?.plan_code?.toString();
        const interval: 'mensual' | 'anual' =
            paymentInfo.metadata?.interval === 'anual' ? 'anual' : 'mensual';

        if (!tenantId || !userId || !planCode) {
            this.logger.warn(`Pago ${paymentId} rechazado: metadata incompleta`);
            throw new BadRequestException('Metadata de pago incompleta.');
        }

        const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code: planCode } });
        const expectedPrice = plan
            ? interval === 'anual'
                ? Number((Number(plan.priceAnual) * 12).toFixed(2))
                : Number(Number(plan.priceMensual).toFixed(2))
            : 0;
        const paidAmount = Number(paymentInfo.transaction_amount);

        if (
            !plan ||
            !plan.isActive ||
            expectedPrice <= 0 ||
            !Number.isFinite(paidAmount) ||
            paidAmount + 0.01 < expectedPrice
        ) {
            this.logger.warn(
                `Pago ${paymentId} rechazado: monto insuficiente o plan inválido (paid=${paidAmount}, expected=${expectedPrice}, plan=${planCode})`,
            );
            throw new BadRequestException('El monto pagado no corresponde al plan seleccionado.');
        }

        try {
            await this.billing.activatePlanForTenant(
                tenantId,
                plan.code,
                {
                    amount: paidAmount,
                    transactionId: paymentId,
                    source: 'MERCADOPAGO',
                    userId,
                },
                {
                    webhookId,
                    type: eventType,
                    payload: data,
                },
                interval,
            );
        } catch (error: any) {
            if (error?.code === 'P2002') {
                this.logger.log(`Pago/Webhook duplicado detectado en transacción (${webhookId}).`);
                return { received: true, duplicate: true };
            }
            throw error;
        }

        return { received: true };
    }
}
