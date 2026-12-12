import type uPlotType from 'uplot';
import type { ProductSeries, StoreId } from '../shared/contract';
import { STORE_LABEL } from '../shared/contract';
import { buyUrl, loadSeries } from './data';
import { $, h, icon, safeUrl } from './dom';
import { brl, day, dayShort, num } from './format';

export interface CurveInfo {
  id: string;
  affiliateUrl: string;
  title: string;
  store: StoreId;
  category: string;
  imageUrl?: string;
  priceCents: number;
  medianCents?: number | null;
  targetCents?: number | null;
  lowestCents?: number;
  lowestAt?: string;
  available?: boolean;
}

const dlg = $<HTMLDialogElement>('curve');
const chartBox = $('curve-chart');
let opener: HTMLElement | null = null;
let plot: uPlotType | null = null;
let ro: ResizeObserver | null = null;
let current: { info: CurveInfo; series: ProductSeries | null } | null = null;
let token = 0;
let uplotMod: Promise<typeof uPlotType> | null = null;

const loadUPlot = () =>
  (uplotMod ??= Promise.all([import('uplot'), import('uplot/dist/uPlot.min.css')]).then(([m]) => m.default));

export function openCurve(info: CurveInfo, from?: HTMLElement) {
  opener = from ?? (document.activeElement as HTMLElement | null);
  current = { info, series: null };
  $('curve-title').textContent = info.title;
  $('curve-meta').textContent = `${info.category} · ${STORE_LABEL[info.store] ?? info.store}`;
  const src = safeUrl(info.imageUrl);
  const thumb = $('curve-thumb');
  thumb.hidden = !src;
  thumb.replaceChildren(...(src ? [h('img', { src, alt: '', width: 64, height: 64, decoding: 'async', referrerpolicy: 'no-referrer' })] : []));
  renderNums(info, null);
  renderFoot(info);
  if (!dlg.open) {
    dlg.showModal();
    history.pushState({ curve: 1 }, '');
  }
  $('curve-close').focus();
  void draw(info);
}

async function draw(info: CurveInfo) {
  const my = ++token;
  destroyPlot();
  chartBox.replaceChildren(h('p', { class: 'chart__msg' }, 'Carregando histórico…'));
  try {
    const [series, uPlot] = await Promise.all([loadSeries(info.id), loadUPlot()]);
    if (my !== token || !dlg.open) return;
    current = { info, series };
    renderNums(info, series);
    chartBox.replaceChildren();
    if (series.points.length < 2) {
      chartBox.append(h('p', { class: 'chart__msg' }, 'Ainda temos poucos dias de preço para desenhar a curva.'));
      return;
    }
    plot = build(uPlot, series);
    ro = new ResizeObserver(() => plot?.setSize(size()));
    ro.observe(chartBox);
  } catch {
    if (my !== token) return;
    chartBox.replaceChildren(
      h('div', { class: 'chart__msg' }, 'Não deu para carregar a curva.', ' ', h('button', { class: 'btn btn--sm', type: 'button', onclick: () => void draw(info) }, 'Tentar de novo')),
    );
  }
}

const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const size = () => ({ width: Math.max(260, chartBox.clientWidth), height: innerWidth < 640 ? 230 : 300 });
const toX = (d: string) => Date.parse(`${d}T15:00:00Z`) / 1000;

