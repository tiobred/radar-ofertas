import { createHash } from 'node:crypto';
import type { RawOffer } from '../../shared/contract';
import { reaisToCents } from '../core/text';
import { StoreError, withRetry, type FetchLike, type RetryOptions } from './http';

export const SHOPEE_ENDPOINT = 'https://open-api.affiliate.shopee.com.br/graphql';
export const SHOPEE_SORT_BEST_SELLING = 2;
/** códigos de erro da Shopee que indicam limite de requisições */
// 10000 = "System Error" transitório que a Shopee devolve sob carga; 10030 = rate limit
const RATE_LIMIT_CODES = new Set([10000, 10030]);

export interface ShopeeCredentials {
  appId: string;
  secret: string;
}

export interface ShopeeSearch {
  keyword: string;
  categoryId: string;
  page?: number;
  limit?: number;
}

/** SHA256(appId + timestamp + payload + secret) em hex minúsculo. */
export function shopeeSignature(appId: string, timestamp: number, payload: string, secret: string): string {
  return createHash('sha256').update(`${appId}${timestamp}${payload}${secret}`).digest('hex');
}

export function shopeeAuthHeader(appId: string, timestamp: number, payload: string, secret: string): string {
  return `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${shopeeSignature(appId, timestamp, payload, secret)}`;
}

const QUERY = `query($keyword:String,$sortType:Int,$page:Int,$limit:Int){productOfferV2(keyword:$keyword,sortType:$sortType,page:$page,limit:$limit){nodes{itemId productName price priceMin priceMax priceDiscountRate imageUrl offerLink productLink shopName commissionRate sales ratingStar}pageInfo{page limit hasNextPage}}}`;

export function buildShopeePayload(s: ShopeeSearch): string {
  return JSON.stringify({
    query: QUERY,
    variables: { keyword: s.keyword, sortType: SHOPEE_SORT_BEST_SELLING, page: s.page ?? 1, limit: s.limit ?? 50 },
  });
}

interface ShopeeNode {
  itemId?: number | string;
  productName?: string;
  price?: string | number;
  priceMin?: string | number;
  priceDiscountRate?: number | string;
  imageUrl?: string;
  offerLink?: string;
  shopName?: string;
  commissionRate?: string | number;
  sales?: number | string;
  ratingStar?: string | number;
}

interface ShopeeResponse {
  data?: { productOfferV2?: { nodes?: ShopeeNode[] | null } | null } | null;
  errors?: { message?: string; extensions?: { code?: number } }[];
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};

/** Converte a resposta GraphQL em RawOffer[]. Lança StoreError se houver `errors`. */
export function parseShopeeResponse(json: unknown, categoryId: string, fetchedAt: string): RawOffer[] {
  const res = (json ?? {}) as ShopeeResponse;
  if (res.errors?.length) {
    const e = res.errors[0]!;
    const code = e.extensions?.code;
    throw new StoreError(`shopee: ${e.message ?? 'erro GraphQL'}${code ? ` (${code})` : ''}`, code !== undefined && RATE_LIMIT_CODES.has(code));
  }
  const nodes = res.data?.productOfferV2?.nodes ?? [];
  const out: RawOffer[] = [];
  for (const n of nodes) {
    const priceCents = reaisToCents(n.price ?? n.priceMin);
    if (n.itemId === undefined || !n.productName || !n.offerLink || priceCents === null) continue;
    const discount = num(n.priceDiscountRate);
    const rating = num(n.ratingStar);
    const commission = num(n.commissionRate);
    out.push({
      store: 'shopee',
      storeItemId: String(n.itemId),
      title: n.productName,
      priceCents,
      originalPriceCents: discount && discount > 0 && discount < 100 ? Math.round(priceCents / (1 - discount / 100)) : undefined,
      affiliateUrl: n.offerLink,
      imageUrl: n.imageUrl || undefined,
      shopName: n.shopName || undefined,
      commissionRate: commission,
      sales: num(n.sales),
      rating: rating && rating > 0 ? Math.round(rating * 10) / 10 : undefined,
      categoryId,
      fetchedAt,
    });
  }
  return out;
}

export interface ShopeeDeps extends RetryOptions {
  fetchImpl?: FetchLike;
  now?: () => Date;
  timeoutMs?: number;
}

/** Busca uma palavra-chave (mais vendidos) e devolve ofertas. */
export async function fetchShopeeOffers(cred: ShopeeCredentials, s: ShopeeSearch, deps: ShopeeDeps = {}): Promise<RawOffer[]> {
  const doFetch = deps.fetchImpl ?? fetch;
  const now = deps.now ?? (() => new Date());
  return withRetry(async () => {
    const payload = buildShopeePayload(s);
    const at = now();
    const ts = Math.floor(at.getTime() / 1000);
    const res = await doFetch(SHOPEE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: shopeeAuthHeader(cred.appId, ts, payload, cred.secret) },
      body: payload,
      signal: AbortSignal.timeout(deps.timeoutMs ?? 8000),
    });
    if (!res.ok) throw new StoreError(`shopee: HTTP ${res.status}`, res.status === 429 || res.status >= 500);
    return parseShopeeResponse(await res.json(), s.categoryId, at.toISOString());
  }, { retries: 3, baseDelayMs: 1500, ...deps });
}
