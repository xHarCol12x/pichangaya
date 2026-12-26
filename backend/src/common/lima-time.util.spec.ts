import { limaDayRange, limaMonthRange, toLimaIso } from './lima-time.util';

describe('lima-time.util', () => {
  it('maps a Lima calendar day to its UTC instants', () => {
    const { start, end } = limaDayRange('2026-07-01');
    expect(start.toISOString()).toBe('2026-07-01T05:00:00.000Z');
    expect(end.toISOString()).toBe('2026-07-02T05:00:00.000Z');
  });

  it('rejects impossible or malformed dates', () => {
    expect(() => limaDayRange('2026-02-30')).toThrow(RangeError);
    expect(() => limaDayRange('01/07/2026')).toThrow(RangeError);
  });

  it('keeps the last evening of the month in that month', () => {
    // 20:00 on July 31 in Lima is already August 1 in UTC
    const { start, end } = limaMonthRange(new Date('2026-08-01T01:00:00.000Z'));
    expect(start.toISOString()).toBe('2026-07-01T05:00:00.000Z');
    expect(end.toISOString()).toBe('2026-08-01T05:00:00.000Z');
  });

  it('rolls over the year', () => {
    const { start, end } = limaMonthRange(new Date('2026-12-15T12:00:00.000Z'));
    expect(start.toISOString()).toBe('2026-12-01T05:00:00.000Z');
    expect(end.toISOString()).toBe('2027-01-01T05:00:00.000Z');
  });

  it('formats instants with the Lima offset', () => {
    expect(toLimaIso(new Date('2026-07-02T01:00:00.000Z'))).toBe('2026-07-01T20:00:00-05:00');
  });
});
