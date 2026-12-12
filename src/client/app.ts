import type { Deal, ProductSummary, SiteData, StoreId, Verdict } from '../shared/contract';
import { STORE_LABEL } from '../shared/contract';
import { openCurve, type CurveInfo } from './curve';
import { buyUrl, loadSite } from './data';
import { $, h, icon, s, safeUrl } from './dom';
import { catIcon } from './icons';
import { ago, brl, compact, day, norm, num, pct } from './format';

/* ---------------- tema ---------------- */
const root = document.documentElement;
if (import.meta.env.DEV) {
  // só em dev: ?tema=escuro|claro (para screenshots)
  const t = new URLSearchParams(location.search).get('tema');
  if (t) root.dataset.theme = t === 'escuro' ? 'dark' : 'light';
}
$('theme-toggle').addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {
    /* modo privado */
  }
  dispatchEvent(new Event('themechange'));
});

/* ---------------- estado ---------------- */
let data: SiteData;
let catName = new Map<string, string>();
let byId = new Map<string, ProductSummary>();

// lotes múltiplos do nº de colunas da grade (2/3/4 colunas → 12; 5 colunas → 10)
const wide = matchMedia('(min-width: 1200px)').matches;
const STEP = wide ? 10 : 12;
const CAT_STEP = wide ? 20 : 24;
const EAGER = 4; // só a primeira linha de imagens carrega com prioridade
const MAX_TOP = 60;
let activeCat = '';
const deal = { lowest: false, sort: 'drop', shown: STEP };
const cat = { q: '', verdict: '', sort: '', shown: CAT_STEP };

const VERDICT: Record<Verdict, string> = {
  'compra-agora': 'Compra agora',
  'bom-preco': 'Preço bom',
  espera: 'Espera',
  'sem-historico': 'Pouco histórico',
};
const catLabel = (id: string) => catName.get(id) ?? id;
const store = (id: string) => STORE_LABEL[id as StoreId] ?? id;

/* ---------------- carga ---------------- */
async function boot() {
  $('load-error').hidden = true;
  try {
    data = await loadSite();
  } catch (err) {
    console.error(err);
    $('load-error').hidden = false;
    for (const id of ['deals', 'catalog', 'cats']) {
      const el = $(id);
      el.replaceChildren();
      el.removeAttribute('aria-busy');
    }
    for (const dd of document.querySelectorAll('[data-stat]')) dd.textContent = '—';
    $('updated').textContent = 'sem conexão com o radar';
    return;
  }
  catName = new Map(data.categories.map((c) => [c.id, c.name]));
  byId = new Map(data.products.map((p) => [p.id, p]));
  $('demo-bar').hidden = !data.demo;
  renderHeader();
  renderStats();
  renderCountdown();
  renderCats();
  setupTop();
  renderTop();
  renderCatalog();
  renderTrends();
  renderRecords();
}
$('retry').addEventListener('click', () => void boot());

/* ---------------- cabeçalho / hero ---------------- */
let upTimer = 0;
function renderHeader() {
  const el = $('updated');
  const tick = () => {
    el.textContent = `atualizado ${ago(data.generatedAt)}`;
    el.title = new Date(data.generatedAt).toLocaleString('pt-BR');
  };
  tick();
  clearInterval(upTimer);
  upTimer = window.setInterval(tick, 30_000);
}

function renderStats() {
  for (const dd of document.querySelectorAll<HTMLElement>('[data-stat]')) {
    const k = dd.dataset.stat as keyof SiteData['stats'];
    const v = data.stats[k];
    dd.textContent = typeof v === 'number' ? num(v) : '—';
  }
  $('days-word').textContent = data.stats.historyDays === 1 ? 'dia' : 'dias';
}

