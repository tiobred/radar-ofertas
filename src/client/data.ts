import type { ProductSeries, SiteData } from '../shared/contract';
import { safeUrl } from './dom';

/** Os dados são arquivos estáticos publicados junto com o site (GitHub Pages). */
const DATA = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}data/`;
const SERIES_SHARDS = 16;

/** FNV-1a 32 bits — mesmo hash usado pelo coletor para dividir as séries. */
function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
  return (await res.json()) as T;
}

export async function loadSite(): Promise<SiteData> {
  if (import.meta.env.DEV) {
    const [mod, dev] = await Promise.all([import('../fixtures/site-data.sample.json'), import('../fixtures/dev')]);
    return dev.adapt(structuredClone(mod.default) as unknown as SiteData, new URLSearchParams(location.search));
  }
  const data = await getJson<SiteData>(`${DATA}radar.json`);
  if (!data || data.schema !== 1) throw new Error('formato inesperado');
  return data;
}

const seriesCache = new Map<string, Promise<ProductSeries>>();

export function loadSeries(productId: string): Promise<ProductSeries> {
  let p = seriesCache.get(productId);
  if (!p) {
    p = fetchSeries(productId);
    p.catch(() => seriesCache.delete(productId));
    seriesCache.set(productId, p);
  }
  return p;
}

async function fetchSeries(productId: string): Promise<ProductSeries> {
  if (import.meta.env.DEV) {
    // Aceita tanto um mapa { [productId]: ProductSeries } quanto uma única série de exemplo.
    const raw = (await import('../fixtures/series.sample.json')).default as unknown;
    const one = raw as ProductSeries;
    if (one && Array.isArray(one.points)) return { ...one, productId };
    const hit = (raw as Record<string, ProductSeries>)[productId];
    if (!hit) throw new Error('série não encontrada no fixture');
    return hit;
  }
  const shard = await getJson<Record<string, Omit<ProductSeries, 'productId'>>>(`${DATA}series/${fnv1a(productId) % SERIES_SHARDS}.json`);
  const hit = shard[productId];
  if (!hit) throw new Error('série não encontrada');
  return { productId, ...hit };
}

/** Link de afiliado direto (o coletor só aceita domínios das lojas; aqui ainda exige http/https). */
export const buyUrl = (affiliateUrl: string) => safeUrl(affiliateUrl) ?? '#';
