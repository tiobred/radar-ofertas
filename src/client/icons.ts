import { s } from './dom';

/** Ícones de categoria (traço, viewBox 24). Constantes — nenhum dado externo passa por aqui. */
const CAT: Record<string, string> = {
  all: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  gpu: 'M2 6h20v11H2zM8 11.5m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 11.5m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 17v3h8v-3',
  cpu: 'M7 7h10v10H7zM10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4',
  mobo: 'M4 3h16v18H4zM7 6h5v5H7zM15 6h2v12h-2M7 14h5M7 17h5',
  ram: 'M2 7h20v8H2zM5 10h3v2H5zM10.5 10h3v2h-3zM16 10h3v2h-3zM4 15v3M8 15v3M12 15v3M16 15v3M20 15v3',
  ssd: 'M2 9h17v6H2zM19 10h3v4h-3M5 11h4v2H5zM11 11h4v2h-4',
  psu: 'M3 5h18v14H3zM12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 8v8M8 12h8',
  case: 'M6 2h12v20H6zM9 6h6M9 9h6M12 16m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  cooler: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12c0-4 2-6 4-6M12 12c4 0 6 2 6 4M12 12c0 4-2 6-4 6M12 12c-4 0-6-2-6-4',
  monitor: 'M3 4h18v12H3zM8 20h8M12 16v4',
  mouse: 'M12 3a6 6 0 0 1 6 6v6a6 6 0 0 1-12 0V9a6 6 0 0 1 6-6zM12 7v3',
  keyboard: 'M2 6h20v12H2zM5.5 10h1M9.5 10h1M13.5 10h1M17.5 10h1M7 14h10',
  headset: 'M4 15v-3a8 8 0 0 1 16 0v3M4 14h4v6H4zM16 14h4v6h-4z',
  chair: 'M7 3h10v9H7zM5 12h14M12 12v5M7 21l5-4 5 4M5 12v-2M19 12v-2',
  notebook: 'M5 5h14v10H5zM2 18h20l-1 2H3z',
  console: 'M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.6L14 14h-4l-1 1.6A4 4 0 0 1 2 13v-1a4 4 0 0 1 4-4zM7 10v4M5 12h4M15.5 11h1M17.5 13h1',
  tv: 'M2 5h20v13H2zM8 21h8M9 2l3 3 3-3',
  phone: 'M7 2h10v20H7zM11 18h2',
  other: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
};

export function catIcon(id: string): SVGElement {
  return s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'ic ic--cat' }, s('path', { d: CAT[id] ?? CAT.other! }));
}