let cdTimer = 0;
function renderCountdown() {
  clearInterval(cdTimer);
  const ev = data.nextEvent;
  const box = $('countdown');
  const at = ev ? Date.parse(ev.startsAt) : NaN;
  if (!ev || !Number.isFinite(at) || at <= Date.now()) return void (box.hidden = true);
  $('cd-name').textContent = ev.name;
  const clock = $('cd-clock');
  const pad = (n: number) => String(n).padStart(2, '0');
  const tick = () => {
    const ms = at - Date.now();
    if (ms <= 0) {
      clearInterval(cdTimer);
      clock.textContent = 'começou';
      return;
    }
    const t = Math.floor(ms / 1000);
    const d = Math.floor(t / 86400);
    clock.replaceChildren(
      ...([
        [d, d === 1 ? 'dia' : 'dias'],
        [pad(Math.floor((t % 86400) / 3600)), 'h'],
        [pad(Math.floor((t % 3600) / 60)), 'min'],
      ] as const).map(([v, u]) => h('span', null, h('b', null, String(v)), h('small', null, u))),
    );
  };
  tick();
  cdTimer = window.setInterval(tick, 15_000);
  box.hidden = false;
}

/* ---------------- categorias (chips fixos no topo) ---------------- */
function renderCats() {
  const box = $('cats');
  const chip = (id: string, label: string) => {
    const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(activeCat === id), 'data-cat': id }, catIcon(id || 'all'), h('span', null, label));
    b.addEventListener('click', () => {
      activeCat = id;
      for (const c of box.children) c.setAttribute('aria-pressed', String(c === b));
      b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      deal.shown = STEP;
      cat.shown = CAT_STEP;
      renderTop();
      renderCatalog();
    });
    return b;
  };
  const cats = data.categories.filter((c) => c.count > 0);
  box.replaceChildren(chip('', 'Tudo'), ...cats.map((c) => chip(c.id, c.name)));
}

/* ---------------- card de produto ---------------- */
interface CardModel {
  id: string;
  title: string;
  categoryId: string;
  store: StoreId;
  shopName?: string;
  imageUrl?: string;
  affiliateUrl: string;
  priceCents: number;
  listCents?: number;
  rating?: number;
  sales?: number;
  verdict?: Verdict;
  available: boolean;
  /** queda vs. mediana (dado do radar, confiável) */
  dropPct?: number;
  isLowest?: boolean;
  medianCents: number | null;
  lowestCents?: number;
  lowestAt?: string;
  targetCents?: number | null;
  curve: () => CurveInfo;
}

function fromProduct(p: ProductSummary): CardModel {
  const drop = p.medianCents && p.lastCents < p.medianCents ? ((p.medianCents - p.lastCents) / p.medianCents) * 100 : undefined;
  return {
    id: p.id,
    title: p.title,
    categoryId: p.categoryId,
    store: p.store,
    shopName: p.shopName,
    imageUrl: p.imageUrl,
    affiliateUrl: p.affiliateUrl,
    priceCents: p.lastCents,
    listCents: p.listCents,
    rating: p.rating,
    sales: p.sales,
    verdict: p.verdict,
    available: p.available,
    dropPct: drop,
    medianCents: p.medianCents,
    lowestCents: p.lowestCents,
    lowestAt: p.lowestAt,
    targetCents: p.targetCents,
    curve: () => infoFromProduct(p),
  };
}

function fromDeal(d: Deal): CardModel {
  const p = byId.get(d.productId);
  const base: CardModel = p
    ? fromProduct(p)
    : {
        id: d.productId,
        title: d.title,
        categoryId: d.categoryId,
        store: d.store,
        available: true,
        affiliateUrl: d.affiliateUrl,
        priceCents: d.priceCents,
        medianCents: d.medianCents,
        curve: () => ({ id: d.productId, affiliateUrl: d.affiliateUrl, title: d.title, store: d.store, category: catLabel(d.categoryId), priceCents: d.priceCents, medianCents: d.medianCents, imageUrl: d.imageUrl }),
      };
  return {
    ...base,
    shopName: d.shopName ?? base.shopName,
    imageUrl: d.imageUrl ?? base.imageUrl,
    affiliateUrl: d.affiliateUrl,
    priceCents: d.priceCents,
    medianCents: d.medianCents,
    dropPct: d.dropPct,
    isLowest: d.isLowest,
    curve: p ? () => ({ ...infoFromProduct(p), priceCents: d.priceCents }) : base.curve,
  };
}

