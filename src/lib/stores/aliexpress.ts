import { createHmac } from 'node:crypto';
import type { RawOffer } from '../../shared/contract';
import { reaisToCents } from '../core/text';
import { StoreError, withRetry, type FetchLike, type RetryOptions } from './http';

export const ALIEXPRESS_ENDPOINT = 'https://api-sg.aliexpress.com/sync';
export const ALIEXPRESS_METHOD = 'aliexpress.affiliate.product.query';
const FIELDS =
  'product_id,product_title,target_sale_price,target_original_price,promotion_link,product_main_image_url,shop_name,evaluate_rate,lastest_volume';
/** códigos que indicam limite de chamadas */
const RATE_LIMIT_CODES = new Set(['ApiCallLimit', 'AppCallLimit', '7', 'isv.api-call-limit']);

export interface AliExpressCredentials {
  appKey: string;
  appSecret: string;
  trackingId: string;
}

export interface AliExpressSearch {
  keyword: string;
  categoryId: string;
  page?: number;
  pageSize?: number;
}

/** Assinatura: params ordenados por chave, concatena chave+valor, HMAC-SHA256(secret), hex MAIÚSCULO. */
export function aliexpressSign(params: Record<string, string>, secret: string): string {
  const base = Object.keys(params)
    .filter((k) => k !== 'sign')
    .sort()
    .map((k) => `${k}${params[k]}`)
    .join('');
  return createHmac('sha256', secret).update(base, 'utf8').digest('hex').toUpperCase();
}

/** Monta os parâmetros já assinados. */
export function buildAliExpressParams(cred: AliExpressCredentials, s: AliExpressSearch, now: Date): Record<string, string> {
  const params: Record<string, string> = {
    app_key: cred.appKey,
    method: ALIEXPRESS_METHOD,
    timestamp: String(now.getTime()),
    sign_method: 'sha256',
    v: '2.0',
    format: 'json',
    keywords: s.keyword,
    page_no: String(s.page ?? 1),
    page_size: String(Math.min(Math.max(s.pageSize ?? 50, 1), 50)),
    target_currency: 'BRL',
    target_language: 'PT',
    ship_to_country: 'BR',
    tracking_id: cred.trackingId,
    sort: 'LAST_VOLUME_DESC',
    fields: FIELDS,
  };
  params.sign = aliexpressSign(params, cred.appSecret);
  return params;
}

interface AliProduct {
  product_id?: number | string;
  product_title?: string;
  target_sale_price?: string | number;
  target_original_price?: string | number;
  promotion_link?: string;
  product_main_image_url?: string;
  shop_name?: string;
  evaluate_rate?: string;
  lastest_volume?: number | string;
}

interface AliResponse {
  error_response?: { code?: string | number; msg?: string; sub_msg?: string };
  aliexpress_affiliate_product_query_response?: {
    resp_result?: {
      resp_code?: number;
      resp_msg?: string;
      result?: { products?: { product?: AliProduct[] } | null } | null;
    };
  };
}

/** "95.2%" → 4.8 (escala 0..5). */
export function evaluateRateToStars(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const pct = Number(v.replace('%', ''));
  if (!Number.isFinite(pct) || pct <= 0) return undefined;
  return Math.round(Math.min(pct, 100) / 2) / 10;
}

export function parseAliExpressResponse(json: unknown, categoryId: string, fetchedAt: string): RawOffer[] {
  const res = (json ?? {}) as AliResponse;
  if (res.error_response) {
    const code = String(res.error_response.code ?? '');
    throw new StoreError(`aliexpress: ${res.error_response.msg ?? 'erro'} (${code})`, RATE_LIMIT_CODES.has(code));
  }
  const rr = res.aliexpress_affiliate_product_query_response?.resp_result;
  if (!rr) throw new StoreError('aliexpress: resposta inesperada');
  // 405 = nenhum resultado
  if (rr.resp_code !== undefined && rr.resp_code !== 200) {
    if (rr.resp_code === 405) return [];
    throw new StoreError(`aliexpress: ${rr.resp_msg ?? 'erro'} (${rr.resp_code})`);
  }
  const out: RawOffer[] = [];
  for (const p of rr.result?.products?.product ?? []) {
    const priceCents = reaisToCents(p.target_sale_price);
    if (p.product_id === undefined || !p.product_title || !p.promotion_link || priceCents === null) continue;
    const original = reaisToCents(p.target_original_price);
    const sales = Number(p.lastest_volume);
    out.push({
      store: 'aliexpress',
      storeItemId: String(p.product_id),
      title: p.product_title,
      priceCents,
      originalPriceCents: original && original > priceCents ? original : undefined,
      affiliateUrl: p.promotion_link,
      imageUrl: p.product_main_image_url || undefined,
      shopName: p.shop_name || undefined,
      sales: Number.isFinite(sales) ? sales : undefined,
      rating: evaluateRateToStars(p.evaluate_rate),
      categoryId,
      fetchedAt,
    });
  }
  return out;
}

export interface AliExpressDeps extends RetryOptions {
  fetchImpl?: FetchLike;
  now?: () => Date;
  timeoutMs?: number;
}

/** Busca por palavra-chave (mais vendidos). Parâmetros vão no corpo do POST: a URL assinada nunca aparece em log. */
export async function fetchAliExpressOffers(
  cred: AliExpressCredentials,
  s: AliExpressSearch,
  deps: AliExpressDeps = {},
): Promise<RawOffer[]> {
  const doFetch = deps.fetchImpl ?? fetch;
  const now = deps.now ?? (() => new Date());
  return withRetry(async () => {
    const at = now();
    const res = await doFetch(ALIEXPRESS_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: new URLSearchParams(buildAliExpressParams(cred, s, at)).toString(),
      signal: AbortSignal.timeout(deps.timeoutMs ?? 8000),
    });
    if (!res.ok) throw new StoreError(`aliexpress: HTTP ${res.status}`, res.status === 429 || res.status >= 500);
    return parseAliExpressResponse(await res.json(), s.categoryId, at.toISOString());
  }, deps);
}
