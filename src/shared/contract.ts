/**
 * CONTRATO DE DADOS — fonte única de verdade entre coletor (backend) e site (frontend).
 * Qualquer mudança aqui exige atualizar os dois lados e o fixture.
 *
 * Valores monetários: centavos inteiros (number) para evitar erro de ponto flutuante.
 * Datas de dia: "YYYY-MM-DD" no fuso America/Sao_Paulo. Timestamps: ISO-8601 UTC.
 */

export type StoreId = 'shopee' | 'aliexpress' | 'amazon' | 'mercadolivre';

export type Verdict =
  | 'compra-agora' // preço no menor patamar do histórico ou queda forte vs mediana
  | 'bom-preco' // abaixo da mediana, mas não no menor patamar
  | 'espera' // acima da mediana; melhor esperar
  | 'sem-historico'; // menos de MIN_DAYS dias de dados

/** Oferta bruta retornada por um conector de loja (uso interno do backend). */
export interface RawOffer {
  store: StoreId;
  storeItemId: string; // id do item na loja
  title: string;
  priceCents: number; // preço atual (já com desconto da loja)
  originalPriceCents?: number; // preço "de" informado pela loja (não confiável)
  affiliateUrl: string; // link JÁ com o id de afiliado
  imageUrl?: string;
  shopName?: string;
  commissionRate?: number; // 0..1
  sales?: number;
  rating?: number; // 0..5
  categoryId: string; // definido pela watchlist que encontrou a oferta
  fetchedAt: string; // ISO UTC
}

/** Estado persistido (Netlify Blobs, chave "state/v1"). Só o backend lê/escreve. */
export interface PersistedState {
  version: 1;
  updatedAt: string;
  products: Record<string, PersistedProduct>; // chave = productId
}

export interface PersistedProduct {
  id: string; // `${store}:${storeItemId}`
  store: StoreId;
  storeItemId: string;
  title: string;
  categoryId: string;
  imageUrl?: string;
  shopName?: string;
  affiliateUrl: string;
  rating?: number;
  sales?: number;
  /** menor preço observado em cada dia (centavos). Mantém no máx. HISTORY_DAYS dias. */
  daily: Record<string, number>;
  last: { priceCents: number; at: string; originalPriceCents?: number };
  firstSeen: string; // ISO
  /** quantas coletas seguidas o item não apareceu (para marcar esgotado/sumiu) */
  missStreak: number;
}

/* ------------------------------------------------------------------ */
/* Payload público servido em /api/radar.json e consumido pelo site.  */
/* ------------------------------------------------------------------ */

export interface SiteData {
  schema: 1;
  generatedAt: string; // ISO UTC
  demo: boolean; // true = dados de demonstração (site mostra aviso)
  stats: {
    productsTracked: number;
    offersToday: number;
    historyDays: number;
    stores: StoreId[];
  };
  categories: CategoryInfo[];
  /** Achados do dia: maiores quedas vs mediana, já ordenados (maior queda primeiro). Máx. 60. */
  deals: Deal[];
  /** Termômetro: variação da mediana do mês atual vs mês anterior, por categoria. */
  trends: CategoryTrend[];
  /** Catálogo completo (compacto). */
  products: ProductSummary[];
  /** Melhores preços já registrados (prova social). Máx. 12. */
  records: PriceRecord[];
  /** Próxima data forte do varejo (para contagem regressiva). */
  nextEvent: { name: string; startsAt: string } | null;
}

export interface CategoryInfo {
  id: string; // ex.: "gpu"
  name: string; // ex.: "Placas de vídeo"
  count: number; // produtos no catálogo
}

export interface Deal {
  productId: string;
  title: string;
  categoryId: string;
  store: StoreId;
  shopName?: string;
  imageUrl?: string;
  affiliateUrl: string;
  priceCents: number;
  medianCents: number; // mediana dos menores preços diários (até 30 dias, excluindo hoje)
  dropPct: number; // 0..100, quanto abaixo da mediana
  isLowest: boolean; // é o menor preço já registrado
  seenAt: string; // ISO de quando esse preço apareceu
}

export interface CategoryTrend {
  categoryId: string;
  changePct: number; // positivo = subiu
  direction: 'up' | 'down' | 'flat'; // flat se |changePct| < 1
  up: number; // produtos que subiram
  down: number; // produtos que caíram
  total: number;
}

export interface ProductSummary {
  id: string;
  title: string;
  categoryId: string;
  store: StoreId;
  shopName?: string;
  imageUrl?: string;
  affiliateUrl: string;
  lastCents: number;
  lastAt: string; // ISO
  lowestCents: number;
  lowestAt: string; // YYYY-MM-DD
  medianCents: number | null;
  targetCents: number | null; // preço-alvo sugerido (percentil 25 do histórico)
  verdict: Verdict;
  rating?: number;
  sales?: number; // vendidos (informado pela loja)
  listCents?: number; // preço "de" informado pela loja (pode ser inflado)
  available: boolean; // false se sumiu nas últimas coletas
  /** mini tendência: últimos até 14 menores preços diários (centavos), do mais antigo ao mais novo */
  spark: number[];
}

/** Servido em /api/series/:productId (productId com ":" codificado via encodeURIComponent). Carregado sob demanda ao abrir a curva. */
export interface ProductSeries {
  productId: string;
  /** [dia "YYYY-MM-DD", centavos][] em ordem crescente; até HISTORY_DAYS pontos */
  points: [string, number][];
  medianCents: number | null;
  targetCents: number | null;
}

export interface PriceRecord {
  productId: string;
  title: string;
  store: StoreId;
  priceCents: number;
  referenceCents: number; // mediana na época
  dropPct: number;
  day: string; // YYYY-MM-DD
}

export const HISTORY_DAYS = 120;
export const MEDIAN_WINDOW_DAYS = 30;
export const MIN_DAYS_FOR_VERDICT = 5;
export const STORE_LABEL: Record<StoreId, string> = {
  shopee: 'Shopee',
  aliexpress: 'AliExpress',
  amazon: 'Amazon',
  mercadolivre: 'Mercado Livre',
};