function infoFromProduct(p: ProductSummary): CurveInfo {
  return {
    id: p.id,
    affiliateUrl: p.affiliateUrl,
    title: p.title,
    store: p.store,
    category: catLabel(p.categoryId),
    imageUrl: p.imageUrl,
    priceCents: p.lastCents,
    medianCents: p.medianCents,
    targetCents: p.targetCents,
    lowestCents: p.lowestCents,
    lowestAt: p.lowestAt,
    available: p.available,
  };
}

function media(m: CardModel, eager: boolean) {
  const fallback = () => h('span', { class: 'pc__ph' }, catIcon(m.categoryId), h('span', null, catLabel(m.categoryId)));
  const src = safeUrl(m.imageUrl);
  if (!src) return fallback();
  const img = h('img', {
    src,
    alt: '',
    width: 400,
    height: 400,
    loading: eager ? 'eager' : 'lazy',
    fetchpriority: eager ? 'high' : null,
    decoding: 'async',
    referrerpolicy: 'no-referrer',
  });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

/** desconto anunciado pela loja (preço "de" vs. agora) — informativo, não é a nossa medida. */
const storeOff = (m: CardModel) => (m.listCents && m.listCents > m.priceCents ? Math.round(((m.listCents - m.priceCents) / m.listCents) * 100) : 0);

function details(m: CardModel) {
  const rows: [string, string][] = [];
  rows.push(['Loja', m.shopName ? `${store(m.store)} · ${m.shopName}` : store(m.store)]);
  rows.push(['Categoria', catLabel(m.categoryId)]);
  if (m.rating) rows.push(['Avaliação', `${m.rating.toFixed(1).replace('.', ',')} de 5`]);
  if (m.sales) rows.push(['Vendidos', num(m.sales)]);
  const off = storeOff(m);
  if (m.listCents && off > 0) rows.push(['Preço “de” da loja', `${brl(m.listCents)} (−${off}% anunciado pela loja)`]);
  if (m.medianCents != null) rows.push(['Mediana 30 dias', brl(m.medianCents)]);
  if (m.lowestCents != null) rows.push(['Menor já visto', m.lowestAt ? `${brl(m.lowestCents)} em ${day(m.lowestAt)}` : brl(m.lowestCents)]);
  if (m.targetCents != null) rows.push(['Preço-alvo', brl(m.targetCents)]);
  return h(
    'details',
    { class: 'pdet' },
    h('summary', null, 'Detalhes', s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ic pdet__chev' }, s('path', { d: 'M6 9l6 6 6-6' }))),
    h(
      'div',
      { class: 'pdet__body' },
      h('p', { class: 'pdet__title' }, m.title),
      h('dl', null, ...rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
      h('p', { class: 'pdet__note' }, 'Preço à vista no app da loja. Desconto no Pix ou cupom, quando houver, aparece no checkout.'),
    ),
  );
}

function card(m: CardModel, eager = false) {
  const href = buyUrl(m.affiliateUrl);
  const off = storeOff(m);
  const tags: (HTMLElement | null)[] = [];
  if (m.isLowest !== undefined && m.dropPct != null) {
    tags.push(h('span', { class: 'drop mono', title: 'Abaixo da mediana dos últimos 30 dias' }, `−${pct(Math.round(m.dropPct))}%`, h('span', { class: 'vh' }, ' abaixo da mediana de 30 dias')));
    if (m.isLowest) tags.push(h('span', { class: 'seal seal--low' }, 'Menor preço já visto'));
  } else if (m.verdict) {
    tags.push(h('span', { class: `seal seal--${m.verdict}` }, VERDICT[m.verdict] ?? m.verdict));
  }
  if (!m.available) tags.push(h('span', { class: 'seal seal--off' }, 'Indisponível'));

  // linha de referência sob o preço (sempre baseada no histórico do radar)
  let ref: HTMLElement | null = null;
  if (m.isLowest !== undefined && m.medianCents != null) ref = h('p', { class: 'pc__ref' }, 'mediana ', h('span', { class: 'mono' }, brl(m.medianCents)));
  else if (m.dropPct != null && m.dropPct >= 1) ref = h('p', { class: 'pc__ref pc__ref--good' }, `${pct(Math.round(m.dropPct))}% abaixo da mediana`);
  else if (m.medianCents != null) ref = h('p', { class: 'pc__ref' }, 'mediana ', h('span', { class: 'mono' }, brl(m.medianCents)));

  const meta: (Node | string)[] = [];
  if (m.rating) meta.push(h('span', { class: 'pc__rate' }, icon('star'), m.rating.toFixed(1).replace('.', ',')));
  if (m.sales) meta.push(h('span', null, `${compact(m.sales)} vendidos`));
  if (m.shopName) meta.push(h('span', { class: 'pc__shop' }, m.shopName));

  const curveB = h('button', { class: 'pc__aux', type: 'button', 'aria-label': `Ver curva de preço: ${m.title}` }, icon('curve'), 'Curva');
  curveB.addEventListener('click', () => openCurve(m.curve(), curveB));

  return h(
    'li',
    { class: 'pc' + (m.available ? '' : ' pc--off') },
    h(
      'div',
      { class: 'pc__media' },
      h('a', { class: 'pc__img', href, target: '_blank', rel: 'nofollow sponsored noopener', tabindex: -1, 'aria-hidden': 'true' }, media(m, eager)),
      tags.length ? h('div', { class: 'pc__tags' }, ...tags) : null,
    ),
    h(
      'div',
      { class: 'pc__body' },
      h('h3', { class: 'pc__title', title: m.title }, m.title),
      h(
        'div',
        { class: 'pc__prices' },
        off >= 5 && m.listCents
          ? h('p', { class: 'pc__was' }, h('s', null, h('span', { class: 'vh' }, 'de '), brl(m.listCents)), h('span', { class: 'pc__off', title: 'Desconto anunciado pela loja sobre o preço “de”' }, `−${off}% loja`))
          : h('p', { class: 'pc__was', 'aria-hidden': 'true' }),
        h('p', { class: 'price mono' }, h('span', { class: 'vh' }, 'por '), brl(m.priceCents)),
        ref ?? h('p', { class: 'pc__ref', 'aria-hidden': 'true' }),
      ),
      h('p', { class: 'pc__meta' }, ...meta),
      h(
        'a',
        { class: 'btn btn--buy', href, target: '_blank', rel: 'nofollow sponsored noopener', 'aria-label': `Ver na ${store(m.store)}: ${m.title} (abre em nova aba)` },
        store(m.store).length <= 7 ? `Ver na ${store(m.store)}` : 'Ver na loja',
        icon('ext'),
      ),
      h('div', { class: 'pc__foot' }, curveB, details(m)),
    ),
  );
}

function more(btn: HTMLElement, shown: number, total: number, step: number) {
  btn.hidden = shown >= total;
  btn.textContent = `Mostrar mais ${Math.min(step, total - shown)} · ${num(total - shown)} restantes`;
}

/** após "mostrar mais", leva o foco do teclado ao primeiro item novo. */
function focusItem(list: HTMLElement, idx: number) {
  const el = list.children[idx]?.querySelector<HTMLElement>('a.btn');
  el?.focus({ preventScroll: true });
}

/* ---------------- 01 achados / mais vendidos ---------------- */
const hasDeals = () => data.deals.length > 0;

function setupTop() {
  const deals = hasDeals();
  $('deal-tools').hidden = !deals;
  $('h-ofertas').textContent = deals ? 'Caiu abaixo do normal' : 'Mais vendidos agora';
  $('ofertas-note').textContent = deals
    ? 'Preço de hoje contra a mediana dos últimos 30 dias do próprio produto. Quanto maior o número, mais fora da curva.'
    : 'O radar começou a anotar os preços há pouco. As quedas de preço aparecem aqui quando cada produto tiver alguns dias de histórico; até lá, estes são os mais vendidos nas lojas.';
}

function topList(): CardModel[] {
  if (!hasDeals()) {
    return data.products
      .filter((p) => p.available && (!activeCat || p.categoryId === activeCat))
      .sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0))
      .slice(0, MAX_TOP)
      .map(fromProduct);
  }
  let list = data.deals.filter((d) => (!activeCat || d.categoryId === activeCat) && (!deal.lowest || d.isLowest));
  if (deal.sort === 'price') list = [...list].sort((a, b) => a.priceCents - b.priceCents);
  else if (deal.sort === 'recent') list = [...list].sort((a, b) => Date.parse(b.seenAt) - Date.parse(a.seenAt));
  else list = [...list].sort((a, b) => b.dropPct - a.dropPct);
  return list.map(fromDeal);
}

function renderTop() {
  const list = topList();
  const ol = $('deals');
  ol.removeAttribute('aria-busy');
  ol.replaceChildren(...list.slice(0, deal.shown).map((m, i) => card(m, i < EAGER)));
  if (!list.length) {
    ol.append(
      h(
        'li',
        { class: 'empty' },
        hasDeals() ? 'Nenhuma queda nessa categoria hoje. Veja o catálogo abaixo ou escolha outra categoria.' : 'Nada disponível nessa categoria agora.',
      ),
    );
  }
  const n = list.length;
  $('deal-count').textContent = hasDeals()
    ? `${num(n)} ${n === 1 ? 'achado' : 'achados'}${activeCat ? ` em ${catLabel(activeCat)}` : ''}`
    : activeCat
      ? catLabel(activeCat)
      : '';
  more($('deals-more'), deal.shown, n, STEP);
}

$('deals-more').addEventListener('click', () => {
  const before = deal.shown;
  deal.shown += STEP;
  renderTop();
  focusItem($('deals'), before);
});
$<HTMLInputElement>('deal-lowest').addEventListener('change', (e) => {
  deal.lowest = (e.target as HTMLInputElement).checked;
  deal.shown = STEP;
  if (data) renderTop();
});
$<HTMLSelectElement>('deal-sort').addEventListener('change', (e) => {
  deal.sort = (e.target as HTMLSelectElement).value;
  if (data) renderTop();
});

/* ---------------- 02 catálogo ---------------- */
const index = new Map<string, string>();

function catList(): ProductSummary[] {
  if (index.size !== data.products.length) {
    index.clear();
    for (const p of data.products) index.set(p.id, norm(`${p.title} ${catLabel(p.categoryId)} ${store(p.store)} ${p.shopName ?? ''}`));
  }
  const terms = norm(cat.q).split(' ').filter(Boolean);
  const list = data.products.filter((p) => {
    if (activeCat && p.categoryId !== activeCat) return false;
    if (cat.verdict && p.verdict !== cat.verdict) return false;
    if (!terms.length) return true;
    const txt = index.get(p.id) ?? '';
    return terms.every((t) => txt.includes(t));
  });
  const below = (p: ProductSummary) => (p.medianCents ? (p.medianCents - p.lastCents) / p.medianCents : -Infinity);
  if (cat.sort === 'sales') list.sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0));
  else if (cat.sort === 'price') list.sort((a, b) => a.lastCents - b.lastCents);
  else if (cat.sort === 'price-desc') list.sort((a, b) => b.lastCents - a.lastCents);
  else if (cat.sort === 'drop') list.sort((a, b) => below(b) - below(a));
  return list;
}

