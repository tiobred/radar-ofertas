import { describe, expect, it } from 'vitest';
import { HISTORY_DAYS } from '../src/shared/contract';
import { addDays, diffDays, prevMonth, spDay, spMidnightIso, spOffsetMinutes, weekday } from '../src/lib/core/dates';
import { acceptOffer, filterOffers, matchesCategory } from '../src/lib/core/filter';
import { isAllowedAffiliateUrl } from '../src/lib/core/links';
import { isDemoItemId, parseProductIdParam } from '../src/lib/core/ids';
import { emptyState, MAX_PRODUCTS, mergeOffers, scopeKey } from '../src/lib/core/merge';
import { dropPct, median, percentile, productStats, verdictFor } from '../src/lib/core/stats';
import { nextRetailEvent, nthWeekday, retailCalendar } from '../src/lib/core/events';
import { cleanTitle, normalizeText, reaisToCents } from '../src/lib/core/text';
import { CATEGORY_BY_ID, WATCHLIST } from '../config/watchlist';
import { NOW, TODAY, offer, product } from './helpers';

describe('texto e dinheiro', () => {
  it('normalizeText remove acento e pontuação', () => {
    expect(normalizeText('Placa-Mãe  B550M (AM4)')).toBe('placa mae b550m am4 ');
  });
  it('reaisToCents', () => {
    expect(reaisToCents('1299.90')).toBe(129990);
    expect(reaisToCents('1.299,90')).toBe(129990);
    expect(reaisToCents('R$ 19,9')).toBe(1990);
    expect(reaisToCents(0.1 + 0.2)).toBe(30);
    expect(reaisToCents('0')).toBeNull();
    expect(reaisToCents(0.001)).toBeNull(); // arredonda para 0 centavo → inválido
    expect(reaisToCents('0,004')).toBeNull();
    expect(reaisToCents('abc')).toBeNull();
    expect(reaisToCents(undefined)).toBeNull();
  });
  it('cleanTitle limita tamanho', () => {
    expect(cleanTitle('  a   b ')).toBe('a b');
    expect(cleanTitle('x'.repeat(200)).length).toBe(120);
  });
});

describe('datas (America/Sao_Paulo)', () => {
  it('dia civil de SP', () => {
    expect(spDay(new Date('2026-12-12T02:59:00Z'))).toBe('2026-12-11');
    expect(spDay(new Date('2026-12-12T03:00:00Z'))).toBe('2026-12-12');
    expect(spDay('2026-01-01T01:00:00Z')).toBe('2025-12-31');
  });
  it('aritmética de dias', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(diffDays('2026-12-01', '2026-12-12')).toBe(11);
    expect(prevMonth('2026-01')).toBe('2025-12');
    expect(prevMonth('2026-12')).toBe('2026-11');
    expect(weekday('2026-12-12')).toBe(6);
  });
  it('offset e meia-noite em SP', () => {
    expect(spOffsetMinutes(NOW)).toBe(-180);
    expect(spMidnightIso('2026-11-27')).toBe('2026-11-27T03:00:00.000Z');
  });
});

describe('ids e links', () => {
  it('valida id de produto após decode', () => {
    expect(parseProductIdParam('shopee%3A123')).toBe('shopee:123');
    expect(parseProductIdParam('aliexpress:1005006123456789')).toBe('aliexpress:1005006123456789');
    expect(parseProductIdParam('amazon:B0CGXYZ123')).toBe('amazon:B0CGXYZ123');
    expect(parseProductIdParam('ebay:1')).toBeNull();
    expect(parseProductIdParam('shopee:')).toBeNull();
    expect(parseProductIdParam('shopee:1/../x')).toBeNull();
    expect(parseProductIdParam('shopee:1%0a')).toBeNull();
    expect(parseProductIdParam('%E0%A4%A')).toBeNull();
    expect(parseProductIdParam(`shopee:${'1'.repeat(41)}`)).toBeNull();
    expect(parseProductIdParam(undefined)).toBeNull();
    expect(isDemoItemId('demo0001')).toBe(true);
    expect(isDemoItemId('123')).toBe(false);
  });

  it('allowlist do /go', () => {
    for (const ok of [
      'https://s.shopee.com.br/AbC',
      'https://shopee.com.br/x',
      'https://s.click.aliexpress.com/e/_x',
      'https://pt.aliexpress.com/item/1.html',
      'https://www.amazon.com.br/dp/B0CGXYZ123?tag=a-20',
      'https://amzn.to/abc',
      'https://produto.mercadolivre.com.br/MLB-1',
      'https://meli.la/abc',
    ])
      expect(isAllowedAffiliateUrl(ok), ok).toBe(true);
    for (const bad of [
      'http://s.shopee.com.br/AbC',
      'https://shopee.com.br.evil.com/',
      'https://evilshopee.com.br/',
      'https://evil.com/?u=https://shopee.com.br',
      'https://user:pw@shopee.com.br/',
      'https://shopee.com.br:8443/',
      'javascript:alert(1)',
      '//shopee.com.br',
      'not a url',
      'https://amazon.com/dp/X',
    ])
      expect(isAllowedAffiliateUrl(bad), bad).toBe(false);
  });
});

