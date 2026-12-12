import type { PersistedProduct, RawOffer } from '../src/shared/contract';
import { addDays } from '../src/lib/core/dates';

export const NOW = new Date('2026-12-12T15:00:00.000Z'); // 12h em SP
export const TODAY = '2026-12-12';

export function offer(p: Partial<RawOffer> = {}): RawOffer {
  return {
    store: 'shopee',
    storeItemId: '111',
    title: 'Placa de Vídeo RTX 4060 8GB',
    priceCents: 189990,
    affiliateUrl: 'https://s.shopee.com.br/abc',
    categoryId: 'gpu',
    fetchedAt: NOW.toISOString(),
    ...p,
  };
}

/** Produto com preços diários: prices[i] = preço de (hoje - (n-1-i)) dias. null = sem dado. */
export function product(prices: (number | null)[], p: Partial<PersistedProduct> = {}, today = TODAY): PersistedProduct {
  const daily: Record<string, number> = {};
  prices.forEach((v, i) => {
    if (v !== null) daily[addDays(today, -(prices.length - 1 - i))] = v;
  });
  const days = Object.keys(daily).sort();
  const lastDay = days[days.length - 1] ?? today;
  return {
    id: 'shopee:111',
    store: 'shopee',
    storeItemId: '111',
    title: 'Produto teste',
    categoryId: 'gpu',
    affiliateUrl: 'https://s.shopee.com.br/abc',
    daily,
    last: { priceCents: daily[lastDay] ?? 1000, at: `${lastDay}T15:00:00.000Z` },
    firstSeen: `${days[0] ?? today}T15:00:00.000Z`,
    missStreak: 0,
    ...p,
  };
}