function renderCatalog() {
  const list = catList();
  const ul = $('catalog');
  ul.removeAttribute('aria-busy');
  ul.replaceChildren(...list.slice(0, cat.shown).map((p) => card(fromProduct(p))));
  if (!list.length) ul.append(h('li', { class: 'empty' }, 'Nada encontrado. Tente um termo mais curto, tipo “4060” ou “ssd”, ou limpe os filtros.'));
  const parts = [`${num(list.length)} de ${num(data.products.length)} produtos`];
  if (activeCat) parts.push(catLabel(activeCat));
  if (cat.q.trim()) parts.push(`“${cat.q.trim()}”`);
  $('cat-count').textContent = parts.join(' · ');
  $('cat-clear').hidden = !(activeCat || cat.q.trim() || cat.verdict);
  more($('cat-more'), cat.shown, list.length, CAT_STEP);
}

const qInput = $<HTMLInputElement>('q');
let qTimer = 0;
qInput.addEventListener('input', () => {
  clearTimeout(qTimer);
  qTimer = window.setTimeout(() => {
    const was = cat.q.trim();
    cat.q = qInput.value;
    cat.shown = CAT_STEP;
    if (!data) return;
    renderCatalog();
    // ao começar uma busca, leva o catálogo para a vista
    if (!was && cat.q.trim()) toCatalog();
  }, 180);
});
$<HTMLFormElement>('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(qTimer);
  cat.q = qInput.value;
  cat.shown = CAT_STEP;
  if (!data) return;
  renderCatalog();
  toCatalog();
  qInput.blur();
});
function toCatalog() {
  const top = $('catalogo').getBoundingClientRect().top;
  if (top > innerHeight * 0.5 || top < -10) $('catalogo').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

for (const [id, key] of [['cat-verdict', 'verdict'], ['cat-sort', 'sort']] as const) {
  $<HTMLSelectElement>(id).addEventListener('change', (e) => {
    cat[key] = (e.target as HTMLSelectElement).value;
    cat.shown = CAT_STEP;
    if (data) renderCatalog();
  });
}
$('cat-clear').addEventListener('click', () => {
  cat.q = '';
  qInput.value = '';
  cat.verdict = '';
  $<HTMLSelectElement>('cat-verdict').value = '';
  if (activeCat) $('cats').querySelector<HTMLButtonElement>('[data-cat=""]')?.click();
  else renderCatalog();
});
$('cat-more').addEventListener('click', () => {
  const before = cat.shown;
  cat.shown += CAT_STEP;
  renderCatalog();
  focusItem($('catalog'), before);
});

/* ---------------- 03 termômetro ---------------- */
function renderTrends() {
  const ul = $('trends');
  $('termometro').hidden = !data.trends.length;
  const max = Math.max(1, ...data.trends.map((t) => Math.abs(t.changePct)));
  ul.replaceChildren(
    ...[...data.trends]
      .sort((a, b) => a.changePct - b.changePct)
      .map((t) => {
        const dir = t.direction;
        const word = dir === 'down' ? 'caiu' : dir === 'up' ? 'subiu' : 'estável';
        const sign = t.changePct > 0 ? '+' : t.changePct < 0 ? '−' : '';
        return h(
          'li',
          { class: `trow t--${dir}`, title: `${num(t.down)} caíram · ${num(t.up)} subiram · ${num(t.total)} no total` },
          h('span', { class: 'trow__name' }, catIcon(t.categoryId), catLabel(t.categoryId)),
          h('span', { class: 'trow__bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(4, (Math.abs(t.changePct) / max) * 100)}%` })),
          h('span', { class: 'trow__pct mono', 'aria-label': `${word} ${pct(Math.abs(t.changePct))}%` }, `${sign}${pct(Math.abs(t.changePct))}%`),
        );
      }),
  );
}

/* ---------------- 04 recordes ---------------- */
function renderRecords() {
  const ol = $('records');
  $('recordes').hidden = !data.records.length;
  ol.replaceChildren(
    ...data.records.map((r) => {
      const p = byId.get(r.productId);
      const title = h('span', { class: 'rec__title' }, r.title);
      const main = h(
        'div',
        { class: 'rec__main' },
        title,
        h('span', { class: 'rec__meta' }, `${store(r.store)} · `, h('time', { datetime: r.day }, day(r.day)), ` · mediana ${brl(r.referenceCents)}`),
      );
      let btn: HTMLElement | null = null;
      if (p) {
        const b = h('button', { class: 'rec__btn', type: 'button', 'aria-label': `Ver curva de preço: ${r.title}` }, icon('curve'));
        b.addEventListener('click', () => openCurve(infoFromProduct(p), b));
        btn = b;
      }
      return h('li', { class: 'rec' }, h('span', { class: 'rec__pct mono' }, `−${pct(Math.round(r.dropPct))}%`), main, h('span', { class: 'rec__price mono' }, brl(r.priceCents)), btn);
    }),
  );
}

void boot();