function build(uPlot: typeof uPlotType, sr: ProductSeries): uPlotType {
  const xs = sr.points.map((p) => toX(p[0]));
  const ys = sr.points.map((p) => p[1]);
  const lo = Math.min(...ys);
  const loIdx = ys.lastIndexOf(lo);
  const med = xs.map(() => sr.medianCents);
  const tgt = xs.map(() => sr.targetCents);
  const low = ys.map((_, i) => (i === loIdx ? lo : null));
  const ink = css('--ink'), mute = css('--mute'), rule = css('--rule'), sig = css('--sig'), sigInk = css('--sig-ink');
  const font = '11px JBMono, ui-monospace, monospace';
  const axis = { stroke: mute, font, grid: { stroke: rule, width: 1 }, ticks: { stroke: rule, width: 1, size: 4 } };
  const readout = h('p', { class: 'chart__readout mono' });

  chartBox.setAttribute(
    'aria-label',
    `Histórico de ${num(ys.length)} dias: menor ${brl(lo)}, maior ${brl(Math.max(...ys))}, último ${brl(ys[ys.length - 1]!)}.`,
  );

  const opts: uPlotType.Options = {
    ...size(),
    legend: { show: false },
    cursor: { y: false, points: { size: 7, fill: ink }, drag: { x: false, y: false } },
    select: { show: false, left: 0, top: 0, width: 0, height: 0 },
    scales: { x: { time: true }, y: { range: (_u, mn, mx) => { const pad = (mx - mn) * 0.12 || mx * 0.05; return [Math.max(0, mn - pad), mx + pad]; } } },
    axes: [
      { ...axis, values: (_u, vals) => vals.map((v) => dayShort(new Date(v * 1000).toISOString().slice(0, 10))) },
      { ...axis, size: 62, values: (_u, vals) => vals.map((v) => brl(Math.round(v / 100) * 100)) },
    ],
    series: [
      {},
      { label: 'Preço', stroke: ink, width: 2, paths: uPlot.paths.stepped!({ align: 1 }), points: { show: false } },
      { label: 'Mediana', stroke: mute, width: 1, dash: [4, 4], points: { show: false } },
      { label: 'Alvo', stroke: sigInk, width: 1.5, dash: [8, 4], points: { show: false } },
      { label: 'Menor', stroke: ink, width: 0, points: { show: true, size: 11, width: 2, stroke: ink, fill: sig }, paths: () => null },
    ],
    hooks: {
      setCursor: [
        (u) => {
          const i = u.cursor.idx;
          if (i == null) return void (readout.textContent = '');
          readout.textContent = `${dayShort(sr.points[i]![0])} · ${brl(ys[i]!)}`;
        },
      ],
    },
  };
  const p = new uPlot(opts, [xs, ys, med, tgt, low] as unknown as uPlotType.AlignedData, chartBox);
  chartBox.prepend(readout);
  return p;
}

function renderNums(info: CurveInfo, sr: ProductSeries | null) {
  const median = sr?.medianCents ?? info.medianCents ?? null;
  const target = sr?.targetCents ?? info.targetCents ?? null;
  let lowest = info.lowestCents ?? null;
  let lowestAt = info.lowestAt ?? null;
  if (sr?.points.length) {
    for (const [d, c] of sr.points) if (lowest == null || c < lowest || (c === lowest && !lowestAt)) [lowest, lowestAt] = [c, d];
  }
  const cell = (k: string, v: string, sub?: string | null, cls = '') =>
    h('div', { class: cls }, h('dt', null, k), h('dd', { class: 'mono' }, v), sub ? h('dd', { class: 'sub' }, sub) : null);
  $('curve-nums').replaceChildren(
    cell('Agora', brl(info.priceCents), info.available === false ? 'sumiu da loja' : null, 'now'),
    cell('Mediana 30d', median != null ? brl(median) : '—'),
    cell('Preço-alvo', target != null ? brl(target) : '—'),
    cell('Menor já visto', lowest != null ? brl(lowest) : '—', lowestAt ? day(lowestAt) : null),
  );
}

function renderFoot(info: CurveInfo) {
  $('curve-foot').replaceChildren(
    h(
      'a',
      { class: 'btn btn--buy', href: buyUrl(info.affiliateUrl), target: '_blank', rel: 'nofollow sponsored noopener' },
      `Ver na ${STORE_LABEL[info.store] ?? 'loja'}`,
      icon('ext'),
    ),
  );
}

function destroyPlot() {
  ro?.disconnect();
  ro = null;
  plot?.destroy();
  plot = null;
}

function requestClose() {
  if (history.state?.curve) history.back();
  else dlg.close();
}

$('curve-close').addEventListener('click', requestClose);
dlg.addEventListener('cancel', (e) => {
  e.preventDefault();
  requestClose();
});
dlg.addEventListener('click', (e) => {
  if (e.target === dlg) requestClose();
});
addEventListener('popstate', () => {
  if (dlg.open) dlg.close();
});
dlg.addEventListener('close', () => {
  token++;
  destroyPlot();
  current = null;
  opener?.focus?.();
  opener = null;
});
// foco preso dentro do diálogo
dlg.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const f = [...dlg.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
  if (!f.length) return;
  const first = f[0]!, last = f[f.length - 1]!;
  if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
  else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
});
// troca de tema com a curva aberta: redesenha com as cores novas
addEventListener('themechange', () => {
  if (current?.series && dlg.open) void draw(current.info);
});
