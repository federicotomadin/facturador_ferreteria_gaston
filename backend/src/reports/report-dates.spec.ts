import { describe, expect, it } from 'vitest';
import { addDays, defaultSalesRange, rangeBounds } from './report-dates.js';

describe('report-dates', () => {
  it('adds calendar days in UTC-safe steps', () => {
    expect(addDays('2026-03-01', 1)).toBe('2026-03-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('builds a default 7-day range', () => {
    const { fromDay, toDay, labelTo } = defaultSalesRange(7);
    expect(fromDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(toDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(labelTo).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('maps Argentina calendar days to UTC instants', () => {
    const { from, to } = rangeBounds('2026-01-10', '2026-01-11');
    expect(from.toISOString()).toBe('2026-01-10T03:00:00.000Z');
    expect(to.toISOString()).toBe('2026-01-11T03:00:00.000Z');
  });
});