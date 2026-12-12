import { describe, expect, it } from 'vitest';
import type { PersistedState, SiteData } from '../src/shared/contract';
import { buildRecords, buildSeries, buildSiteData, buildTrends, MAX_DEALS, UNAVAILABLE_AFTER_MISSES } from '../src/lib/core/site';
import { generateDemoState, isDemoState, withoutDemo } from '../src/lib/demo';
import { NOW, TODAY, product } from './helpers';

function state(...ps: ReturnType<typeof product>[]): PersistedState {
  return { version: 1, updatedAt: NOW.toISOString(), products: Object.fromEntries(ps.map((p) => [p.id, p])) };
}

const flat = (n: number, v: number) => new Array(n).fill(v) as number[];

describe('buildSiteData', () => {
  const a = product([...flat(20, 100000), 80000], { id: 'shopee:a', storeItemId: 'a', last: { priceCents: 80000, at: NOW.toISOString() }, sales: 10 });
  const b = product([90000, ...flat(19, 100000), 95000], { id: 'shopee:b', storeItemId: 'b', last: { priceCents: 95000, at: NOW.toISOString() }, sales: 50 });
  const c = product([...flat(20, 100000), 70000], {
    id: 'aliexpress:c',
    store: 'aliexpress',
    storeItemId: 'c',
    categoryId: 'cpu',
    last: { priceCents: 70000, at: '2026-12-11T15:00:00.000Z' }, // não visto hoje
    missStreak: UNAVAILABLE_AFTER_MISSES,
  });
  const d = product([100000, 50000], { id: 'shopee:d', storeItemId: 'd', last: { priceCents: 50000, at: NOW.toISOString() } }); // pouco histórico
  const site = buildSiteData(state(a, b, c, d), NOW, { demo: false });

  it('shape do contrato', () => {
    expect(site.schema).toBe(1);
    expect(site.demo).toBe(false);
    expect(site.generatedAt).toBe(NOW.toISOString());
    expect(site.stats).toEqual({ productsTracked: 4, offersToday: 3, historyDays: 21, stores: ['shopee', 'aliexpress'] });
    expect(site.categories.find((x) => x.id === 'gpu')).toEqual({ id: 'gpu', name: 'Placas de vídeo', count: 3 });
    expect(site.categories).toHaveLength(17);
    expect(site.nextEvent?.name).toBe('12.12');
  });

  it('deals: só vistos hoje, com queda, ordenados', () => {
    expect(site.deals.map((x) => [x.productId, x.dropPct])).toEqual([
      ['shopee:a', 20],
      ['shopee:b', 5],
    ]);
    expect(site.deals[0]).toMatchObject({ medianCents: 100000, isLowest: true, priceCents: 80000, store: 'shopee' });
  });

  it('products: resumo, veredito, disponibilidade, spark', () => {
    const pa = site.products.find((x) => x.id === 'shopee:a')!;
    expect(pa).toMatchObject({ lastCents: 80000, lowestCents: 80000, lowestAt: TODAY, medianCents: 100000, verdict: 'compra-agora', available: true });
    expect(pa.spark).toHaveLength(14);
    expect(pa.spark.at(-1)).toBe(80000);
    expect(site.products.find((x) => x.id === 'shopee:b')!.verdict).toBe('bom-preco');
    expect(site.products.find((x) => x.id === 'shopee:d')!.verdict).toBe('sem-historico');
    expect(site.products.find((x) => x.id === 'aliexpress:c')!.available).toBe(false);
    // disponíveis primeiro, depois mais vendidos
    expect(site.products.map((x) => x.id)).toEqual(['shopee:b', 'shopee:a', 'shopee:d', 'aliexpress:c']);
  });

  it('JSON compacto: sem chaves undefined', () => {
    const json = JSON.stringify(site);
    expect(json).not.toContain('undefined');
    expect(JSON.parse(json).products[0]).not.toHaveProperty('imageUrl');
  });

  it('records: maior queda de um dia vs mediana da época', () => {
    const r = buildRecords([a, b, c, d]);
    expect(r.map((x) => [x.productId, x.dropPct])).toEqual([
      ['aliexpress:c', 30],
      ['shopee:a', 20],
      ['shopee:b', 5],
    ]);
    expect(r[0]).toMatchObject({ referenceCents: 100000, priceCents: 70000, day: TODAY });
  });
});

describe('trends', () => {
  it('mês atual vs anterior por mediana dos produtos', () => {
    // dia 12/12: 12 dias de dezembro + 30 de novembro (array de 42 dias)
    const up = product([...flat(30, 1000), ...flat(12, 1100)], { id: 'shopee:u', storeItemId: 'u' });
    const down = product([...flat(30, 1000), ...flat(12, 900)], { id: 'shopee:v', storeItemId: 'v' });
    const down2 = product([...flat(30, 1000), ...flat(12, 950)], { id: 'shopee:w', storeItemId: 'w' });
    const flatP = product([...flat(30, 1000), ...flat(12, 1000)], { id: 'shopee:x', storeItemId: 'x', categoryId: 'cpu' });
    const t = buildTrends([up, down, down2, flatP], TODAY, [{ id: 'gpu' }, { id: 'cpu' }, { id: 'ssd' }]);
    expect(t).toEqual([
      { categoryId: 'gpu', changePct: -5, direction: 'down', up: 1, down: 2, total: 3 },
      { categoryId: 'cpu', changePct: 0, direction: 'flat', up: 0, down: 0, total: 1 },
    ]);
  });
});

describe('buildSeries', () => {
  it('pontos ordenados + mediana/alvo', () => {
    const p = product([300, null, 100, 200, 400, 500, 50]);
    const s = buildSeries(p, NOW);
    expect(s.productId).toBe('shopee:111');
    expect(s.points.map(([, v]) => v)).toEqual([300, 100, 200, 400, 500, 50]);
    expect(s.points.map(([d]) => d)).toEqual([...s.points.map(([d]) => d)].sort());
    expect(s.medianCents).toBe(300);
    expect(s.targetCents).toBe(125);
  });
});

describe('demo', () => {
  const st = generateDemoState(NOW);
  it('determinístico, ~250 produtos, 90 dias, marcado como demo', () => {
    const n = Object.keys(st.products).length;
    expect(n).toBeGreaterThanOrEqual(230);
    expect(n).toBeLessThanOrEqual(270);
    expect(JSON.stringify(generateDemoState(NOW))).toBe(JSON.stringify(st));
    expect(isDemoState(st)).toBe(true);
    expect(Object.keys(withoutDemo(st).products)).toHaveLength(0);
    const maxDays = Math.max(...Object.values(st.products).map((p) => Object.keys(p.daily).length));
    expect(maxDays).toBeLessThanOrEqual(90);
    expect(maxDays).toBeGreaterThan(80);
  });
  it('gera site coerente', () => {
    const site: SiteData = buildSiteData(st, NOW, { demo: true });
    expect(site.demo).toBe(true);
    expect(site.deals.length).toBeGreaterThan(10);
    expect(site.deals.length).toBeLessThanOrEqual(MAX_DEALS);
    for (let i = 1; i < site.deals.length; i++) expect(site.deals[i - 1]!.dropPct).toBeGreaterThanOrEqual(site.deals[i]!.dropPct);
    expect(site.records).toHaveLength(12);
    expect(site.trends.length).toBeGreaterThan(10);
    expect(new Set(site.products.map((p) => p.verdict))).toEqual(new Set(['compra-agora', 'bom-preco', 'espera']));
    expect(site.products.some((p) => !p.available)).toBe(true);
  });
});
