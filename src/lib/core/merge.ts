import type { PersistedProduct, PersistedState, RawOffer } from '../../shared/contract';
import { HISTORY_DAYS } from '../../shared/contract';
import { addDays, spDay } from './dates';
import { productId } from './ids';
import { cleanTitle } from './text';

export const MAX_PRODUCTS = 5000;
export const DROP_MISS_STREAK = 200;
export const DROP_STALE_DAYS = 60;

export function emptyState(now: Date): PersistedState {
  return { version: 1, updatedAt: now.toISOString(), products: {} };
}

/** Chave de escopo de busca: só quem foi procurado nesta loja/categoria pode ganhar "miss". */
export const scopeKey = (store: string, categoryId: string) => `${store}|${categoryId}`;

/**
 * Incorpora ofertas ao estado (função pura: não altera `state`).
 * `searched`: escopos loja|categoria buscados com sucesso; padrão = escopos presentes em `offers`.
 */
export function mergeOffers(
  state: PersistedState,
  offers: readonly RawOffer[],
  now: Date,
  searched?: ReadonlySet<string>,
): PersistedState {
  const today = spDay(now);
  const nowIso = now.toISOString();
  const scopes = searched ?? new Set(offers.map((o) => scopeKey(o.store, o.categoryId)));
  const products: Record<string, PersistedProduct> = {};
  for (const [id, p] of Object.entries(state.products)) products[id] = { ...p, daily: { ...p.daily }, last: { ...p.last } };

  const seen = new Set<string>();
  for (const o of offers) {
    if (!Number.isInteger(o.priceCents) || o.priceCents <= 0) continue;
    const id = productId(o.store, o.storeItemId);
    const prev = products[id];
    const price = o.priceCents;
    const daily = prev?.daily ?? {};
    daily[today] = daily[today] === undefined ? price : Math.min(daily[today]!, price);
    // mesma coleta com o item repetido: "last" fica com o menor
    const keepPrevLast = seen.has(id) && prev && prev.last.priceCents <= price;
    products[id] = {
      id,
      store: o.store,
      storeItemId: o.storeItemId,
      title: cleanTitle(o.title),
      categoryId: prev?.categoryId ?? o.categoryId,
      imageUrl: o.imageUrl ?? prev?.imageUrl,
      shopName: o.shopName ?? prev?.shopName,
      affiliateUrl: o.affiliateUrl,
      rating: o.rating ?? prev?.rating,
      sales: o.sales ?? prev?.sales,
      daily,
      last: keepPrevLast ? prev.last : compactLast(price, o.fetchedAt || nowIso, o.originalPriceCents),
      firstSeen: prev?.firstSeen ?? nowIso,
      missStreak: 0,
    };
    seen.add(id);
  }

  for (const p of Object.values(products)) {
    if (!seen.has(p.id) && scopes.has(scopeKey(p.store, p.categoryId))) p.missStreak += 1;
  }

  return { version: 1, updatedAt: nowIso, products: prune(products, today) };
}

function compactLast(priceCents: number, at: string, original?: number): PersistedProduct['last'] {
  return original && original > priceCents ? { priceCents, at, originalPriceCents: original } : { priceCents, at };
}

/** Poda histórico antigo, produtos mortos e aplica o limite global. */
export function prune(products: Record<string, PersistedProduct>, today: string): Record<string, PersistedProduct> {
  const oldest = addDays(today, -(HISTORY_DAYS - 1));
  const staleLimit = addDays(today, -DROP_STALE_DAYS);
  const alive: PersistedProduct[] = [];
  for (const p of Object.values(products)) {
    for (const d of Object.keys(p.daily)) if (d < oldest) delete p.daily[d];
    const days = Object.keys(p.daily);
    if (days.length === 0) continue; // sem dado nenhum na janela
    const recent = days.some((d) => d > staleLimit);
    if (p.missStreak > DROP_MISS_STREAK && !recent) continue;
    alive.push(p);
  }
  if (alive.length > MAX_PRODUCTS) {
    // relevância: disponível > visto recentemente > mais vendido
    alive.sort((a, b) => a.missStreak - b.missStreak || b.last.at.localeCompare(a.last.at) || (b.sales ?? 0) - (a.sales ?? 0));
    alive.length = MAX_PRODUCTS;
  }
  const out: Record<string, PersistedProduct> = {};
  for (const p of alive) out[p.id] = p;
  return out;
}
