/** Datas no fuso America/Sao_Paulo, sem bibliotecas. Dia = "YYYY-MM-DD". */
export const TZ = 'America/Sao_Paulo';
const DAY_MS = 86_400_000;

const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const offsetFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'longOffset' });

/** Dia civil em São Paulo para um instante. */
export function spDay(d: Date | string): string {
  const parts = dayFmt.formatToParts(typeof d === 'string' ? new Date(d) : d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function dayToUtcMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

export function addDays(day: string, n: number): string {
  return new Date(dayToUtcMs(day) + n * DAY_MS).toISOString().slice(0, 10);
}

/** b - a em dias. */
export function diffDays(a: string, b: string): number {
  return Math.round((dayToUtcMs(b) - dayToUtcMs(a)) / DAY_MS);
}

/** "YYYY-MM" do mês anterior. */
export function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y! - 1}-12` : `${y}-${String(m! - 1).padStart(2, '0')}`;
}

/** Offset de SP em minutos para um instante (ex.: -180). */
export function spOffsetMinutes(at: Date): number {
  const name = offsetFmt.formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!m) return 0;
  const v = Number(m[2]) * 60 + Number(m[3] ?? 0);
  return m[1] === '-' ? -v : v;
}

/** Instante (ISO UTC) da meia-noite de `day` em SP. */
export function spMidnightIso(day: string): string {
  const guess = dayToUtcMs(day);
  const off = spOffsetMinutes(new Date(guess - 12 * 3_600_000));
  return new Date(guess - off * 60_000).toISOString();
}

/** Dia da semana (0=domingo) de um dia civil. */
export function weekday(day: string): number {
  return new Date(dayToUtcMs(day)).getUTCDay();
}
