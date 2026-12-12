/** Orquestra uma coleta: busca nas lojas configuradas, mescla no estado e publica o site. */
import type { PersistedState, RawOffer } from '../shared/contract';
import type { SearchStore, WatchCategory } from '../../config/watchlist';
import { WATCHLIST } from '../../config/watchlist';
import { filterOffers } from './core/filter';
import { emptyState, mergeOffers, scopeKey } from './core/merge';
import { buildSeries, buildSiteData } from './core/site';
import { generateDemoState, isDemoState, withoutDemo } from './demo';
import { fetchAliExpressOffers } from './stores/aliexpress';
import { errorMessage, type FetchLike } from './stores/http';
import { fetchShopeeOffers } from './stores/shopee';
import { loadState, publish, type KV } from './storage';

export interface CollectEnv {
  SHOPEE_APP_ID?: string;
  SHOPEE_APP_SECRET?: string;
  ALIEXPRESS_APP_KEY?: string;
  ALIEXPRESS_APP_SECRET?: string;
  ALIEXPRESS_TRACKING_ID?: string;
}

export const ENV_KEYS: readonly (keyof CollectEnv)[] = [
  'SHOPEE_APP_ID',
  'SHOPEE_APP_SECRET',
  'ALIEXPRESS_APP_KEY',
  'ALIEXPRESS_APP_SECRET',
  'ALIEXPRESS_TRACKING_ID',
];

export interface Searcher {
  store: SearchStore;
  search(keyword: string, categoryId: string): Promise<RawOffer[]>;
}

export interface CollectDeps {
  env: CollectEnv;
  kv: KV;
  now?: () => Date;
  fetchImpl?: FetchLike;
  log?: (msg: string, data?: Record<string, unknown>) => void;
  watchlist?: readonly WatchCategory[];
  /** substitui os conectores (testes) */
  searchers?: Searcher[];
  concurrency?: number;
}

export interface CollectSummary {
  mode: 'demo' | 'live' | 'rebuild' | 'skipped';
  stores: SearchStore[];
  tasks: number;
  failed: number;
  offersRaw: number;
  offersAccepted: number;
  products: number;
  deals: number;
  ms: number;
  errors: string[];
}

/** Só as lojas com todas as credenciais presentes. */
export function configuredSearchers(env: CollectEnv, fetchImpl?: FetchLike): Searcher[] {
  const out: Searcher[] = [];
  if (env.SHOPEE_APP_ID && env.SHOPEE_APP_SECRET) {
    const cred = { appId: env.SHOPEE_APP_ID, secret: env.SHOPEE_APP_SECRET };
    out.push({ store: 'shopee', search: (keyword, categoryId) => fetchShopeeOffers(cred, { keyword, categoryId }, { fetchImpl }) });
  }
  if (env.ALIEXPRESS_APP_KEY && env.ALIEXPRESS_APP_SECRET && env.ALIEXPRESS_TRACKING_ID) {
    const cred = { appKey: env.ALIEXPRESS_APP_KEY, appSecret: env.ALIEXPRESS_APP_SECRET, trackingId: env.ALIEXPRESS_TRACKING_ID };
    out.push({ store: 'aliexpress', search: (keyword, categoryId) => fetchAliExpressOffers(cred, { keyword, categoryId }, { fetchImpl }) });
  }
  return out;
}

/** Executa `fn` em `items` com no máximo `limit` em paralelo; nunca rejeita. */
export async function runPool<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { status: 'fulfilled', value: await fn(items[i]!) };
      } catch (reason) {
        results[i] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Estado + site de demonstração prontos para publicar. */
export function buildDemoPayload(now: Date) {
  const state = generateDemoState(now);
  return { state, site: buildSiteData(state, now, { demo: true }), series: Object.values(state.products).map((p) => buildSeries(p, now)) };
}

export async function collect(deps: CollectDeps): Promise<CollectSummary> {
  const started = Date.now();
  const now = (deps.now ?? (() => new Date()))();
  const log = deps.log ?? ((msg, data) => console.log(`[collect] ${msg}`, data ? JSON.stringify(data) : ''));
  const watchlist = deps.watchlist ?? WATCHLIST;
  const searchers = deps.searchers ?? configuredSearchers(deps.env, deps.fetchImpl);
  const summary: CollectSummary = {
    mode: 'live',
    stores: searchers.map((s) => s.store),
    tasks: 0,
    failed: 0,
    offersRaw: 0,
    offersAccepted: 0,
    products: 0,
    deals: 0,
    ms: 0,
    errors: [],
  };
  const prev = await loadState(deps.kv);
  let state: PersistedState;
  let demo = false;

  if (searchers.length === 0) {
    // sem loja configurada: demo (renovado a cada coleta) ou só reconstrói o site a partir do estado real
    if (!prev || isDemoState(prev)) {
      state = generateDemoState(now);
      demo = true;
      summary.mode = 'demo';
    } else {
      state = prev;
      summary.mode = 'rebuild';
    }
  } else {
    const tasks = watchlist.flatMap((cat) =>
      searchers.flatMap((s) => cat.keywords[s.store].map((keyword) => ({ s, cat, keyword }))),
    );
    summary.tasks = tasks.length;
    const results = await runPool(tasks, deps.concurrency ?? 3, ({ s, keyword, cat }) => s.search(keyword, cat.id));
    const offers: RawOffer[] = [];
    const scopes = new Set<string>();
    results.forEach((r, i) => {
      const t = tasks[i]!;
      if (r.status === 'fulfilled') {
        offers.push(...r.value);
        scopes.add(scopeKey(t.s.store, t.cat.id));
      } else {
        summary.failed++;
        if (summary.errors.length < 10) summary.errors.push(`${t.s.store}/${t.cat.id}/"${t.keyword}": ${errorMessage(r.reason)}`);
      }
    });
    summary.offersRaw = offers.length;
    if (scopes.size === 0) {
      // tudo falhou: não mexe no que já está publicado
      summary.mode = 'skipped';
      summary.ms = Date.now() - started;
      log('todas as buscas falharam; nada foi gravado', { ...summary });
      return summary;
    }
    const accepted = filterOffers(offers, new Map(watchlist.map((c) => [c.id, c])));
    summary.offersAccepted = accepted.length;
    state = mergeOffers(withoutDemo(prev ?? emptyState(now)), accepted, now, scopes);
  }

  const site = buildSiteData(state, now, { demo, categories: watchlist });
  const series = Object.values(state.products).map((p) => buildSeries(p, now));
  await publish(deps.kv, { state, site, series });
  summary.products = site.stats.productsTracked;
  summary.deals = site.deals.length;
  summary.ms = Date.now() - started;
  log('coleta concluída', { ...summary });
  return summary;
}

/** Lê as variáveis de ambiente relevantes via função de acesso (Netlify.env.get ou process.env). */
export function readEnv(get: (k: string) => string | undefined): CollectEnv {
  const env: CollectEnv = {};
  for (const k of ENV_KEYS) {
    const v = get(k)?.trim();
    if (v) env[k] = v;
  }
  return env;
}
