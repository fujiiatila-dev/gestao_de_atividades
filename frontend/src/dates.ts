export function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}
export function today() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day']
    .map((t) => parts.find((p) => p.type === t)?.value)
    .join('-');
}
export function shiftMonth(date: string, delta: number) {
  const d = new Date(date + 'T12:00:00Z');
  return iso(
    new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + delta, 1)),
  );
}
export function shiftDay(date: string, delta: number) {
  const day = new Date(date + 'T12:00:00Z');
  day.setUTCDate(day.getUTCDate() + delta);
  return iso(day);
}
export function weekGrid(date: string) {
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
  return Array.from({ length: 7 }, (_, index) => shiftDay(date, index - weekday));
}
export function weekLabel(first: string, last: string) {
  const formatter = new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
  return formatter.formatRange(new Date(first + 'T12:00:00Z'), new Date(last + 'T12:00:00Z'));
}
export function monthGrid(date: string) {
  const first = new Date(shiftMonth(date, 0) + 'T12:00:00Z');
  const end = new Date(shiftMonth(date, 1) + 'T12:00:00Z');
  end.setUTCDate(0);
  const size = Math.ceil((first.getUTCDay() + end.getUTCDate()) / 7) * 7;
  first.setUTCDate(1 - first.getUTCDay());
  return Array.from({ length: size }, (_, i) =>
    iso(new Date(first.getTime() + i * 86400000)),
  );
}
export function format(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('pt-BR', {
    ...options,
    timeZone: 'UTC',
  }).format(new Date(date + 'T12:00:00Z'));
}
