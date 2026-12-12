import type { PersistedProduct, Verdict } from '../../shared/contract';
import { MEDIAN_WINDOW_DAYS, MIN_DAYS_FOR_VERDICT } from '../../shared/contract';
import { addDays, spDay } from './dates';

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
}

/** Percentil com interpolação linear (p em 0..100). */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const pos = ((s.length - 1) * p) / 100;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return Math.round(s[lo]! + (s[hi]! - s[lo]!) * (pos - lo));
}

/** Queda (%) de `price` vs `reference`, 1 casa decimal; 0 se não caiu. */
export function dropPct(price: number, reference: number | null): number {
  if (!reference || price >= reference) return 0;
  return Math.round(((reference - price) / reference) * 1000) / 10;
}

export interface ProductStats {
  days: number; // dias com dado
  medianCents: number | null; // janela MEDIAN_WINDOW_DAYS excluindo hoje
  targetCents: number | null; // p25 do histórico
  lowestCents: number;
  lowestAt: string;
}

/** Pares [dia, centavos] ordenados por dia. */
export function dailyEntries(p: Pick<PersistedProduct, 'daily'>): [string, number][] {
  return Object.entries(p.daily).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

export function productStats(p: Pick<PersistedProduct, 'daily' | 'last'>, today: string): ProductStats {
  const entries = dailyEntries(p);
  const from = addDays(today, -MEDIAN_WINDOW_DAYS);
  const windowVals = entries.filter(([d]) => d >= from && d < today).map(([, v]) => v);
  let lowestCents = p.last.priceCents;
  let lowestAt = spDay(p.last.at);
  if (entries.length) {
    [lowestAt, lowestCents] = entries[0]!;
    for (const [d, v] of entries) if (v < lowestCents) [lowestAt, lowestCents] = [d, v];
  }
  return {
    days: entries.length,
    medianCents: median(windowVals),
    targetCents: entries.length >= MIN_DAYS_FOR_VERDICT ? percentile(entries.map(([, v]) => v), 25) : null,
    lowestCents,
    lowestAt,
  };
}

export const STRONG_DROP_PCT = 15;
export const LOWEST_TOLERANCE = 1.02;

export function verdictFor(lastCents: number, s: Pick<ProductStats, 'days' | 'medianCents' | 'lowestCents'>): Verdict {
  if (s.days < MIN_DAYS_FOR_VERDICT) return 'sem-historico';
  if (lastCents <= s.lowestCents * LOWEST_TOLERANCE || dropPct(lastCents, s.medianCents) >= STRONG_DROP_PCT) return 'compra-agora';
  if (s.medianCents !== null && lastCents < s.medianCents) return 'bom-preco';
  return 'espera';
}
