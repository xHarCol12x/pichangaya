import { BillingService } from './billing.service';

const DAY_MS = 86_400_000;

describe('BillingService.activatePlanForTenant', () => {
  const prices: Record<string, number> = { FREE_TRIAL: 0, BASIC: 50, PRO: 150 };
  let calls: string[];

  const activate = async (
    tenant: { plan: string; subscriptionEndsAt: Date | null },
    planCode: string,
  ): Promise<Date> => {
    calls = [];
    const tx = {
      $queryRaw: jest.fn(async () => calls.push('lock')),
      tenant: {
        findUnique: jest.fn(async () => {
          calls.push('read');
          return { id: 'tenant-1', ...tenant };
        }),
        update: jest.fn(async ({ data }) => data),
      },
      subscriptionPlan: {
        findMany: jest.fn(async ({ where }) =>
          where.code.in
            .filter((code: string) => code in prices)
            .map((code: string) => ({ code, priceMensual: prices[code] })),
        ),
      },
      processedWebhook: { create: jest.fn() },
      payment: { create: jest.fn() },
      subscription: { create: jest.fn() },
    };
    const prisma = {
      $transaction: (fn: any) => fn(tx),
      tenantMembership: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new BillingService(prisma as any, { log: jest.fn() } as any);
    const result: any = await service.activatePlanForTenant('tenant-1', planCode, {
      amount: 1,
      transactionId: 'tx-1',
      source: 'MERCADOPAGO',
      userId: 'user-1',
    });
    return result.subscriptionEndsAt;
  };

  const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);
  const plusOneMonth = (date: Date) => {
    const next = new Date(date);
    next.setMonth(next.getMonth() + 1);
    return next.getTime();
  };
  const expectClose = (actual: Date, expected: number) =>
    expect(Math.abs(actual.getTime() - expected)).toBeLessThan(2 * 3_600_000);

  it('locks the tenant before reading its expiry date', async () => {
    await activate({ plan: 'BASIC', subscriptionEndsAt: inDays(10) }, 'BASIC');
    expect(calls).toEqual(['lock', 'read']);
  });

  it('keeps all the remaining time when the same plan is renewed', async () => {
    const end = await activate({ plan: 'BASIC', subscriptionEndsAt: inDays(30) }, 'BASIC');
    expectClose(end, plusOneMonth(inDays(30)));
  });

  it('converts the remaining time by value on an upgrade', async () => {
    const end = await activate({ plan: 'BASIC', subscriptionEndsAt: inDays(360) }, 'PRO');
    expectClose(end, plusOneMonth(inDays(120)));
  });

  it('converts the remaining time by value on a downgrade', async () => {
    const end = await activate({ plan: 'PRO', subscriptionEndsAt: inDays(10) }, 'BASIC');
    expectClose(end, plusOneMonth(inDays(30)));
  });

  it('keeps the days left on a free trial', async () => {
    const end = await activate({ plan: 'FREE_TRIAL', subscriptionEndsAt: inDays(5) }, 'PRO');
    expectClose(end, plusOneMonth(inDays(5)));
  });

  it('starts from now when the subscription already expired', async () => {
    const end = await activate({ plan: 'BASIC', subscriptionEndsAt: inDays(-40) }, 'PRO');
    expectClose(end, plusOneMonth(new Date()));
  });
});
