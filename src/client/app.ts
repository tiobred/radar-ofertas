import type { Deal, ProductSummary, SiteData, Verdict } from '../shared/contract';
import { STORE_LABEL } from '../shared/contract';
import { openCurve, type CurveInfo } from './curve';
import { buyUrl, loadSite } from './data';
import { $, h, icon, s, safeUrl } from './dom';
import { ago, brl, day, norm, num, pct, when } from './format';

/* ---------------- tema ---------------- */
const root = document.documentElement;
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

const DEALS_STEP = 12;
const CAT_STEP = 24;
const deal = { cat: '', lowest: false, sort: 'drop', shown: DEALS_STEP };
const cat = { q: '', cat: '', verdict: '', shown: CAT_STEP };

const VERDICT: Record<Verdict, string> = {
  'compra-agora': 'Compra agora',
  'bom-preco': 'Preço bom',
  espera: 'Espera',
  'sem-historico': 'Pouco histórico',
};
const catLabel = (id: string) => catName.get(id) ?? id;
const store = (id: string) => STORE_LABEL[id as keyof typeof STORE_LABEL] ?? id;

/* ---------------- carga ---------------- */
async function boot() {
  $('load-error').hidden = true;
  try {
    data = await loadSite();
  } catch (err) {
    console.error(err);
    $('load-error').hidden = false;
    for (const id of ['deals', 'catalog', 'trends']) {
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
  renderDealChips();
  renderDeals();
  renderTrends();
  fillCatSelect();
  renderCatalog();
  renderRecords();
}
$('retry').addEventListener('click', () => void boot());

/* ---------------- cabeçalho / hero ---------------- */
function renderHeader() {
  const el = $('updated');
  const tick = () => {
    el.textContent = `atualizado ${ago(data.generatedAt)}`;
    el.title = new Date(data.generatedAt).toLocaleString('pt-BR');
  };
  tick();
  setInterval(tick, 30_000);
}

function renderStats() {
  for (const dd of document.querySelectorAll<HTMLElement>('[data-stat]')) {
    const k = dd.dataset.stat as keyof SiteData['stats'];
    const v = data.stats[k];
    dd.textContent = typeof v === 'number' ? num(v) : '—';
  }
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
        [pad(t % 60), 's'],
      ] as const).map(([v, u]) => h('span', null, h('b', null, String(v)), h('small', null, u))),
    );
  };
  tick();
  cdTimer = window.setInterval(tick, 1000);
  box.hidden = false;
}

/* ---------------- peças comuns ---------------- */
function thumb(url: string | undefined, label: string, size = 64) {
  const fallback = () => h('span', { class: 'thumb thumb--empty', 'aria-hidden': 'true' }, label.slice(0, 1).toUpperCase());
  const src = safeUrl(url);
  if (!src) return fallback();
  const img = h('img', {
    class: 'thumb',
    src,
    alt: '',
    width: size,
    height: size,
    loading: 'lazy',
    decoding: 'async',
    referrerpolicy: 'no-referrer',
  });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

function buyLink(affiliateUrl: string, storeId: string, label = 'Ir para a loja') {
  return h(
    'a',
    { class: 'btn btn--buy', href: buyUrl(affiliateUrl), target: '_blank', rel: 'nofollow sponsored noopener', 'aria-label': `${label} (${store(storeId)}, abre em nova aba)` },
    label,
    icon('ext'),
  );
}

function curveBtn(info: () => CurveInfo, title: string) {
  const b = h('button', { class: 'btn btn--ghost', type: 'button', 'aria-label': `Ver curva de preço: ${title}` }, icon('curve'), 'Curva');
  b.addEventListener('click', () => openCurve(info(), b));
  return b;
}

function infoFromProduct(p: ProductSummary): CurveInfo {
  return {
    id: p.id,
    affiliateUrl: p.affiliateUrl,
    title: p.title,
    store: p.store,
    category: catLabel(p.categoryId),
    priceCents: p.lastCents,
    medianCents: p.medianCents,
    targetCents: p.targetCents,
    lowestCents: p.lowestCents,
    lowestAt: p.lowestAt,
    available: p.available,
  };
}

function infoFromDeal(d: Deal): CurveInfo {
  const p = byId.get(d.productId);
  return p
    ? { ...infoFromProduct(p), priceCents: d.priceCents }
    : { id: d.productId, affiliateUrl: d.affiliateUrl, title: d.title, store: d.store, category: catLabel(d.categoryId), priceCents: d.priceCents, medianCents: d.medianCents };
}

function more(btn: HTMLElement, shown: number, total: number, step: number, verb: string) {
  btn.hidden = shown >= total;
  btn.textContent = `${verb} (+${Math.min(step, total - shown)} de ${num(total - shown)} restantes)`;
}

/* ---------------- 01 achados ---------------- */
function renderDealChips() {
  const counts = new Map<string, number>();
  for (const d of data.deals) counts.set(d.categoryId, (counts.get(d.categoryId) ?? 0) + 1);
  const chip = (id: string, label: string, n: number) => {
    const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(deal.cat === id) }, label, h('span', { class: 'chip__n mono' }, num(n)));
    b.addEventListener('click', () => {
      deal.cat = id;
      deal.shown = DEALS_STEP;
      for (const c of $('deal-chips').children) c.setAttribute('aria-pressed', String(c === b));
      renderDeals();
    });
    return b;
  };
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  $('deal-chips').replaceChildren(chip('', 'Todas', data.deals.length), ...sorted.map(([id, n]) => chip(id, catLabel(id), n)));
}

