export type DateRangeKey = '1d' | '2d' | '3d' | '7d' | '30d' | '365d' | 'all';

export const DATE_RANGE_OPTIONS: Array<{ key: DateRangeKey; label: string; days: number | null }> = [
  { key: '1d', label: '1 Day', days: 1 },
  { key: '2d', label: '2 Days', days: 2 },
  { key: '3d', label: '3 Days', days: 3 },
  { key: '7d', label: '1 Week', days: 7 },
  { key: '30d', label: '1 Month', days: 30 },
  { key: '365d', label: '1 Year', days: 365 },
  { key: 'all', label: 'All Time', days: null },
];

export function getRangeStartIso(range: DateRangeKey): string | null {
  const option = DATE_RANGE_OPTIONS.find((o) => o.key === range);
  if (!option || option.days === null) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (option.days - 1));
  return start.toISOString();
}

export function isWithinDateRange(isoDate: string, range: DateRangeKey): boolean {
  const startIso = getRangeStartIso(range);
  if (!startIso) return true;
  return new Date(isoDate).getTime() >= new Date(startIso).getTime();
}
