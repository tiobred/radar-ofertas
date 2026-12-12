/** Normaliza para comparação: minúsculas, sem acento, pontuação vira espaço. Não apara bordas (espaços em termos são intencionais). */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/ {2,}/g, ' ');
}

/** Limpa título vindo da loja (espaços, tamanho máximo para manter o JSON compacto). */
export function cleanTitle(s: string, max = 120): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** "1299.90" | "1.299,90" | 1299.9 → 129990 centavos. null se inválido ou <= 0. */
export function reaisToCents(v: unknown): number | null {
  let n: number;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string') {
    let s = v.replace(/[^\d.,-]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); // formato BR
    n = Number(s);
  } else return null;
  if (!Number.isFinite(n) || n <= 0) return null;
  const cents = Math.round(n * 100);
  return cents > 0 ? cents : null;
}
