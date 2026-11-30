const ZONE = 'America/Argentina/Buenos_Aires';

/** YYYY-MM-DD in the store timezone */
export function zonedToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
}

/** UTC range covering [from, to) calendar days in Argentina */
export function rangeBounds(fromDay: string, toDay: string) {
  const from = new Date(`${fromDay}T03:00:00.000Z`);
  const to = new Date(`${toDay}T03:00:00.000Z`);
  return { from, to };
}

export function defaultSalesRange(days: number) {
  const toDay = addDays(zonedToday(), 1);
  const fromDay = addDays(zonedToday(), -(days - 1));
  return { fromDay, toDay, labelFrom: fromDay, labelTo: addDays(toDay, -1) };
}