function dealList(): Deal[] {
  let list = data.deals.filter((d) => (!deal.cat || d.categoryId === deal.cat) && (!deal.lowest || d.isLowest));
  if (deal.sort === 'price') list = [...list].sort((a, b) => a.priceCents - b.priceCents);
  else if (deal.sort === 'recent') list = [...list].sort((a, b) => Date.parse(b.seenAt) - Date.parse(a.seenAt));
  else list = [...list].sort((a, b) => b.dropPct - a.dropPct);
  return list;
}

function dealCard(d: Deal) {
  const shop = d.shopName ? `${store(d.store)} · ${d.shopName}` : store(d.store);
  return h(
    'li',
    { class: 'card' + (d.isLowest ? ' card--low' : '') },
    h(
      'div',
      { class: 'card__top' },
      h('p', { class: 'drop mono' }, h('b', null, `−${pct(d.dropPct)}%`), h('span', null, 'vs. mediana')),
      d.isLowest ? h('p', { class: 'stamp' }, 'Menor preço já visto') : null,
    ),
    h(
      'div',
      { class: 'card__body' },
      thumb(d.imageUrl, d.title),
      h('div', null, h('h3', { class: 'card__title' }, d.title), h('p', { class: 'meta' }, catLabel(d.categoryId), ' · ', shop)),
    ),
    h(
      'div',
      { class: 'card__price' },
      h('p', { class: 'price mono' }, brl(d.priceCents)),
      h('p', { class: 'meta mono' }, `mediana ${brl(d.medianCents)}`, h('br'), h('time', { datetime: d.seenAt }, when(d.seenAt))),
    ),
    h('div', { class: 'card__act' }, buyLink(d.affiliateUrl, d.store), curveBtn(() => infoFromDeal(d), d.title)),
  );
}

function renderDeals() {
  const list = dealList();
  const ol = $('deals');
  ol.removeAttribute('aria-busy');
  ol.replaceChildren(...list.slice(0, deal.shown).map(dealCard));
  if (!list.length) ol.append(h('li', { class: 'empty' }, data.deals.length ? 'Nada com esse filtro hoje. Tente outra categoria.' : 'Nenhuma queda relevante registrada hoje. Volte mais tarde.'));
  $('deal-count').textContent = `${num(list.length)} ${list.length === 1 ? 'achado' : 'achados'}`;
  more($('deals-more'), deal.shown, list.length, DEALS_STEP, 'Ver mais');
}

$('deals-more').addEventListener('click', () => {
  const before = deal.shown;
  deal.shown += DEALS_STEP;
  renderDeals();
  focusItem($('deals'), before);
});
$<HTMLInputElement>('deal-lowest').addEventListener('change', (e) => {
  deal.lowest = (e.target as HTMLInputElement).checked;
  deal.shown = DEALS_STEP;
  if (data) renderDeals();
});
$<HTMLSelectElement>('deal-sort').addEventListener('change', (e) => {
  deal.sort = (e.target as HTMLSelectElement).value;
  if (data) renderDeals();
});

