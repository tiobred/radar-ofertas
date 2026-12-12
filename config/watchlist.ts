/**
 * Watchlist: o que o coletor busca em cada loja e como filtra o ruído (capas, cabos, peças).
 * Palavras são comparadas sem acento e em minúsculas, como substring do título.
 */

export type SearchStore = 'shopee' | 'aliexpress';

export interface WatchCategory {
  id: string;
  name: string;
  /** termos de busca por loja (2–4) */
  keywords: Record<SearchStore, string[]>;
  /** se presente, o título precisa conter ao menos UMA destas */
  require?: string[];
  /** o título não pode conter NENHUMA destas */
  forbid: string[];
  /** abaixo disso é quase certamente acessório (centavos) */
  minPriceCents: number;
}

// Ruído comum a quase tudo
const ACCESSORY = ['capa', 'capinha', 'pelicula', 'adesivo', 'skin ', 'suporte para', 'case para', 'chaveiro', 'miniatura', 'replica', 'caixa vazia', 'somente caixa'];

export const WATCHLIST: WatchCategory[] = [
  {
    id: 'gpu',
    name: 'Placas de vídeo',
    keywords: {
      shopee: ['placa de video rtx', 'placa de video radeon rx', 'rtx 4060', 'rtx 5060'],
      aliexpress: ['placa de video rtx', 'placa de video rx', 'rtx 4060 graphics card'],
    },
    require: ['rtx', 'gtx', 'radeon', ' rx ', 'rx5', 'rx6', 'rx7', 'rx9', 'arc ', 'placa de video', 'graphics card'],
    forbid: [...ACCESSORY, 'suporte de gpu', 'suporte gpu', 'riser', 'backplate', 'cooler para placa', 'ventoinha para placa', 'cabo', 'water block', 'waterblock', 'thermal pad'],
    minPriceCents: 40000,
  },
  {
    id: 'cpu',
    name: 'Processadores',
    keywords: {
      shopee: ['processador ryzen', 'processador intel core', 'ryzen 5 5600'],
      aliexpress: ['processador ryzen', 'processador intel core i5', 'ryzen 7 5700x'],
    },
    require: ['ryzen', 'core i', 'core ultra', 'intel core', 'xeon', 'athlon', 'pentium', 'processador'],
    forbid: [...ACCESSORY, 'cooler', 'pasta termica', 'kit upgrade', 'placa mae', 'placa-mae', 'notebook', 'computador', 'pc gamer', 'desktop completo'],
    minPriceCents: 25000,
  },
  {
    id: 'mobo',
    name: 'Placas-mãe',
    keywords: {
      shopee: ['placa mae am4', 'placa mae am5', 'placa mae lga 1700'],
      aliexpress: ['placa mae am4', 'placa mae lga1700', 'motherboard b550'],
    },
    require: ['placa mae', 'placa-mae', 'motherboard', 'b450', 'b550', 'b650', 'a520', 'a620', 'h610', 'b660', 'b760', 'z790', 'x670'],
    forbid: [...ACCESSORY, 'kit upgrade', 'com processador', 'espelho', 'io shield', 'bateria'],
    minPriceCents: 30000,
  },
  {
    id: 'ram',
    name: 'Memória RAM',
    keywords: {
      shopee: ['memoria ram ddr4 16gb', 'memoria ram ddr5', 'memoria ram notebook ddr4'],
      aliexpress: ['memoria ram ddr4', 'memoria ram ddr5 32gb'],
    },
    require: ['ddr4', 'ddr5', 'ddr3', 'memoria ram'],
    forbid: [...ACCESSORY, 'dissipador', 'testador', 'adaptador', 'celular', 'smartphone'],
    minPriceCents: 6000,
  },
  {
    id: 'ssd',
    name: 'SSD',
    keywords: {
      shopee: ['ssd nvme 1tb', 'ssd sata 480gb', 'ssd m.2'],
      aliexpress: ['ssd nvme 1tb', 'ssd m2 nvme', 'ssd sata'],
    },
    require: ['ssd', 'nvme'],
    forbid: [...ACCESSORY, 'gaveta', 'case ssd', 'adaptador', 'dissipador', 'heatsink', 'enclosure', 'caddy', 'parafuso'],
    minPriceCents: 8000,
  },
  {
    id: 'psu',
    name: 'Fontes',
    keywords: {
      shopee: ['fonte atx 650w', 'fonte 80 plus', 'fonte modular'],
      aliexpress: ['fonte atx 750w', 'fonte pc 80 plus'],
    },
    require: ['fonte', 'psu', 'power supply'],
    forbid: [...ACCESSORY, 'notebook', 'carregador', 'cabo', 'extensor', 'tomada', 'led', 'estabilizador', 'nobreak', 'testador', 'bancada', 'chaveada 12v', 'fonte 12v', 'fonte 5v'],
    minPriceCents: 15000,
  },
  {
    id: 'case',
    name: 'Gabinetes',
    keywords: {
      shopee: ['gabinete gamer', 'gabinete aquario', 'gabinete mid tower'],
      aliexpress: ['gabinete pc gamer', 'gabinete atx'],
    },
    require: ['gabinete', 'case gamer', 'mid tower', 'full tower'],
    forbid: [...ACCESSORY, 'ventoinha avulsa', 'pe de borracha', 'filtro de poeira', 'fita led', 'hd externo', 'gaveta'],
    minPriceCents: 15000,
  },
  {
    id: 'cooler',
    name: 'Coolers',
    keywords: {
      shopee: ['water cooler 240mm', 'air cooler processador', 'cooler cpu tower'],
      aliexpress: ['water cooler 360mm', 'cpu air cooler'],
    },
    require: ['cooler', 'watercooler', ' aio '],
    forbid: [...ACCESSORY, 'notebook', 'celular', 'base para', 'pasta termica avulsa', 'geladeira', 'bolsa', 'termica para bebida', 'garrafa', 'praia', 'termico', 'caixa termica', 'litros', ' latas'],
    minPriceCents: 6000,
  },
  {
    id: 'monitor',
    name: 'Monitores',
    keywords: {
      shopee: ['monitor gamer 144hz', 'monitor 27 polegadas', 'monitor ips 24'],
      aliexpress: ['monitor gamer 165hz', 'monitor portatil'],
    },
    require: ['monitor'],
    forbid: [...ACCESSORY, 'suporte articulado', 'braco', 'cabo', 'monitor cardiaco', 'monitor de pressao', 'baba eletronica', 'monitor de bebe', 'smartwatch'],
    minPriceCents: 40000,
  },
  {
    id: 'mouse',
    name: 'Mouses',
    keywords: {
      shopee: ['mouse gamer sem fio', 'mouse logitech', 'mouse gamer rgb'],
      aliexpress: ['mouse gamer wireless', 'mouse sem fio'],
    },
    require: ['mouse'],
    forbid: [...ACCESSORY, 'mousepad', 'mouse pad', 'grip tape', 'pezinho', 'feet', 'bungee'],
    minPriceCents: 3000,
  },
  {
    id: 'keyboard',
    name: 'Teclados',
    keywords: {
      shopee: ['teclado mecanico', 'teclado gamer', 'teclado sem fio'],
      aliexpress: ['teclado mecanico', 'teclado 75%'],
    },
    require: ['teclado', 'keyboard'],
    forbid: [...ACCESSORY, 'keycap avulsa', 'keycaps', 'switch avulso', 'apoio de pulso', 'teclado musical', 'piano', 'capa de silicone'],
    minPriceCents: 6000,
  },
  {
    id: 'headset',
    name: 'Headsets e fones',
    keywords: {
      shopee: ['headset gamer', 'fone bluetooth', 'fone de ouvido sem fio'],
      aliexpress: ['headset gamer', 'fone bluetooth tws'],
    },
    require: ['headset', 'fone', 'earbuds', 'headphone'],
    forbid: [...ACCESSORY, 'espuma', 'almofada', 'protetor', 'suporte de headset', 'cabo', 'case para fone', 'estojo'],
    minPriceCents: 5000,
  },
  {
    id: 'chair',
    name: 'Cadeiras',
    keywords: {
      shopee: ['cadeira gamer', 'cadeira de escritorio ergonomica'],
      aliexpress: ['cadeira gamer', 'cadeira ergonomica'],
    },
    require: ['cadeira'],
    forbid: [...ACCESSORY, 'rodizio', 'rodinha', 'capa para cadeira', 'almofada', 'pistao', 'tapete', 'infantil', 'praia', 'camping'],
    minPriceCents: 30000,
  },
  {
    id: 'notebook',
    name: 'Notebooks',
    keywords: {
      shopee: ['notebook gamer', 'notebook i5', 'notebook ryzen'],
      aliexpress: ['notebook i7', 'laptop gamer'],
    },
    require: ['notebook', 'laptop', 'macbook', 'chromebook', 'ultrabook'],
    forbid: [...ACCESSORY, 'mochila', 'bolsa', 'carregador', 'fonte para', 'bateria', 'tela para', 'teclado para', 'base para', 'base cooler', 'suporte', 'dobradica', 'carcaca'],
    minPriceCents: 150000,
  },
  {
    id: 'console',
    name: 'Consoles',
    keywords: {
      shopee: ['playstation 5', 'xbox series', 'nintendo switch'],
      aliexpress: ['console portatil', 'steam deck'],
    },
    require: ['playstation', 'ps5', 'xbox', 'nintendo switch', 'switch 2', 'steam deck', 'rog ally', 'legion go', 'console'],
    forbid: [...ACCESSORY, 'controle avulso', 'jogo', 'midia fisica', 'base de carregamento', 'grip', 'cabo', 'headset', 'cartao', 'gift card', 'volante', 'bolsa'],
    minPriceCents: 80000,
  },
  {
    id: 'tv',
    name: 'TVs',
    keywords: {
      shopee: ['smart tv 50 4k', 'smart tv 43', 'smart tv 55 qled'],
      aliexpress: ['smart tv 4k', 'smart tv android'],
    },
    require: ['smart tv', 'tv led', 'tv 4k', 'qled', 'oled', ' tv '],
    forbid: [...ACCESSORY, 'suporte de parede', 'suporte tv', 'controle remoto', 'tv box', 'antena', 'conversor', 'cabo', 'stick', 'chromecast', 'fire tv'],
    minPriceCents: 90000,
  },
  {
    id: 'phone',
    name: 'Celulares e tablets',
    keywords: {
      shopee: ['smartphone samsung galaxy', 'iphone', 'xiaomi redmi', 'tablet'],
      aliexpress: ['smartphone xiaomi', 'tablet android'],
    },
    require: ['smartphone', 'celular', 'iphone', 'galaxy', 'redmi', 'poco', 'motorola moto', 'moto g', 'tablet', 'ipad'],
    forbid: [...ACCESSORY, 'carregador avulso', 'cabo usb', 'fone de ouvido', 'tela lcd', 'tela display', 'display frontal', 'bateria', 'tampa traseira', 'smartwatch', 'relogio', 'caneta', 'teclado', 'tripe', 'anel', 'lente', 'gimbal', 'flip cover', 'carteira'],
    minPriceCents: 50000,
  },
];

export const CATEGORY_BY_ID: ReadonlyMap<string, WatchCategory> = new Map(WATCHLIST.map((c) => [c.id, c]));
