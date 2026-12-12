import { describe, expect, it, vi } from 'vitest';
import {
  buildShopeePayload,
  fetchShopeeOffers,
  parseShopeeResponse,
  shopeeAuthHeader,
  shopeeSignature,
} from '../src/lib/stores/shopee';
import {
  aliexpressSign,
  buildAliExpressParams,
  evaluateRateToStars,
  fetchAliExpressOffers,
  parseAliExpressResponse,
} from '../src/lib/stores/aliexpress';
import { buildAmazonAffiliateUrl, extractAsin, isValidAsin } from '../src/lib/stores/amazon';
import { StoreError, withRetry } from '../src/lib/stores/http';

const AT = '2026-12-12T15:00:00.000Z';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Shopee', () => {
  it('assinatura = sha256(appId+timestamp+payload+secret) (valor conferido com openssl)', () => {
    expect(shopeeSignature('12345', 1700000000, '{"query":"q"}', 'secret')).toBe(
      'bfdd86a9aed7906b73ba8705ee427feb6f594221d1be75766ba2db47605b4778',
    );
    expect(shopeeAuthHeader('12345', 1700000000, '{"query":"q"}', 'secret')).toBe(
      'SHA256 Credential=12345, Timestamp=1700000000, Signature=bfdd86a9aed7906b73ba8705ee427feb6f594221d1be75766ba2db47605b4778',
    );
  });

  it('payload usa sortType 2 e variáveis', () => {
    const p = JSON.parse(buildShopeePayload({ keyword: 'rtx 4060', categoryId: 'gpu' }));
    expect(p.variables).toEqual({ keyword: 'rtx 4060', sortType: 2, page: 1, limit: 50 });
    expect(p.query).toContain('productOfferV2');
    expect(p.query).toContain('offerLink');
  });

  it('parser converte nós em RawOffer', () => {
    const offers = parseShopeeResponse(
      {
        data: {
          productOfferV2: {
            nodes: [
              {
                itemId: 22334455667,
                productName: 'Placa de Vídeo RTX 4060',
                price: '1299.90',
                priceDiscountRate: 20,
                imageUrl: 'https://cf.shopee.com.br/file/x',
                offerLink: 'https://s.shopee.com.br/AbC',
                productLink: 'https://shopee.com.br/p',
                shopName: 'Loja',
                commissionRate: '0.05',
                sales: 321,
                ratingStar: '4.86',
              },
              { itemId: 1, productName: 'sem link', price: '10.00' },
              { itemId: 2, productName: 'preço zero', price: '0', offerLink: 'https://s.shopee.com.br/z' },
            ],
          },
        },
      },
      'gpu',
      AT,
    );
    expect(offers).toEqual([
      {
        store: 'shopee',
        storeItemId: '22334455667',
        title: 'Placa de Vídeo RTX 4060',
        priceCents: 129990,
        originalPriceCents: 162488,
        affiliateUrl: 'https://s.shopee.com.br/AbC',
        imageUrl: 'https://cf.shopee.com.br/file/x',
        shopName: 'Loja',
        commissionRate: 0.05,
        sales: 321,
        rating: 4.9,
        categoryId: 'gpu',
        fetchedAt: AT,
      },
    ]);
  });

  it('erros GraphQL viram StoreError (rate limit é retentável)', () => {
    expect(() => parseShopeeResponse({ errors: [{ message: 'Invalid Signature', extensions: { code: 10020 } }] }, 'gpu', AT)).toThrow(
      /Invalid Signature/,
    );
    try {
      parseShopeeResponse({ errors: [{ message: 'limit', extensions: { code: 10030 } }] }, 'gpu', AT);
    } catch (e) {
      expect(e).toBeInstanceOf(StoreError);
      expect((e as StoreError).retryable).toBe(true);
    }
  });

  it('fetch envia POST assinado e faz retry em 429', async () => {
    const calls: RequestInit[] = [];
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      calls.push(init!);
      if (calls.length === 1) return json({}, 429);
      return json({ data: { productOfferV2: { nodes: [] } } });
    });
    const sleep = vi.fn(async () => {});
    const out = await fetchShopeeOffers({ appId: 'id', secret: 's' }, { keyword: 'k', categoryId: 'gpu' }, {
      fetchImpl,
      sleep,
      now: () => new Date(1700000000_000),
    });
    expect(out).toEqual([]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(1500);
    const h = calls[1]!.headers as Record<string, string>;
    expect(h.authorization).toBe(shopeeAuthHeader('id', 1700000000, calls[1]!.body as string, 's'));
    expect(calls[1]!.method).toBe('POST');
  });

  it('não faz retry em erro definitivo e desiste após 3 retentativas', async () => {
    const f401 = vi.fn(async () => json({}, 401));
    await expect(fetchShopeeOffers({ appId: 'a', secret: 'b' }, { keyword: 'k', categoryId: 'gpu' }, { fetchImpl: f401, sleep: async () => {} })).rejects.toThrow('HTTP 401');
    expect(f401).toHaveBeenCalledTimes(1);
    const f503 = vi.fn(async () => json({}, 503));
    await expect(fetchShopeeOffers({ appId: 'a', secret: 'b' }, { keyword: 'k', categoryId: 'gpu' }, { fetchImpl: f503, sleep: async () => {} })).rejects.toThrow('HTTP 503');
    expect(f503).toHaveBeenCalledTimes(4);
  });
});

