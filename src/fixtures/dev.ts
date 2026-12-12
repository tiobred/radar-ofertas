/**
 * SÓ PARA DESENVOLVIMENTO (importado dinamicamente dentro de `if (import.meta.env.DEV)`; não entra no build).
 * - Dá imagens locais de exemplo a parte dos produtos do fixture (alguns ficam sem, para testar o fallback).
 * - `?vazio=1` simula o radar recém-ligado: sem achados, tudo "pouco histórico", 1 dia de dados.
 */
import type { SiteData } from '../shared/contract';

const imgs = import.meta.glob<string>('./img/*.svg', { query: '?no-inline', import: 'default', eager: true });
const byCat = new Map(Object.entries(imgs).map(([path, url]) => [path.replace(/^.*\/(\w+)\.svg$/, '$1'), url]));

export function adapt(data: SiteData, params: URLSearchParams): SiteData {
  data.products.forEach((p, i) => {
    if (i % 6 !== 5) p.imageUrl = byCat.get(p.categoryId);
  });
  const img = new Map(data.products.map((p) => [p.id, p.imageUrl]));
  for (const d of data.deals) d.imageUrl = img.get(d.productId);

  if (params.has('vazio')) {
    data.deals = [];
    data.records = [];
    data.trends = [];
    data.stats.historyDays = 1;
    data.stats.offersToday = data.products.length;
    data.demo = false;
    for (const p of data.products) {
      p.verdict = 'sem-historico';
      p.medianCents = null;
      p.targetCents = null;
      p.lowestCents = p.lastCents;
      p.spark = [p.lastCents];
    }
  }
  return data;
}
