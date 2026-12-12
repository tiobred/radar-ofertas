/**
 * Gera os fixtures do frontend a partir do gerador demo (mesmo código da produção).
 *   npm run fixture
 * Saída: src/fixtures/site-data.sample.json (SiteData) e src/fixtures/series.sample.json
 * (mapa { [productId]: ProductSeries } — o frontend aceita mapa ou série única).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDemoPayload } from '../src/lib/collect';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'src/fixtures');
mkdirSync(outDir, { recursive: true });

const { site, series } = buildDemoPayload(new Date());
const siteJson = JSON.stringify(site);
const seriesMap = Object.fromEntries(series.map((s) => [s.productId, s]));

writeFileSync(resolve(outDir, 'site-data.sample.json'), siteJson);
writeFileSync(resolve(outDir, 'series.sample.json'), JSON.stringify(seriesMap));

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
console.log(
  `site-data: ${site.products.length} produtos, ${site.deals.length} achados, ${kb(siteJson.length)} (gzip ${kb(gzipSync(siteJson).length)})`,
);
console.log(`series: ${series.length} séries`);
