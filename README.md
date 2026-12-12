# Baixou — radar de ofertas

Site estático (Astro) com histórico de preços de hardware e tecnologia, links de afiliado da Shopee e do AliExpress.

- **Coleta**: `.github/workflows/radar.yml` roda a cada 30 min, busca ofertas pelas APIs oficiais de afiliado (`src/lib/stores`), mescla no histórico (`src/lib/core`) e publica JSON estáticos em `/data/`.
- **Estado**: o histórico vive no próprio site publicado (`/data/state.json`); cada execução lê a versão anterior e publica a nova.
- **Chaves**: Settings → Secrets and variables → Actions: `SHOPEE_APP_ID`, `SHOPEE_APP_SECRET`, `ALIEXPRESS_APP_KEY`, `ALIEXPRESS_APP_SECRET`, `ALIEXPRESS_TRACKING_ID`. Sem chaves, o site mostra dados de demonstração.
- **Marca**: `config/brand.ts`. **Categorias e buscas**: `config/watchlist.ts`.

```sh
npm ci && npm test && npm run dev
```
