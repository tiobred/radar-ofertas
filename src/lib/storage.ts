/** Persistência chave/valor (arquivos JSON publicados no site). Interface simples para permitir mock em testes. */
import type { PersistedState, ProductSeries, SiteData } from '../shared/contract';

export const KEY_STATE = 'state/v1';
export const KEY_SITE = 'site/v1';
/** mapa id → affiliateUrl usado por /go (bem menor que o site) */
export const KEY_LINKS = 'links/v1';
/** séries divididas em fragmentos para /api/series não precisar ler o estado inteiro */
export const SERIES_SHARDS = 16;
export const seriesKey = (shard: number) => `series/v1/${shard}`;

/** Hash FNV-1a 32 bits. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const seriesShard = (productId: string) => fnv1a(productId) % SERIES_SHARDS;

export type SeriesShard = Record<string, Omit<ProductSeries, 'productId'>>;
export type LinksMap = Record<string, string>;

/** Operações de chave/valor mínimas (texto). */
export interface KV {
  get(key: string): Promise<string | null>;
  getWithEtag(key: string): Promise<{ data: string; etag?: string } | null>;
  set(key: string, value: string): Promise<void>;
}

/** KV em memória (testes e scripts locais). */
export function memoryKV(initial: Record<string, string> = {}): KV & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: async (k) => data.get(k) ?? null,
    getWithEtag: async (k) => {
      const v = data.get(k);
      return v === undefined ? null : { data: v, etag: `"${fnv1a(v).toString(36)}"` };
    },
    set: async (k, v) => {
      data.set(k, v);
    },
  };
}

async function getJson<T>(kv: KV, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const loadState = (kv: KV) => getJson<PersistedState>(kv, KEY_STATE);
export const loadLinks = (kv: KV) => getJson<LinksMap>(kv, KEY_LINKS);

export async function loadSeries(kv: KV, productId: string): Promise<ProductSeries | null> {
  const shard = await getJson<SeriesShard>(kv, seriesKey(seriesShard(productId)));
  const s = shard?.[productId];
  return s ? { productId, ...s } : null;
}

export interface PublishPayload {
  state: PersistedState;
  site: SiteData;
  series: ProductSeries[];
}

/** Grava estado, site, links e séries. Retorna o JSON do site (para servir sem re-serializar). */
export async function publish(kv: KV, { state, site, series }: PublishPayload): Promise<string> {
  const shards: SeriesShard[] = Array.from({ length: SERIES_SHARDS }, () => ({}));
  for (const { productId, ...rest } of series) shards[seriesShard(productId)]![productId] = rest;
  const links: LinksMap = {};
  for (const p of Object.values(state.products)) links[p.id] = p.affiliateUrl;
  const siteJson = JSON.stringify(site);
  await kv.set(KEY_STATE, JSON.stringify(state));
  await Promise.all([
    kv.set(KEY_SITE, siteJson),
    kv.set(KEY_LINKS, JSON.stringify(links)),
    ...shards.map((s, i) => kv.set(seriesKey(i), JSON.stringify(s))),
  ]);
  return siteJson;
}
