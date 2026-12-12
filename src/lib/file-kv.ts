/**
 * KV para rodar no GitHub Actions: lê a versão publicada anterior (HTTP) e grava os
 * arquivos novos numa pasta que vira parte do site estático.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { KV } from './storage';

/** Chave lógica → arquivo publicado (relativo à pasta data/). */
export function keyToFile(key: string): string | null {
  if (key === 'state/v1') return 'state.json';
  if (key === 'site/v1') return 'radar.json';
  if (key === 'links/v1') return null; // não usado no site estático
  const m = /^series\/v1\/(\d{1,2})$/.exec(key);
  return m ? `series/${m[1]}.json` : null;
}

export function publishedKV(opts: { prevBaseUrl?: string; outDir: string; fetchImpl?: typeof fetch }): KV {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const get = async (key: string) => {
    const file = keyToFile(key);
    if (!file || !opts.prevBaseUrl) return null;
    try {
      const res = await fetchImpl(`${opts.prevBaseUrl.replace(/\/?$/, '/')}${file}`, {
        headers: { 'cache-control': 'no-cache' },
        signal: AbortSignal.timeout(20_000),
      });
      return res.ok ? await res.text() : null;
    } catch {
      return null;
    }
  };
  return {
    get,
    getWithEtag: async (key) => {
      const data = await get(key);
      return data === null ? null : { data };
    },
    set: async (key, value) => {
      const file = keyToFile(key);
      if (!file) return;
      const path = join(opts.outDir, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, value);
    },
  };
}
