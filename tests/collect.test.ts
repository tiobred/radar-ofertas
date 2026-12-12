import { describe, expect, it, vi } from 'vitest';
import type { PersistedState, SiteData } from '../src/shared/contract';
import { collect, configuredSearchers, readEnv, runPool, type Searcher } from '../src/lib/collect';
import { KEY_LINKS, KEY_SITE, KEY_STATE, loadSeries, memoryKV, publish } from '../src/lib/storage';
import { NOW, offer } from './helpers';
import { WATCHLIST } from '../config/watchlist';

const quiet = () => {};
const read = <T>(kv: ReturnType<typeof memoryKV>, k: string) => JSON.parse(kv.data.get(k)!) as T;

describe('collect', () => {
  it('sem loja e sem estado → demo', async () => {
    const kv = memoryKV();
    const sum = await collect({ env: {}, kv, now: () => NOW, log: quiet });
    expect(sum.mode).toBe('demo');
    const site = read<SiteData>(kv, KEY_SITE);
    expect(site.demo).toBe(true);
    expect(site.products.length).toBeGreaterThan(200);
    const id = site.products[0]!.id;
    expect(read<Record<string, string>>(kv, KEY_LINKS)[id]).toBe(site.products[0]!.affiliateUrl);
    expect((await loadSeries(kv, id))?.points.length).toBeGreaterThan(50);
  });

  it('loja real descarta demo, tolera falhas e respeita concorrência', async () => {
    const kv = memoryKV();
    await collect({ env: {}, kv, now: () => NOW, log: quiet });
    let active = 0;
    let peak = 0;
    const searcher: Searcher = {
      store: 'shopee',
      search: async (keyword, categoryId) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 1));
        active--;
        if (keyword === 'rtx 4060') throw new Error('boom');
        if (categoryId !== 'gpu') return [];
        return [offer({ storeItemId: '999', priceCents: 199990 }), offer({ storeItemId: '998', title: 'Suporte de GPU' })];
      },
    };
    const sum = await collect({ env: {}, kv, now: () => NOW, log: quiet, searchers: [searcher] });
    expect(sum.mode).toBe('live');
    expect(sum.failed).toBe(1);
    expect(sum.errors[0]).toContain('shopee/gpu/"rtx 4060"');
    expect(sum.tasks).toBe(WATCHLIST.reduce((n, c) => n + c.keywords.shopee.length, 0));
    expect(peak).toBeLessThanOrEqual(3);
    const state = read<PersistedState>(kv, KEY_STATE);
    expect(Object.keys(state.products)).toEqual(['shopee:999']);
    expect(read<SiteData>(kv, KEY_SITE).demo).toBe(false);
  });

  it('se todas as buscas falharem, não grava nada', async () => {
    const kv = memoryKV({ [KEY_SITE]: '{"x":1}' });
    const sum = await collect({
      env: {},
      kv,
      log: quiet,
      searchers: [{ store: 'aliexpress', search: async () => Promise.reject(new Error('down')) }],
    });
    expect(sum.mode).toBe('skipped');
    expect(kv.data.get(KEY_SITE)).toBe('{"x":1}');
    expect(kv.data.has(KEY_STATE)).toBe(false);
  });

  it('estado real sem lojas configuradas → só reconstrói', async () => {
    const kv = memoryKV();
    await collect({ env: {}, kv, now: () => NOW, log: quiet, searchers: [{ store: 'shopee', search: async (_k, c) => (c === 'gpu' ? [offer()] : []) }] });
    const sum = await collect({ env: {}, kv, now: () => NOW, log: quiet });
    expect(sum.mode).toBe('rebuild');
    expect(read<SiteData>(kv, KEY_SITE).products.map((p) => p.id)).toEqual(['shopee:111']);
  });

  it('env: só lojas com credenciais completas', () => {
    expect(configuredSearchers({}).length).toBe(0);
    expect(configuredSearchers({ SHOPEE_APP_ID: 'a' }).length).toBe(0);
    expect(configuredSearchers({ SHOPEE_APP_ID: 'a', SHOPEE_APP_SECRET: 'b' }).map((s) => s.store)).toEqual(['shopee']);
    expect(configuredSearchers({ ALIEXPRESS_APP_KEY: 'a', ALIEXPRESS_APP_SECRET: 'b' }).length).toBe(0);
    expect(
      configuredSearchers({ ALIEXPRESS_APP_KEY: 'a', ALIEXPRESS_APP_SECRET: 'b', ALIEXPRESS_TRACKING_ID: 'c', SHOPEE_APP_ID: 'x', SHOPEE_APP_SECRET: 'y' }).map((s) => s.store),
    ).toEqual(['shopee', 'aliexpress']);
    expect(readEnv((k) => ({ SHOPEE_APP_ID: ' a ', SHOPEE_APP_SECRET: '', OTHER: 'x' })[k])).toEqual({ SHOPEE_APP_ID: 'a' });
  });

  it('runPool preserva ordem e captura erros', async () => {
    const r = await runPool([1, 2, 3], 2, async (n) => {
      if (n === 2) throw new Error('x');
      return n * 10;
    });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    expect(await runPool([], 3, async () => 1)).toEqual([]);
  });

  it('nunca loga segredos', async () => {
    const log = vi.fn();
    const kv = memoryKV();
    const failing = vi.fn(async () => new Response('{}', { status: 500 }));
    await collect({
      env: { SHOPEE_APP_ID: 'APPID123', SHOPEE_APP_SECRET: 'TOPSECRET' },
      kv,
      log,
      fetchImpl: failing,
      watchlist: [WATCHLIST[0]!],
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain('TOPSECRET');
  }, 20_000);
});

describe('publish', () => {
  it('grava estado, site, links e séries fragmentadas', async () => {
    const kv = memoryKV();
    const body = await publish(kv, {
      state: { version: 1, updatedAt: '', products: {} },
      site: { schema: 1 } as SiteData,
      series: [{ productId: 'shopee:1', points: [['2026-12-12', 100]], medianCents: null, targetCents: null }],
    });
    expect(body).toBe('{"schema":1}');
    expect(await loadSeries(kv, 'shopee:1')).toEqual({ productId: 'shopee:1', points: [['2026-12-12', 100]], medianCents: null, targetCents: null });
    expect(await loadSeries(kv, 'shopee:2')).toBeNull();
  });
});
