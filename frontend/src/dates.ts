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
