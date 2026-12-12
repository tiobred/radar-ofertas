/**
 * Gerador DETERMINÍSTICO de dados de demonstração (~250 produtos, 90 dias).
 * Produtos demo têm storeItemId com prefixo "demo" (ver isDemoItemId) e são descartados
 * assim que uma loja real é configurada.
 */
import type { PersistedProduct, PersistedState, StoreId } from '../shared/contract';
import { addDays, spDay } from './core/dates';
import { isDemoItemId, productId } from './core/ids';

export const DEMO_HISTORY_DAYS = 90;

// "título|preço base em reais" por categoria
const CATALOG: Record<string, string[]> = {
  gpu: ['Placa de Vídeo RTX 4060 8GB GDDR6 Dual Fan|1899', 'Placa de Vídeo RTX 4060 Ti 8GB OC|2499', 'Placa de Vídeo RTX 4070 Super 12GB|4299', 'Placa de Vídeo RTX 5060 8GB GDDR7|2199', 'Placa de Vídeo RTX 5070 12GB GDDR7|4199', 'Placa de Vídeo RTX 3060 12GB GDDR6|1699', 'Placa de Vídeo Radeon RX 7600 8GB|1599', 'Placa de Vídeo Radeon RX 7700 XT 12GB|2899', 'Placa de Vídeo Radeon RX 6600 8GB|1249', 'Placa de Vídeo Radeon RX 9060 XT 16GB|2599', 'Placa de Vídeo Intel Arc B580 12GB|1799', 'Placa de Vídeo GTX 1650 4GB GDDR6|899', 'Placa de Vídeo RTX 5070 Ti 16GB|6499', 'Placa de Vídeo Radeon RX 7800 XT 16GB|3499', 'Placa de Vídeo RTX 3050 6GB|1099'],
  cpu: ['Processador AMD Ryzen 5 5600 3.5GHz AM4|649', 'Processador AMD Ryzen 7 5700X 3.4GHz AM4|1049', 'Processador AMD Ryzen 5 7600 AM5|1249', 'Processador AMD Ryzen 7 7800X3D AM5|2799', 'Processador AMD Ryzen 7 9700X AM5|2299', 'Processador AMD Ryzen 5 5500 AM4|499', 'Processador Intel Core i5-12400F LGA1700|699', 'Processador Intel Core i5-13400F LGA1700|1049', 'Processador Intel Core i7-14700K LGA1700|2499', 'Processador Intel Core i3-12100F LGA1700|479', 'Processador AMD Ryzen 9 7900X AM5|2499', 'Processador Intel Core Ultra 5 245K|1899', 'Processador AMD Ryzen 7 5800X3D AM4|1699', 'Processador Intel Core i5-14600KF|1599'],
  mobo: ['Placa-Mãe B550M AM4 DDR4 M.2|699', 'Placa-Mãe A520M AM4 DDR4|449', 'Placa-Mãe B650M AM5 DDR5 Wi-Fi|1199', 'Placa-Mãe B450M AM4 DDR4|429', 'Placa-Mãe H610M LGA1700 DDR4|499', 'Placa-Mãe B760M LGA1700 DDR5|949', 'Placa-Mãe Z790 ATX DDR5 Wi-Fi 6E|2199', 'Placa-Mãe X670E ATX DDR5|2899', 'Placa-Mãe A620M AM5 DDR5|749', 'Placa-Mãe B660M LGA1700 DDR4|749', 'Placa-Mãe B850 ATX AM5 Wi-Fi 7|1699', 'Placa-Mãe B550 ATX AM4 Wi-Fi|949', 'Placa-Mãe X570 ATX AM4|1299', 'Placa-Mãe B760 ATX DDR5|1149'],
  ram: ['Memória RAM 16GB DDR4 3200MHz|219', 'Memória RAM 32GB (2x16GB) DDR4 3600MHz RGB|449', 'Memória RAM 8GB DDR4 2666MHz|109', 'Memória RAM 32GB (2x16GB) DDR5 6000MHz|699', 'Memória RAM 16GB DDR5 5600MHz|349', 'Memória RAM Notebook 16GB DDR4 SODIMM 3200MHz|219', 'Memória RAM Notebook 8GB DDR4 SODIMM|109', 'Memória RAM 64GB (2x32GB) DDR5 6000MHz|1399', 'Memória RAM 16GB (2x8GB) DDR4 3200MHz RGB|249', 'Memória RAM Notebook 16GB DDR5 SODIMM|329', 'Memória RAM 8GB DDR3 1600MHz|69', 'Memória RAM 32GB DDR4 3200MHz|389', 'Memória RAM 48GB (2x24GB) DDR5 6400MHz|1099', 'Memória RAM 16GB DDR4 3600MHz Heatsink|239'],
  ssd: ['SSD NVMe 1TB M.2 PCIe 4.0 5000MB/s|429', 'SSD NVMe 500GB M.2 PCIe 3.0|229', 'SSD SATA 480GB 2.5"|169', 'SSD NVMe 2TB M.2 PCIe 4.0 7000MB/s|899', 'SSD SATA 1TB 2.5"|349', 'SSD SATA 240GB 2.5"|109', 'SSD NVMe 1TB M.2 PCIe 4.0 7300MB/s Heatsink|599', 'SSD NVMe 256GB M.2 2242|129', 'SSD NVMe 4TB M.2 PCIe 4.0|1999', 'SSD NVMe 512GB M.2 PCIe 4.0|279', 'SSD NVMe 2TB M.2 PCIe 3.0|749', 'SSD SATA 960GB 2.5"|339', 'SSD NVMe 1TB M.2 PCIe 5.0|899', 'SSD M.2 SATA 512GB|229'],
  psu: ['Fonte ATX 650W 80 Plus Bronze|379', 'Fonte ATX 750W 80 Plus Gold Modular|699', 'Fonte ATX 850W 80 Plus Gold Full Modular ATX 3.1|999', 'Fonte ATX 550W 80 Plus Bronze|319', 'Fonte ATX 1000W 80 Plus Platinum|1599', 'Fonte ATX 600W 80 Plus White|259', 'Fonte ATX 750W 80 Plus Bronze|449', 'Fonte SFX 750W 80 Plus Gold|1099', 'Fonte ATX 650W 80 Plus Gold Semi-Modular|529', 'Fonte ATX 1200W 80 Plus Gold PCIe 5.1|1899', 'Fonte ATX 500W 80 Plus|229', 'Fonte ATX 850W 80 Plus Bronze|599', 'Fonte ATX 700W 80 Plus Bronze PFC Ativo|399', 'Fonte ATX 1000W 80 Plus Gold Modular|1299'],
  case: ['Gabinete Gamer Aquário Mid Tower Vidro Temperado 3 Fans|289', 'Gabinete Gamer Mid Tower Mesh ARGB|349', 'Gabinete Gamer Full Tower Vidro Temperado|699', 'Gabinete Gamer Micro-ATX Vidro Lateral|219', 'Gabinete Gamer Aquário Branco 7 Fans ARGB|479', 'Gabinete Gamer Mid Tower Airflow|399', 'Gabinete Gamer Mini-ITX Compacto|549', 'Gabinete Gamer Panorâmico Sem Coluna|599', 'Gabinete Gamer Mid Tower Preto Frontal Mesh|259', 'Gabinete Gamer Aquário Dual Chamber|649', 'Gabinete Gamer Mid Tower 4 Fans RGB|319', 'Gabinete Gamer E-ATX Vidro Temperado|899', 'Gabinete Gamer Micro-ATX Branco|239', 'Gabinete Gamer Mid Tower Silencioso|499'],
  cooler: ['Water Cooler 240mm ARGB AM5/LGA1700|349', 'Water Cooler 360mm ARGB Display LCD|899', 'Air Cooler Processador Tower 4 Heatpipes ARGB|129', 'Air Cooler Processador Dual Tower 6 Heatpipes|299', 'Water Cooler 120mm RGB|229', 'Water Cooler 280mm Preto|549', 'Air Cooler Processador Low Profile|149', 'Air Cooler Processador 5 Heatpipes Branco|179', 'Water Cooler 360mm Branco ARGB|649', 'Air Cooler Processador Tower 120mm|99', 'Water Cooler 240mm Branco|399', 'Air Cooler Processador Dual Fan 7 Heatpipes|389', 'Water Cooler 420mm ARGB|1099', 'Air Cooler Processador Box Upgrade 92mm|79'],
  monitor: ['Monitor Gamer 24" IPS 180Hz 1ms Full HD|799', 'Monitor Gamer 27" IPS 165Hz QHD|1499', 'Monitor Gamer 27" OLED 240Hz QHD|4999', 'Monitor 23.8" IPS 100Hz Full HD|599', 'Monitor Gamer 32" Curvo VA 165Hz QHD|1799', 'Monitor Gamer 24.5" TN 240Hz|1099', 'Monitor 27" IPS 4K 60Hz|1899', 'Monitor Gamer 34" Ultrawide Curvo 144Hz|2299', 'Monitor 21.5" LED Full HD 75Hz|449', 'Monitor Portátil 15.6" Full HD USB-C|699', 'Monitor Gamer 27" IPS 280Hz Full HD|1599', 'Monitor Gamer 24" VA 144Hz Curvo|749', 'Monitor 27" IPS 100Hz Full HD|849', 'Monitor Gamer 27" Mini LED 4K 160Hz|4499'],
  mouse: ['Mouse Gamer Sem Fio 26000 DPI 59g|399', 'Mouse Gamer RGB 12400 DPI|99', 'Mouse Logitech Sem Fio Silencioso|119', 'Mouse Gamer Sem Fio Ultraleve 4K Hz|599', 'Mouse Ergonômico Vertical Sem Fio|149', 'Mouse Gamer com Fio 8000 DPI|69', 'Mouse Bluetooth Multi-Dispositivo|249', 'Mouse Gamer Sem Fio 3 Modos 16000 DPI|229', 'Mouse Gamer MMO 12 Botões Laterais|199', 'Mouse Sem Fio Recarregável Slim|79', 'Mouse Gamer Sem Fio 8K Polling|899', 'Mouse Gamer Leve Colmeia RGB|129', 'Mouse Gamer Sem Fio Simétrico 49g|449', 'Mouse Logitech Gamer Sem Fio|299', 'Mouse Gamer com Fio Paracord|89'],
  keyboard: ['Teclado Mecânico Gamer 75% Hot-Swap RGB|299', 'Teclado Mecânico Gamer ABNT2 Switch Red|199', 'Teclado Mecânico Sem Fio 3 Modos 65%|349', 'Teclado Gamer Membrana RGB ABNT2|99', 'Teclado Mecânico Full Size Switch Brown|259', 'Teclado Sem Fio e Mouse Combo|129', 'Teclado Mecânico Magnético Rapid Trigger|699', 'Teclado Mecânico 60% Compacto RGB|179', 'Teclado Mecânico Gasket Mount 98 Teclas|449', 'Teclado Bluetooth Multi-Dispositivo Slim|229', 'Teclado Mecânico TKL Switch Blue|219', 'Teclado Mecânico Low Profile Sem Fio|549', 'Teclado Gamer Semi-Mecânico ABNT2|139', 'Teclado Mecânico 96% Hot-Swap Sem Fio|399'],
  headset: ['Headset Gamer 7.1 Surround USB RGB|199', 'Headset Gamer Sem Fio 2.4GHz 30h|599', 'Fone Bluetooth TWS Cancelamento de Ruído|249', 'Fone de Ouvido Sem Fio Over-Ear ANC|799', 'Headset Gamer P2 Microfone Removível|149', 'Fone Bluetooth TWS Esportivo|129', 'Headset Gamer Sem Fio Multiplataforma|899', 'Fone de Ouvido Sem Fio Over-Ear 50h|299', 'Fone Bluetooth TWS ANC Hi-Res|449', 'Headset Gamer USB-C Leve|349', 'Fone Bluetooth Condução Óssea|399', 'Headset Gamer Sem Fio Bluetooth + 2.4GHz|499', 'Fone TWS Gamer Baixa Latência|159', 'Headset Gamer Hi-Fi Open Back|649'],
  chair: ['Cadeira Gamer Reclinável 180° com Almofadas|899', 'Cadeira de Escritório Ergonômica Tela Mesh|699', 'Cadeira Gamer Ergonômica Apoio Lombar Ajustável|1299', 'Cadeira de Escritório Presidente Couro Sintético|799', 'Cadeira Gamer Tecido Respirável|1099', 'Cadeira Ergonômica Apoio de Cabeça 3D|1499', 'Cadeira Gamer Branca Reclinável|949', 'Cadeira de Escritório Secretária Giratória|349', 'Cadeira Gamer Até 150kg|1199', 'Cadeira Ergonômica Mesh Premium 4D|2299', 'Cadeira Gamer com Apoio para Pés|999', 'Cadeira de Escritório Diretor Mesh|599', 'Cadeira Gamer Couro PU Preta e Vermelha|799', 'Cadeira Ergonômica Sela|499'],
  notebook: ['Notebook Gamer RTX 4050 Ryzen 7 16GB 512GB|5499', 'Notebook Intel Core i5 8GB 256GB 15.6"|2499', 'Notebook Ryzen 5 16GB 512GB SSD 15.6"|2999', 'Notebook Gamer RTX 4060 Core i7 16GB 1TB 144Hz|7499', 'Notebook Intel Core i7 16GB 512GB 14" OLED|4999', 'Notebook Intel Core i3 8GB 256GB|1999', 'Notebook Gamer RTX 3050 Core i5 8GB 512GB|3999', 'Notebook Ryzen 7 16GB 1TB 16" 2.5K|4499', 'Notebook Ultrafino Core Ultra 7 32GB 1TB|7999', 'Notebook Gamer RTX 5060 Ryzen 7 32GB|8999', 'Notebook Celeron 4GB 128GB 14"|1399', 'Notebook Core i5 16GB 512GB Tela Touch 2 em 1|3699', 'Notebook Gamer RTX 4070 Core i9 32GB 1TB 240Hz|11999', 'Notebook Ryzen 3 8GB 256GB 15.6"|1899'],
  console: ['Console PlayStation 5 Slim Digital 1TB|3499', 'Console PlayStation 5 Slim com Leitor 1TB|3999', 'Console Xbox Series S 512GB|2499', 'Console Xbox Series X 1TB|4299', 'Console Nintendo Switch OLED 64GB|2199', 'Console Nintendo Switch Lite|1399', 'Console Nintendo Switch 2|4499', 'Console Portátil Steam Deck OLED 512GB|4999', 'Console Portátil ROG Ally Z1 Extreme|4799', 'Console PlayStation 5 Pro 2TB|6999', 'Console Portátil Retro 5" Android|899', 'Console Xbox Series S 1TB Preto|2799', 'Console Portátil Legion Go 512GB|5499', 'Console Portátil Retro Linux 3.5"|499'],
  tv: ['Smart TV 50" 4K UHD LED|2199', 'Smart TV 43" Full HD LED|1599', 'Smart TV 55" QLED 4K|2999', 'Smart TV 65" 4K UHD LED|3999', 'Smart TV 32" HD LED|999', 'Smart TV 55" OLED 4K 120Hz|5999', 'Smart TV 50" QLED 4K Google TV|2599', 'Smart TV 75" 4K UHD|5999', 'Smart TV 65" QLED Mini LED 144Hz|6999', 'Smart TV 43" 4K UHD|1899', 'Smart TV 58" 4K UHD|2799', 'Smart TV 40" Full HD Android TV|1399', 'Smart TV 65" OLED 4K 120Hz|8999', 'Smart TV 55" 4K UHD LED|2499'],
  phone: ['Smartphone Samsung Galaxy A55 5G 256GB|2199', 'Smartphone Xiaomi Redmi Note 14 256GB|1499', 'Smartphone iPhone 15 128GB|4999', 'Smartphone Motorola Moto G85 5G 256GB|1599', 'Smartphone Samsung Galaxy S24 FE 128GB|3299', 'Smartphone Xiaomi Poco X7 Pro 512GB|2499', 'Smartphone iPhone 16 128GB|5999', 'Smartphone Samsung Galaxy A16 128GB|1099', 'Tablet Samsung Galaxy Tab S9 FE 128GB|2699', 'Tablet Xiaomi Redmi Pad SE 128GB|1199', 'Tablet iPad 10ª Geração 64GB|3299', 'Smartphone Motorola Edge 50 Fusion 256GB|1999', 'Smartphone Samsung Galaxy S25 256GB|5499', 'Tablet Android 11" 8GB 256GB|999'],
};

