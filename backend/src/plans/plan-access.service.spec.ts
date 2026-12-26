import { PlanAccessService } from './plan-access.service';

describe('PlanAccessService', () => {
  const build = (plan: string, permissions: any = {}, overrides: any[] = []) =>
    new PlanAccessService({
      tenant: {
        findUnique: jest.fn().mockResolvedValue({
          plan,
          members: overrides.map((featureOverrides) => ({ user: { featureOverrides } })),
        }),
      },
      subscriptionPlan: { findUnique: jest.fn().mockResolvedValue({ permissions }) },
    } as any);

  it('denies a permission the plan does not grant', async () => {
    const denied = build('BASIC', { canDeleteBookings: false }, [{}]);
    expect(await denied.hasPermission('t', 'canDeleteBookings')).toBe(false);
    expect(await build('BASIC').hasPermission('t', 'canDeleteBookings')).toBe(false);
  });

  it('grants what the plan or a super admin override grants', async () => {
    expect(
      await build('BASIC', { canDeleteBookings: true }).hasPermission('t', 'canDeleteBookings'),
    ).toBe(true);
    expect(
      await build('BASIC', {}, [{ canDeleteBookings: true }]).hasPermission('t', 'canDeleteBookings'),
    ).toBe(true);
    expect(
      await build('BASIC', {}, ['{"canDeleteBookings":true}']).hasPermission('t', 'canDeleteBookings'),
    ).toBe(true);
  });

  it('grants every permission to PRO and ENTERPRISE, as the dashboard does', async () => {
    expect(await build('PRO').hasPermission('t', 'canDeleteBookings')).toBe(true);
    expect(await build('ENTERPRISE').hasPermission('t', 'canUsePredictiveAI')).toBe(true);
  });

  it('resolves the monthly booking limit', async () => {
    expect(await build('BASIC').getMonthlyBookingLimit('t')).toBe(200);
    expect(await build('FREE_TRIAL').getMonthlyBookingLimit('t')).toBe(50);
    expect(await build('PRO').getMonthlyBookingLimit('t')).toBeNull();
    expect(await build('BASIC', { limitBookings: 10 }).getMonthlyBookingLimit('t')).toBe(10);
  });
});
