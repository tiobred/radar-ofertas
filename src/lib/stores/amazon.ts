/** Amazon: por enquanto só normalização de link de afiliado (sem API). */
export const ASIN_RE = /^[A-Z0-9]{10}$/;
const TAG_RE = /^[A-Za-z0-9_-]{1,64}$/;
const PATH_PATTERNS = [/\/dp\/([A-Z0-9]{10})(?:[/?]|$)/i, /\/gp\/product\/([A-Z0-9]{10})(?:[/?]|$)/i, /\/gp\/aw\/d\/([A-Z0-9]{10})(?:[/?]|$)/i, /\/exec\/obidos\/(?:ASIN\/)?([A-Z0-9]{10})(?:[/?]|$)/i];

export function isValidAsin(asin: string): boolean {
  return ASIN_RE.test(asin);
}

/** Extrai o ASIN de uma URL da amazon.com.br. */
export function extractAsin(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host !== 'amazon.com.br' && !host.endsWith('.amazon.com.br')) return null;
  for (const re of PATH_PATTERNS) {
    const m = re.exec(u.pathname);
    if (m) {
      const asin = m[1]!.toUpperCase();
      return isValidAsin(asin) ? asin : null;
    }
  }
  return null;
}

/** https://www.amazon.com.br/dp/{ASIN}?tag={tag}; null se URL/ASIN/tag inválidos. */
export function buildAmazonAffiliateUrl(url: string, tag: string): string | null {
  const asin = extractAsin(url);
  if (!asin || !TAG_RE.test(tag)) return null;
  return `https://www.amazon.com.br/dp/${asin}?tag=${encodeURIComponent(tag)}`;
}
