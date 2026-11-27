const DAY_MS = 86_400_000;

export function parseISODate(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(value: string, days: number): string {
  return toISODate(new Date(parseISODate(value).getTime() + days * DAY_MS));
}

export function diffDays(from: string, to: string): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / DAY_MS);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isWeekend(value: string): boolean {
  const day = parseISODate(value).getUTCDay();
  return day === 0 || day === 6;
}

export function maxDate(values: string[]): string {
  return values.reduce((max, value) => (value > max ? value : max), values[0] ?? "1970-01-01");
}

export function minDate(values: string[]): string {
  return values.reduce((min, value) => (value < min ? value : min), values[0] ?? "2999-12-31");
}
