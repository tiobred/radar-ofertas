import type { StoreId } from '../../shared/contract';

export const STORES: readonly StoreId[] = ['shopee', 'aliexpress', 'amazon', 'mercadolivre'];
export const STORE_ITEM_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
export const PRODUCT_ID_RE = /^(shopee|aliexpress|amazon|mercadolivre):[A-Za-z0-9_-]{1,40}$/;

export function productId(store: StoreId, storeItemId: string): string {
  return `${store}:${storeItemId}`;
}

/** Decodifica e valida o id vindo da URL. null se inválido. */
export function parseProductIdParam(raw: string | undefined | null): string | null {
  if (!raw || raw.length > 120) return null;
  let id: string;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return PRODUCT_ID_RE.test(id) ? id : null;
}

/** Produtos de demonstração usam storeItemId com prefixo "demo" (ids reais das lojas são numéricos/ASIN). */
export function isDemoItemId(storeItemId: string): boolean {
  return storeItemId.startsWith('demo');
}