/** após "mostrar mais", leva o foco do teclado ao primeiro item novo. */
function focusItem(list: HTMLElement, idx: number) {
  const el = list.children[idx]?.querySelector<HTMLElement>('a,button');
  el?.focus({ preventScroll: true });
}

/* ---------------- 02 termômetro ---------------- */
function renderTrends() {
  const ul = $('trends');
  ul.replaceChildren(
    ...[...data.trends]
      .sort((a, b) => a.changePct - b.changePct)
      .map((t) => {
        const dir = t.direction;
        const word = dir === 'down' ? 'caiu' : dir === 'up' ? 'subiu' : 'estável';
        const total = Math.max(1, t.total);
        return h(
          'li',
          { class: `tcell t--${dir}` },
          h('p', { class: 'tcell__name' }, catLabel(t.categoryId)),
          h(
            'p',
            { class: 'tcell__pct mono', 'aria-label': `${word} ${pct(Math.abs(t.changePct))}%` },
            icon(dir === 'down' ? 'down' : dir === 'up' ? 'up' : 'flat'),
            `${t.changePct > 0 ? '+' : t.changePct < 0 ? '−' : ''}${pct(Math.abs(t.changePct))}%`,
          ),
          h(
            'div',
            { class: 'bar', 'aria-hidden': 'true' },
            h('span', { class: 'bar__down', style: `width:${(t.down / total) * 100}%` }),
            h('span', { class: 'bar__up', style: `width:${(t.up / total) * 100}%` }),
          ),
          h('p', { class: 'meta mono' }, `${num(t.down)} caíram · ${num(t.up)} subiram · ${num(t.total)} no total`),
        );
      }),
  );
  if (!data.trends.length) ul.append(h('li', { class: 'empty' }, 'Ainda sem um mês completo de dados para comparar.'));
}

/* ---------------- 03 catálogo ---------------- */
const index = new Map<string, string>();
function fillCatSelect() {
  const sel = $<HTMLSelectElement>('cat-cat');
  sel.replaceChildren(
    h('option', { value: '' }, 'Todas as categorias'),
    ...data.categories.map((c) => h('option', { value: c.id }, `${c.name} (${num(c.count)})`)),
  );
  sel.value = cat.cat;
  index.clear();
  for (const p of data.products) index.set(p.id, norm(`${p.title} ${catLabel(p.categoryId)} ${store(p.store)} ${p.shopName ?? ''}`));
}

function catList(): ProductSummary[] {
  const terms = norm(cat.q).split(' ').filter(Boolean);
  return data.products.filter((p) => {
    if (cat.cat && p.categoryId !== cat.cat) return false;
    if (cat.verdict && p.verdict !== cat.verdict) return false;
    if (!terms.length) return true;
    const txt = index.get(p.id) ?? '';
    return terms.every((t) => txt.includes(t));
  });
}