describe('filtro da watchlist', () => {
  const gpu = CATEGORY_BY_ID.get('gpu')!;
  it('watchlist cobre as 17 categorias com 2–4 palavras-chave por loja', () => {
    expect(WATCHLIST.map((c) => c.id)).toEqual(['gpu', 'cpu', 'mobo', 'ram', 'ssd', 'psu', 'case', 'cooler', 'monitor', 'mouse', 'keyboard', 'headset', 'chair', 'notebook', 'console', 'tv', 'phone']);
    for (const c of WATCHLIST) {
      for (const k of Object.values(c.keywords)) expect(k.length).toBeGreaterThanOrEqual(2), expect(k.length).toBeLessThanOrEqual(4);
      expect(new Set(WATCHLIST.map((x) => x.id)).size).toBe(WATCHLIST.length);
    }
  });
  it('palavras obrigatórias e proibidas', () => {
    expect(matchesCategory('Placa de Vídeo RTX 4060 8GB', gpu)).toBe(true);
    expect(matchesCategory('Suporte de GPU anti-sag ARGB', gpu)).toBe(false);
    expect(matchesCategory('Cabo PCIe 12VHPWR para RTX', gpu)).toBe(false);
    expect(matchesCategory('Mouse gamer', gpu)).toBe(false);
    expect(matchesCategory('Película para Smartphone Galaxy', CATEGORY_BY_ID.get('phone')!)).toBe(false);
    expect(matchesCategory('Smart TV 50" 4K', CATEGORY_BY_ID.get('tv')!)).toBe(true);
    expect(matchesCategory('TV Box 4K Android', CATEGORY_BY_ID.get('tv')!)).toBe(false);
    expect(matchesCategory('Water Cooler 240mm ARGB', CATEGORY_BY_ID.get('cooler')!)).toBe(true);
    expect(matchesCategory('Cooler Térmico de Praia 24L', CATEGORY_BY_ID.get('cooler')!)).toBe(false);
  });
  it('preço mínimo, id e URL', () => {
    expect(acceptOffer(offer(), gpu)).toBe(true);
    expect(acceptOffer(offer({ priceCents: 3990 }), gpu)).toBe(false);
    expect(acceptOffer(offer({ storeItemId: 'a b' }), gpu)).toBe(false);
    expect(acceptOffer(offer({ affiliateUrl: 'https://evil.com/x' }), gpu)).toBe(false);
    expect(acceptOffer(offer({ priceCents: 1000.5 }), gpu)).toBe(false);
  });
  it('dedup por id mantém o menor preço; ignora categoria desconhecida', () => {
    const out = filterOffers([
      offer({ priceCents: 200000 }),
      offer({ priceCents: 180000 }),
      offer({ storeItemId: '222' }),
      offer({ storeItemId: '333', categoryId: 'nope' }),
      offer({ storeItemId: '444', title: 'Capa para placa de vídeo' }),
    ]);
    expect(out.map((o) => [o.storeItemId, o.priceCents])).toEqual([
      ['111', 180000],
      ['222', 189990],
    ]);
  });
});

