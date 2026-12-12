const TZ = 'America/Sao_Paulo';

const brlFull = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brlInt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const int = new Intl.NumberFormat('pt-BR');
const pctFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Centavos -> "R$ 1.299" (sem ,00) ou "R$ 1.299,90". */
export function brl(cents: number): string {
  if (!Number.isFinite(cents)) return '—';
  return cents % 100 === 0 ? brlInt.format(cents / 100) : brlFull.format(cents / 100);
}

export const num = (n: number): string => int.format(n);
const cmp = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
/** 4911 -> "4,9 mil" */
export const compact = (n: number): string => cmp.format(n);
export const pct = (n: number): string => pctFmt.format(n);

const hm = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const dm = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' });
const dmy = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** "há 12 min", "há 3 h", "há 2 dias". */
export function ago(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const min = Math.max(0, Math.round((now - t) / 60000));
  if (min < 2) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}

/** "hoje 14:32", "ontem 09:10", "08/12 09:10". */
export function when(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  const k = dayKey.format(d);
  if (k === dayKey.format(new Date(now))) return `hoje ${hm.format(d)}`;
  if (k === dayKey.format(new Date(now - 864e5))) return `ontem ${hm.format(d)}`;
  return `${dm.format(d)} ${hm.format(d)}`;
}

/** "YYYY-MM-DD" -> "12 de dez. de 2026" (meio-dia UTC para não escorregar de dia). */
export function day(ymd: string): string {
  const t = Date.parse(`${ymd}T15:00:00Z`);
  return Number.isFinite(t) ? dmy.format(new Date(t)) : ymd;
}

export function dayShort(ymd: string): string {
  const t = Date.parse(`${ymd}T15:00:00Z`);
  return Number.isFinite(t) ? dm.format(new Date(t)) : ymd;
}

/** minúsculas, sem acentos, espaços normalizados — para busca. */
export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
