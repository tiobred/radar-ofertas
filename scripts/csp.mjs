// Pós-build: calcula o hash SHA-256 de cada <script> inline e injeta a CSP como <meta> em cada HTML
// (o GitHub Pages não permite cabeçalhos HTTP próprios).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const files = readdirSync(dist).filter((f) => f.endsWith('.html'));
const hashes = new Set();
for (const f of files) {
  const html = readFileSync(join(dist, f), 'utf8');
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) {
    hashes.add(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  }
}
const img = 'https://cf.shopee.com.br https://*.susercontent.com https://ae01.alicdn.com https://*.alicdn.com https://*.aliexpress-media.com https://m.media-amazon.com https://http2.mlstatic.com';
const csp = [
  "default-src 'self'",
  `script-src 'self' ${[...hashes].join(' ')}`.trim(),
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: ${img}`,
  "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
  'upgrade-insecure-requests',
].join('; ');
const meta = `<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="strict-origin-when-cross-origin">`;
for (const f of files) {
  const p = join(dist, f);
  writeFileSync(p, readFileSync(p, 'utf8').replace(/<head>/i, `<head>${meta}`));
}
console.log(`CSP injetada em ${files.length} página(s) com ${hashes.size} hash(es) de script inline.`);
