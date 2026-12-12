import type { RawOffer } from '../../shared/contract';
import type { WatchCategory } from '../../../config/watchlist';
import { CATEGORY_BY_ID } from '../../../config/watchlist';
import { normalizeText } from './text';
import { STORE_ITEM_ID_RE, productId } from './ids';
import { isAllowedAffiliateUrl } from './links';

/** Título passa pelas palavras obrigatórias/proibidas da categoria? */
export function matchesCategory(title: string, cat: Pick<WatchCategory, 'require' | 'forbid'>): boolean {
  const t = ` ${normalizeText(title).trim()} `;
  if (cat.forbid.some((w) => t.includes(normalizeText(w)))) return false;
  if (cat.require?.length && !cat.require.some((w) => t.includes(normalizeText(w)))) return false;
  return true;
}

/** Oferta válida para a categoria que a encontrou. */
export function acceptOffer(o: RawOffer, cat: WatchCategory): boolean {
  return (
    Number.isInteger(o.priceCents) &&
    o.priceCents >= cat.minPriceCents &&
    STORE_ITEM_ID_RE.test(o.storeItemId) &&
    o.title.trim().length > 0 &&
    isAllowedAffiliateUrl(o.affiliateUrl) &&
    matchesCategory(o.title, cat)
  );
}

/** Aplica a watchlist e remove duplicados (mesmo produto em várias buscas → fica o menor preço). */
export function filterOffers(
  offers: readonly RawOffer[],
  categories: ReadonlyMap<string, WatchCategory> = CATEGORY_BY_ID,
): RawOffer[] {
  const byId = new Map<string, RawOffer>();
  for (const o of offers) {
    const cat = categories.get(o.categoryId);
    if (!cat || !acceptOffer(o, cat)) continue;
    const id = productId(o.store, o.storeItemId);
    const prev = byId.get(id);
    if (!prev || o.priceCents < prev.priceCents) byId.set(id, o);
  }
  return [...byId.values()];
}