const SHOPS = ['Loja Exemplo Tech', 'Hardware Demo', 'Mega Bits (demo)', 'Central Gamer Demo', 'Byte Store Demo'];

/** PRNG determinístico (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Preço "psicológico": R$ x,90. */
const toCents = (reais: number) => Math.max(990, Math.round(reais) * 100 - 10);

function demoUrl(store: StoreId, title: string): string {
  const q = title.split(' ').slice(0, 6).join(' ');
  return store === 'shopee'
    ? `https://shopee.com.br/search?keyword=${encodeURIComponent(q)}`
    : `https://pt.aliexpress.com/w/wholesale-${encodeURIComponent(q.replace(/[^\p{L}\p{N}]+/gu, '-'))}.html`;
}

/** Gera o estado demo relativo a `now` (mesmos produtos sempre; datas acompanham o dia atual). */
export function generateDemoState(now: Date, seed = 20261212): PersistedState {
  const rnd = mulberry32(seed);
  const today = spDay(now);
  const nowMs = now.getTime();
  const products: Record<string, PersistedProduct> = {};
  let n = 0;

  for (const [categoryId, items] of Object.entries(CATALOG)) {
    for (const line of items) {
      const [title, base] = line.split('|') as [string, string];
      const store: StoreId = rnd() < 0.65 ? 'shopee' : 'aliexpress';
      const storeItemId = `demo${String(++n).padStart(4, '0')}`;
      const basePrice = Number(base) * (store === 'aliexpress' ? 0.92 : 1);
      const drift = rnd() * 0.25 - 0.15; // tendência total no período
      const promoChance = 0.03 + rnd() * 0.05;
      const seenToday = rnd() < 0.72;
      const missStreak = seenToday ? 0 : rnd() < 0.1 ? 60 + Math.floor(rnd() * 40) : 1 + Math.floor(rnd() * 8);
      const lastDayOffset = seenToday ? 0 : missStreak >= 48 ? 2 + Math.floor(rnd() * 5) : 1;

      const daily: Record<string, number> = {};
      let promoLeft = 0;
      let promoDepth = 0;
      for (let i = DEMO_HISTORY_DAYS - 1; i >= lastDayOffset; i--) {
        const day = addDays(today, -i);
        const progress = 1 - i / DEMO_HISTORY_DAYS;
        if (promoLeft <= 0 && rnd() < promoChance) {
          promoLeft = 1 + Math.floor(rnd() * 3);
          promoDepth = 0.08 + rnd() * 0.17;
        }
        const noise = (rnd() - 0.5) * 0.05;
        const promo = promoLeft-- > 0 ? promoDepth : 0;
        if (i > 0 && rnd() < 0.06) continue; // dia sem coleta
        daily[day] = toCents(basePrice * (1 + drift * progress + noise - promo));
      }
      // um quarto dos vistos hoje com queda forte (achados do dia)
      if (seenToday && rnd() < 0.28) daily[today] = toCents((daily[today]! / 100) * (0.78 + rnd() * 0.15));

      const days = Object.keys(daily).sort();
      const lastDay = days[days.length - 1]!;
      const lastAt = seenToday
        ? new Date(nowMs - Math.floor(rnd() * 25) * 60_000).toISOString()
        : `${lastDay}T${String(12 + Math.floor(rnd() * 10)).padStart(2, '0')}:00:00.000Z`;
      const priceCents = daily[lastDay]!;
      const id = productId(store, storeItemId);
      products[id] = {
        id,
        store,
        storeItemId,
        title,
        categoryId,
        shopName: SHOPS[Math.floor(rnd() * SHOPS.length)],
        affiliateUrl: demoUrl(store, title),
        rating: Math.round((4 + rnd()) * 10) / 10,
        sales: Math.floor(rnd() ** 2 * 5000),
        daily,
        last: { priceCents, at: lastAt, originalPriceCents: Math.round(priceCents * (1.2 + rnd() * 0.4)) },
        firstSeen: `${days[0]}T12:00:00.000Z`,
        missStreak,
      };
    }
  }
  return { version: 1, updatedAt: now.toISOString(), products };
}

/** Estado só com produtos demo (ou vazio)? */
export function isDemoState(state: PersistedState): boolean {
  return Object.values(state.products).every((p) => isDemoItemId(p.storeItemId));
}

/** Remove produtos demo (quando uma loja real entra em operação). */
export function withoutDemo(state: PersistedState): PersistedState {
  const products: PersistedState['products'] = {};
  for (const [id, p] of Object.entries(state.products)) if (!isDemoItemId(p.storeItemId)) products[id] = p;
  return { ...state, products };
}
