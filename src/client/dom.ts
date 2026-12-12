type Attrs = Record<string, string | number | boolean | null | undefined | EventListener>;
type Child = Node | string | number | null | undefined | false;

/**
 * Cria elementos sem innerHTML: textos entram via createTextNode, atributos via setAttribute.
 * Dados das lojas são não confiáveis — nunca passe-os por innerHTML.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs | null, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) setAttrs(el, attrs);
  append(el, kids);
  return el;
}

const SVGNS = 'http://www.w3.org/2000/svg';
export function s(tag: string, attrs?: Attrs | null, ...kids: Child[]): SVGElement {
  const el = document.createElementNS(SVGNS, tag);
  if (attrs) setAttrs(el, attrs);
  append(el, kids);
  return el;
}

function setAttrs(el: Element, attrs: Attrs) {
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', String(v));
    else el.setAttribute(k, v === true ? '' : String(v));
  }
}

function append(el: Element, kids: Child[]) {
  for (const c of kids) {
    if (c == null || c === false) continue;
    el.append(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
}

/** Ícones fixos (SVG constante, sem dados). paths no viewBox 24. */
const ICONS = {
  ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  curve: 'M3 17l5-6 4 3 4-7 5 5M3 21h18',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  flat: 'M5 12h14M15 8l4 4-4 4',
} as const;
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): SVGElement {
  return s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ic' }, s('path', { d: ICONS[name] }));
}

/** só http(s) — evita esquemas estranhos vindos dos dados. */
export function safeUrl(u: string | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u, location.href);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
