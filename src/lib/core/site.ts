import type {
  CategoryTrend,
  Deal,
  PersistedProduct,
  PersistedState,
  PriceRecord,
  ProductSeries,
  ProductSummary,
  SiteData,
  StoreId,
} from '../../shared/contract';
import { HISTORY_DAYS, MEDIAN_WINDOW_DAYS, MIN_DAYS_FOR_VERDICT } from '../../shared/contract';
import { WATCHLIST } from '../../../config/watchlist';
import { addDays, prevMonth, spDay } from './dates';
import { nextRetailEvent } from './events';
import { STORES } from './ids';
import { dailyEntries, dropPct, median, productStats, verdictFor } from './stats';

export const MAX_DEALS = 60;
export const MAX_RECORDS = 12;
export const SPARK_DAYS = 14;
/** Coletas seguidas sem aparecer até o item ser marcado indisponível (~1 dia a cada 30 min). */
export const UNAVAILABLE_AFTER_MISSES = 48;
/** Dias mínimos de histórico para entrar nos achados do dia. */
export const MIN_DAYS_FOR_DEAL = 3;

export interface BuildOptions {
  demo: boolean;
  categories?: readonly { id: string; name: string }[];
}

export function buildSiteData(state: PersistedState, now: Date, opts: BuildOptions): SiteData {
  const today = spDay(now);
  const cats = opts.categories ?? WATCHLIST;
  const all = Object.values(state.products);

  const summaries: ProductSummary[] = [];
  const deals: Deal[] = [];
  const allDays = new Set<string>();
  const stores = new Set<StoreId>();
  const counts = new Map<string, number>();
  let offersToday = 0;

  for (const p of all) {
    const s = productStats(p, today);
    const entries = dailyEntries(p);
    for (const [d] of entries) allDays.add(d);
    stores.add(p.store);
    counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
    const lastCents = p.last.priceCents;
    const seenToday = spDay(p.last.at) === today && p.missStreak === 0;
    if (seenToday) offersToday++;

    summaries.push({
      id: p.id,
      title: p.title,
      categoryId: p.categoryId,
      store: p.store,
      shopName: p.shopName,
      imageUrl: p.imageUrl,
      affiliateUrl: p.affiliateUrl,
      lastCents,
      lastAt: p.last.at,
      lowestCents: s.lowestCents,
      lowestAt: s.lowestAt,
      medianCents: s.medianCents,
      targetCents: s.targetCents,
      verdict: verdictFor(lastCents, s),
      rating: p.rating,
      ...(p.sales ? { sales: p.sales } : {}),
      ...(p.last.originalPriceCents && p.last.originalPriceCents > lastCents ? { listCents: p.last.originalPriceCents } : {}),
      available: p.missStreak < UNAVAILABLE_AFTER_MISSES,
      spark: entries.slice(-SPARK_DAYS).map(([, v]) => v),
    });

    const drop = dropPct(lastCents, s.medianCents);
    if (seenToday && drop > 0 && s.days >= MIN_DAYS_FOR_DEAL) {
      deals.push({
        productId: p.id,
        title: p.title,
        categoryId: p.categoryId,
        store: p.store,
        shopName: p.shopName,
        imageUrl: p.imageUrl,
        affiliateUrl: p.affiliateUrl,
        priceCents: lastCents,
        medianCents: s.medianCents!,
        dropPct: drop,
        isLowest: lastCents <= s.lowestCents,
        seenAt: p.last.at,
      });
    }
  }

  deals.sort((a, b) => b.dropPct - a.dropPct || Number(b.isLowest) - Number(a.isLowest) || a.productId.localeCompare(b.productId));
  const salesOf = new Map(all.map((p) => [p.id, p.sales ?? 0]));
  summaries.sort(
    (a, b) => Number(b.available) - Number(a.available) || salesOf.get(b.id)! - salesOf.get(a.id)! || a.id.localeCompare(b.id),
  );

  return {
    schema: 1,
    generatedAt: now.toISOString(),
    demo: opts.demo,
    stats: {
      productsTracked: all.length,
      offersToday,
      historyDays: Math.min(allDays.size, HISTORY_DAYS),
      stores: STORES.filter((s) => stores.has(s)),
    },
    categories: cats.map((c) => ({ id: c.id, name: c.name, count: counts.get(c.id) ?? 0 })),
    deals: deals.slice(0, MAX_DEALS),
    trends: buildTrends(all, today, cats),
    products: summaries,
    records: buildRecords(all),
    nextEvent: nextRetailEvent(now),
  };
}

/** Termômetro: mediana das variações por produto (mediana do mês atual vs mês anterior). */
export function buildTrends(
  products: readonly PersistedProduct[],
  today: string,
  cats: readonly { id: string }[],
): CategoryTrend[] {
  const cur = today.slice(0, 7);
  const prev = prevMonth(cur);
  const changes = new Map<string, number[]>();
  for (const p of products) {
    const c: number[] = [];
    const pv: number[] = [];
    for (const [d, v] of Object.entries(p.daily)) {
      const m = d.slice(0, 7);
      if (m === cur) c.push(v);
      else if (m === prev) pv.push(v);
    }
    const mc = median(c);
    const mp = median(pv);
    if (mc === null || mp === null) continue;
    const list = changes.get(p.categoryId) ?? [];
    list.push(((mc - mp) / mp) * 100);
    changes.set(p.categoryId, list);
  }
  const out: CategoryTrend[] = [];
  for (const { id } of cats) {
    const list = changes.get(id);
    if (!list?.length) continue;
    const sorted = [...list].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    const raw = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
    const changePct = Math.round(raw * 10) / 10 || 0;
    out.push({
      categoryId: id,
      changePct,
      direction: Math.abs(changePct) < 1 ? 'flat' : changePct > 0 ? 'up' : 'down',
      up: list.filter((x) => x >= 1).length,
      down: list.filter((x) => x <= -1).length,
      total: list.length,
    });
  }
  return out;
}

/** Maior queda de um dia vs mediana dos MEDIAN_WINDOW_DAYS anteriores, por produto; top MAX_RECORDS. */
export function buildRecords(products: readonly PersistedProduct[]): PriceRecord[] {
  const best: PriceRecord[] = [];
  for (const p of products) {
    const entries = dailyEntries(p);
    let top: PriceRecord | null = null;
    let lo = 0;
    for (let i = 0; i < entries.length; i++) {
      const [day, price] = entries[i]!;
      const from = addDays(day, -MEDIAN_WINDOW_DAYS);
      while (lo < i && entries[lo]![0] < from) lo++;
      if (i - lo < MIN_DAYS_FOR_VERDICT) continue;
      const ref = median(entries.slice(lo, i).map(([, v]) => v));
      const drop = dropPct(price, ref);
      if (drop > 0 && (!top || drop > top.dropPct)) {
        top = { productId: p.id, title: p.title, store: p.store, priceCents: price, referenceCents: ref!, dropPct: drop, day };
      }
    }
    if (top) best.push(top);
  }
  return best.sort((a, b) => b.dropPct - a.dropPct || b.day.localeCompare(a.day)).slice(0, MAX_RECORDS);
}

export function buildSeries(p: PersistedProduct, now: Date = new Date()): ProductSeries {
  const s = productStats(p, spDay(now));
  return { productId: p.id, points: dailyEntries(p), medianCents: s.medianCents, targetCents: s.targetCents };
}
