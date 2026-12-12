// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://tiobred.github.io',
  base: '/radar-ofertas',
  output: 'static',
  trailingSlash: 'ignore',
  build: { inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
});