function spark(values: number[]) {
  const W = 96, H = 28;
  if (values.length < 2) return h('span', { class: 'spark spark--none', 'aria-hidden': 'true' }, '—');
  const mn = Math.min(...values), mx = Math.max(...values), span = mx - mn || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 3 - ((v - mn) / span) * (H - 6)).toFixed(1)}`);
  const last = pts[pts.length - 1]!.split(',');
  const first = values[0]!, end = values[values.length - 1]!;
  return s(
    'svg',
    { class: `spark ${end < first ? 'spark--down' : end > first ? 'spark--up' : ''}`, viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' },
    s('polyline', { points: pts.join(' ') }),
    s('circle', { cx: last[0]!, cy: last[1]!, r: 2.5 }),
  );
}

/** "Ver detalhes": título completo e o que a loja informa sobre o produto. */
function details(p: ProductSummary) {
  const rows: [string, string][] = [];
  if (p.shopName) rows.push(['Vendedor', p.shopName]);
  if (p.rating) rows.push(['Avaliação', `${p.rating.toFixed(1).replace('.', ',')} de 5`]);
  if (p.sales) rows.push(['Vendidos', num(p.sales)]);
  if (p.listCents) rows.push(['Preço "de" na loja', brl(p.listCents)]);
  rows.push(['Menor já visto', `${brl(p.lowestCents)} em ${day(p.lowestAt)}`]);
  if (p.targetCents != null) rows.push(['Preço-alvo', brl(p.targetCents)]);
  return h(
    'details',
    { class: 'pdet' },
    h('summary', null, 'Ver detalhes'),
    h('p', { class: 'pdet__title' }, p.title),
    h('dl', null, ...rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', { class: 'mono' }, v)])),
    h('p', { class: 'meta' }, 'Preço à vista no app da loja. Descontos de Pix ou cupom aparecem só no checkout.'),
  );
}

function productCard(p: ProductSummary) {
  return h(
    'li',
    { class: 'pcard' + (p.available ? '' : ' pcard--off') },
    h(
      'div',
      { class: 'pcard__head' },
      h('span', { class: `seal seal--${p.verdict}` }, VERDICT[p.verdict] ?? p.verdict),
      h('span', { class: 'meta' }, catLabel(p.categoryId), ' · ', store(p.store)),
    ),
    h('div', { class: 'pcard__body' }, thumb(p.imageUrl, p.title, 72), h('h3', { class: 'pcard__title' }, p.title)),
    details(p),
    h(
      'div',
      { class: 'pcard__nums' },
      h('div', null, h('p', { class: 'price price--sm mono' }, brl(p.lastCents)), h('p', { class: 'meta mono' }, p.available ? `menor ${brl(p.lowestCents)}` : 'indisponível agora')),
      spark(p.spark),
    ),
    h('div', { class: 'card__act' }, buyLink(p.affiliateUrl, p.store, 'Loja'), curveBtn(() => infoFromProduct(p), p.title)),
  );
}

function renderCatalog() {
  const list = catList();
  const ul = $('catalog');
  ul.removeAttribute('aria-busy');
  ul.replaceChildren(...list.slice(0, cat.shown).map(productCard));
  if (!list.length) ul.append(h('li', { class: 'empty' }, 'Nada encontrado. Tente um termo mais curto, tipo "4060" ou "ssd".'));
  $('cat-count').textContent = `${num(list.length)} de ${num(data.products.length)} produtos`;
  more($('cat-more'), cat.shown, list.length, CAT_STEP, 'Mostrar mais');
}

let qTimer = 0;
$<HTMLInputElement>('cat-q').addEventListener('input', (e) => {
  clearTimeout(qTimer);
  qTimer = window.setTimeout(() => {
    cat.q = (e.target as HTMLInputElement).value;
    cat.shown = CAT_STEP;
    if (data) renderCatalog();
  }, 180);
});
for (const [id, key] of [['cat-cat', 'cat'], ['cat-verdict', 'verdict']] as const) {
  $<HTMLSelectElement>(id).addEventListener('change', (e) => {
    cat[key] = (e.target as HTMLSelectElement).value;
    cat.shown = CAT_STEP;
    if (data) renderCatalog();
  });
}
$('cat-more').addEventListener('click', () => {
  const before = cat.shown;
  cat.shown += CAT_STEP;
  renderCatalog();
  focusItem($('catalog'), before);
});

/* ---------------- 04 recordes ---------------- */
function renderRecords() {
  const ol = $('records');
  const sec = $('recordes');
  sec.hidden = !data.records.length;
  ol.replaceChildren(
    ...data.records.map((r) => {
      const p = byId.get(r.productId);
      return h(
        'li',
        { class: 'rec' },
        h('p', { class: 'rec__pct mono' }, `−${pct(r.dropPct)}%`),
        h('div', { class: 'rec__main' }, h('p', { class: 'rec__title' }, r.title), h('p', { class: 'meta' }, store(r.store), ' · ', h('time', { datetime: r.day }, day(r.day)))),
        h('p', { class: 'rec__price mono' }, brl(r.priceCents), h('span', { class: 'meta' }, `mediana na época ${brl(r.referenceCents)}`)),
        p ? curveBtn(() => infoFromProduct(p), r.title) : null,
      );
    }),
  );
}

void boot();
