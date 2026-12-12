/** Domínios para onde /go pode redirecionar (o host ou qualquer subdomínio). Evita open redirect. */
export const ALLOWED_REDIRECT_DOMAINS = [
  'shopee.com.br',
  'aliexpress.com',
  'amazon.com.br',
  'amzn.to',
  'mercadolivre.com.br',
  'meli.la',
] as const;

export function isAllowedAffiliateUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  return ALLOWED_REDIRECT_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}