describe('mergeOffers', () => {
  it('cria produto, min diário e last', () => {
    let s = mergeOffers(emptyState(NOW), [offer({ priceCents: 200000 })], NOW);
    const later = new Date(NOW.getTime() + 3_600_000);
    s = mergeOffers(s, [offer({ priceCents: 210000, fetchedAt: later.toISOString() })], later);
    const p = s.products['shopee:111']!;
    expect(p.daily).toEqual({ [TODAY]: 200000 });
    expect(p.last).toEqual({ priceCents: 210000, at: later.toISOString() });
    expect(p.firstSeen).toBe(NOW.toISOString());
    expect(p.missStreak).toBe(0);
  });

  it('não altera o estado de entrada', () => {
    const s0 = mergeOffers(emptyState(NOW), [offer()], NOW);
    const snap = JSON.stringify(s0);
    mergeOffers(s0, [offer({ priceCents: 1 })], new Date(NOW.getTime() + 86_400_000));
    mergeOffers(s0, [], NOW, new Set([scopeKey('shopee', 'gpu')]));
    expect(JSON.stringify(s0)).toBe(snap);
  });

  it('dia segue o fuso de SP', () => {
    const lateNight = new Date('2026-12-13T02:30:00Z'); // 23:30 do dia 12 em SP
    const s = mergeOffers(emptyState(NOW), [offer()], lateNight);
    expect(Object.keys(s.products['shopee:111']!.daily)).toEqual(['2026-12-12']);
  });

  it('missStreak só sobe para quem foi buscado na mesma loja/categoria', () => {
    const base = {
      version: 1 as const,
      updatedAt: NOW.toISOString(),
      products: {
        'shopee:1': product([100000], { id: 'shopee:1', storeItemId: '1', missStreak: 2 }),
        'shopee:2': product([100000], { id: 'shopee:2', storeItemId: '2', missStreak: 4 }),
        'shopee:3': product([100000], { id: 'shopee:3', storeItemId: '3', categoryId: 'cpu' }),
        'aliexpress:4': product([100000], { id: 'aliexpress:4', store: 'aliexpress', storeItemId: '4' }),
      },
    };
    const s = mergeOffers(base, [offer({ storeItemId: '1' })], NOW);
    expect(s.products['shopee:1']!.missStreak).toBe(0);
    expect(s.products['shopee:2']!.missStreak).toBe(5);
    expect(s.products['shopee:3']!.missStreak).toBe(0);
    expect(s.products['aliexpress:4']!.missStreak).toBe(0);
    // escopo explícito (busca ok sem resultados)
    const s2 = mergeOffers(base, [], NOW, new Set([scopeKey('aliexpress', 'gpu')]));
    expect(s2.products['aliexpress:4']!.missStreak).toBe(1);
    expect(s2.products['shopee:2']!.missStreak).toBe(4);
  });

  it('poda dias antigos e remove mortos', () => {
    const old = new Array(HISTORY_DAYS + 10).fill(100000);
    const base = {
      version: 1 as const,
      updatedAt: NOW.toISOString(),
      products: {
        'shopee:1': product(old, { id: 'shopee:1', storeItemId: '1' }),
        // sumido há 70 dias e com missStreak alto → sai
        'shopee:2': product([...new Array(30).fill(100000), ...new Array(70).fill(null)], { id: 'shopee:2', storeItemId: '2', missStreak: 500 }),
        // missStreak alto mas com dado recente → fica
        'shopee:3': product([...new Array(50).fill(null), 100000, ...new Array(10).fill(null)], { id: 'shopee:3', storeItemId: '3', missStreak: 500, categoryId: 'cpu' }),
      },
    };
    const s = mergeOffers(base, [offer({ storeItemId: '1' })], NOW);
    const days = Object.keys(s.products['shopee:1']!.daily).sort();
    expect(days.length).toBe(HISTORY_DAYS);
    expect(days[0]).toBe(addDays(TODAY, -(HISTORY_DAYS - 1)));
    expect(s.products['shopee:2']).toBeUndefined();
    expect(s.products['shopee:3']).toBeDefined();
  });

  it('limite global remove os menos relevantes', () => {
    const products: Record<string, ReturnType<typeof product>> = {};
    for (let i = 0; i < MAX_PRODUCTS + 5; i++) {
      const id = `shopee:${i}`;
      products[id] = product([100000], { id, storeItemId: String(i), categoryId: 'cpu', missStreak: i < 5 ? 100 : 0 });
    }
    const s = mergeOffers({ version: 1, updatedAt: '', products }, [], NOW);
    expect(Object.keys(s.products).length).toBe(MAX_PRODUCTS);
    for (let i = 0; i < 5; i++) expect(s.products[`shopee:${i}`]).toBeUndefined();
  });

  it('ignora preços inválidos', () => {
    const s = mergeOffers(emptyState(NOW), [offer({ priceCents: 0 }), offer({ priceCents: Number.NaN })], NOW);
    expect(s.products).toEqual({});
  });
});