describe('AliExpress', () => {
  it('assinatura HMAC-SHA256 hex maiúsculo com params ordenados (valor conferido com openssl)', () => {
    const params = {
      timestamp: '1700000000000',
      method: 'aliexpress.affiliate.product.query',
      app_key: '12345',
      sign_method: 'sha256',
      keywords: 'rtx 4060',
      format: 'json',
    };
    expect(aliexpressSign(params, 'segredo')).toBe('60261D3C935CC98D92F3041C65E1AFAC03B41FDC337DCE0A9E21D374460EED35');
    // "sign" é ignorado no cálculo
    expect(aliexpressSign({ ...params, sign: 'X' }, 'segredo')).toBe(aliexpressSign(params, 'segredo'));
  });

  it('params incluem BRL/PT/BR, tracking e assinatura válida; page_size <= 50', () => {
    const p = buildAliExpressParams({ appKey: 'k', appSecret: 's', trackingId: 't' }, { keyword: 'ssd', categoryId: 'ssd', pageSize: 200 }, new Date(1700000000000));
    expect(p).toMatchObject({ target_currency: 'BRL', target_language: 'PT', ship_to_country: 'BR', tracking_id: 't', sort: 'LAST_VOLUME_DESC', page_size: '50', timestamp: '1700000000000', sign_method: 'sha256' });
    const { sign, ...rest } = p;
    expect(sign).toBe(aliexpressSign(rest, 's'));
  });

  it('parser converte produtos', () => {
    const offers = parseAliExpressResponse(
      {
        aliexpress_affiliate_product_query_response: {
          resp_result: {
            resp_code: 200,
            result: {
              products: {
                product: [
                  {
                    product_id: 1005006123456789,
                    product_title: 'SSD NVMe 1TB',
                    target_sale_price: '299.90',
                    target_original_price: '499.90',
                    promotion_link: 'https://s.click.aliexpress.com/e/_abc',
                    product_main_image_url: 'https://ae01.alicdn.com/kf/x.jpg',
                    shop_name: 'Store',
                    evaluate_rate: '95.2%',
                    lastest_volume: 1200,
                  },
                  { product_id: 2, product_title: 'sem preço', promotion_link: 'https://s.click.aliexpress.com/e/_x' },
                ],
              },
            },
          },
        },
      },
      'ssd',
      AT,
    );
    expect(offers).toEqual([
      {
        store: 'aliexpress',
        storeItemId: '1005006123456789',
        title: 'SSD NVMe 1TB',
        priceCents: 29990,
        originalPriceCents: 49990,
        affiliateUrl: 'https://s.click.aliexpress.com/e/_abc',
        imageUrl: 'https://ae01.alicdn.com/kf/x.jpg',
        shopName: 'Store',
        sales: 1200,
        rating: 4.8,
        categoryId: 'ssd',
        fetchedAt: AT,
      },
    ]);
  });

  it('erros e "sem resultados"', () => {
    expect(() => parseAliExpressResponse({ error_response: { code: 'IncompleteSignature', msg: 'bad sign' } }, 'ssd', AT)).toThrow(/bad sign/);
    expect(parseAliExpressResponse({ aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 405 } } }, 'ssd', AT)).toEqual([]);
    expect(() => parseAliExpressResponse({}, 'ssd', AT)).toThrow(StoreError);
  });

  it('evaluate_rate → estrelas', () => {
    expect(evaluateRateToStars('100%')).toBe(5);
    expect(evaluateRateToStars('90.0%')).toBe(4.5);
    expect(evaluateRateToStars('')).toBeUndefined();
    expect(evaluateRateToStars('abc')).toBeUndefined();
  });

  it('fetch usa POST com corpo form-urlencoded (nada sensível na URL)', async () => {
    let seenUrl = '';
    let body = '';
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      seenUrl = url;
      body = String(init!.body);
      return json({ aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 200, result: { products: { product: [] } } } } });
    });
    await fetchAliExpressOffers({ appKey: 'k', appSecret: 'SEGREDO', trackingId: 't' }, { keyword: 'x', categoryId: 'ssd' }, { fetchImpl });
    expect(seenUrl).toBe('https://api-sg.aliexpress.com/sync');
    expect(body).toContain('sign=');
    expect(body).not.toContain('SEGREDO');
  });
});

describe('Amazon', () => {
  it('normaliza URLs e valida ASIN', () => {
    expect(buildAmazonAffiliateUrl('https://www.amazon.com.br/Placa-Video/dp/B0CGXYZ123/ref=sr_1_1?keywords=x', 'baixou-20')).toBe(
      'https://www.amazon.com.br/dp/B0CGXYZ123?tag=baixou-20',
    );
    expect(extractAsin('https://amazon.com.br/gp/product/b0cgxyz123')).toBe('B0CGXYZ123');
    expect(extractAsin('https://www.amazon.com.br/gp/aw/d/8535914846?psc=1')).toBe('8535914846');
    expect(extractAsin('https://www.amazon.com/dp/B0CGXYZ123')).toBeNull();
    expect(extractAsin('https://evil.com/amazon.com.br/dp/B0CGXYZ123')).toBeNull();
    expect(buildAmazonAffiliateUrl('https://www.amazon.com.br/dp/B0CGXYZ123', 'tag inválida')).toBeNull();
    expect(isValidAsin('B0CGXYZ12')).toBe(false);
    expect(isValidAsin('B0CGXYZ123')).toBe(true);
  });
});

describe('withRetry', () => {
  it('backoff exponencial 500/1000', async () => {
    const sleep = vi.fn(async () => {});
    let n = 0;
    await expect(
      withRetry(async () => {
        n++;
        throw new StoreError('x', true);
      }, { sleep }),
    ).rejects.toThrow('x');
    expect(n).toBe(3);
    expect(sleep.mock.calls).toEqual([[500], [1000]]);
  });
});
