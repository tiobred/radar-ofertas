/**
 * Coleta (roda no GitHub Actions a cada 30 min, depois do build do site).
 *   tsx scripts/collect.ts --out dist/data --prev https://tiobred.github.io/radar-ofertas/data
 * Lê o estado publicado anterior, busca ofertas nas lojas configuradas (env) e grava os JSON novos.
 * Sai com código 1 se nada foi gravado e não existe versão anterior (evita publicar site sem dados).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { collect, readEnv } from '../src/lib/collect';
import { publishedKV } from '../src/lib/file-kv';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const outDir = arg('out') ?? 'dist/data';
const prev = arg('prev');
const kv = publishedKV({ outDir, prevBaseUrl: prev });

// Se a coleta for pulada (todas as buscas falharam), republica o estado anterior como está.
const summary = await collect({ env: readEnv((k) => process.env[k]), kv, concurrency: 1 });
if (summary.mode === 'skipped') {
  for (const key of ['state/v1', 'site/v1', ...Array.from({ length: 16 }, (_, i) => `series/v1/${i}`)]) {
    const v = await kv.get(key);
    if (v) await kv.set(key, v);
  }
}
if (!existsSync(join(outDir, 'radar.json'))) {
  console.error('[collect] nenhum radar.json gerado');
  process.exit(1);
}
console.log(`[collect] ${summary.mode}: ${summary.products} produtos, ${summary.deals} achados, ${summary.failed}/${summary.tasks} buscas com erro, ${summary.ms} ms`);
if (summary.errors.length) console.log(summary.errors.join('\n'));