describe('estatística e veredito', () => {
  it('median e percentile', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(3); // (2+3)/2 = 2.5 → 3
    expect(percentile([10, 20, 30, 40, 50], 25)).toBe(20);
    expect(percentile([100, 200], 25)).toBe(125);
    expect(percentile([], 25)).toBeNull();
  });

  it('dropPct', () => {
    expect(dropPct(85, 100)).toBe(15);
    expect(dropPct(100, 100)).toBe(0);
    expect(dropPct(110, 100)).toBe(0);
    expect(dropPct(50, null)).toBe(0);
    expect(dropPct(66666, 100000)).toBe(33.3);
  });

  it('mediana exclui hoje e respeita janela de 30 dias', () => {
    // 40 dias: os 10 mais antigos (fora da janela) são caros, hoje é barato
    const prices = [...new Array(10).fill(900), ...new Array(29).fill(100), 10];
    const s = productStats(product(prices), TODAY);
    expect(s.medianCents).toBe(100);
    expect(s.lowestCents).toBe(10);
    expect(s.lowestAt).toBe(TODAY);
    expect(s.days).toBe(40);
    expect(s.targetCents).toBe(100);
  });

  it('target null com pouco histórico; lowest usa last se não há daily', () => {
    const s = productStats(product([100, 90]), TODAY);
    expect(s.targetCents).toBeNull();
    const empty = productStats({ daily: {}, last: { priceCents: 500, at: NOW.toISOString() } }, TODAY);
    expect(empty).toMatchObject({ days: 0, medianCents: null, lowestCents: 500, lowestAt: TODAY });
  });

  it('verdict', () => {
    const base = { days: 10, medianCents: 1000, lowestCents: 800 };
    expect(verdictFor(500, { ...base, days: 4 })).toBe('sem-historico');
    expect(verdictFor(816, base)).toBe('compra-agora'); // <= lowest*1.02
    expect(verdictFor(850, base)).toBe('compra-agora'); // queda de 15%
    expect(verdictFor(851, { ...base, lowestCents: 700 })).toBe('bom-preco');
    expect(verdictFor(999, { ...base, lowestCents: 700 })).toBe('bom-preco');
    expect(verdictFor(1000, { ...base, lowestCents: 700 })).toBe('espera');
    expect(verdictFor(1200, { ...base, medianCents: null, lowestCents: 700 })).toBe('espera');
  });
});

describe('calendário do varejo', () => {
  it('datas móveis', () => {
    expect(nthWeekday(2026, 5, 0, 2)).toBe('2026-05-10'); // Dia das Mães
    expect(nthWeekday(2026, 11, 5, 4)).toBe('2026-11-27'); // Black Friday
    expect(nthWeekday(2027, 11, 5, 4)).toBe('2027-11-26');
    // 1º/nov numa sexta: Black Friday é a 5ª sexta (dia seguinte ao Thanksgiving), não a 4ª
    expect(retailCalendar(2024).find((e) => e.name === 'Black Friday')?.day).toBe('2024-11-29');
    expect(retailCalendar(2030).find((e) => e.name === 'Black Friday')?.day).toBe('2030-11-29');
    expect(retailCalendar(2026).find((e) => e.name === 'Black Friday')?.day).toBe('2026-11-27');
    expect(retailCalendar(2026).map((e) => e.name)).toEqual(['Dia do Consumidor', 'Dia das Mães', 'Prime Day', '9.9', '10.10', '11.11', 'Black Friday', '12.12', 'Natal']);
  });
  it('próximo evento (no dia do evento ele continua sendo o próximo)', () => {
    expect(nextRetailEvent(NOW)).toEqual({ name: '12.12', startsAt: '2026-12-12T03:00:00.000Z' });
    expect(nextRetailEvent(new Date('2026-12-13T12:00:00Z'))?.name).toBe('Natal');
    expect(nextRetailEvent(new Date('2026-12-26T12:00:00Z'))).toEqual({ name: 'Dia do Consumidor', startsAt: '2027-03-15T03:00:00.000Z' });
    expect(nextRetailEvent(new Date('2026-11-12T12:00:00Z'))?.name).toBe('Black Friday');
  });
});
