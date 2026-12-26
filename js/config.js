/* Zalupa City — game configuration.
 * All balance values and map settings live here.
 */
'use strict';

const CONFIG = {
  mapSize: 44,
  legacyMapSize: 30,
  tileSize: 32,
  startMoney: 800,
  minZoom: 0.2,
  maxZoom: 3.2,
  incomeIntervalMs: 5000,
  refundRate: 0.5,
  maxDpr: 2,
  saveKey: 'zalupa-city-save-v1',
  saveVersion: 3,
  // Territory: the map is split into square land plots (plotSize x plotSize cells).
  plotSize: 4,
  landStartPlots: 3,
  landBasePrice: 120,
  landPriceStep: 60,
};

const BUILDINGS = {
  house: { id: 'house', name: 'Жилой дом', cost: 150, income: 3, upkeep: 0, pop: 8, desc: 'Жилой дом: +8 населения, +3 дохода каждые 5 сек' },
  apartment: { id: 'apartment', name: 'Многоэтажка', cost: 650, income: 11, upkeep: 5, pop: 40, desc: 'Многоэтажка: +40 жителей, +11 дохода, -5 на содержание' },
  shop: { id: 'shop', name: 'Магазин', cost: 250, income: 14, upkeep: 0, pop: 0, desc: 'Магазин: +14 дохода каждые 5 сек' },
  cafe: { id: 'cafe', name: 'Кафе', cost: 340, income: 7, upkeep: 4, pop: 0, cafePop: { radius: 3, perPop: 10, max: 18 }, desc: 'Кафе: +7 дохода, +1 за каждые 10 жителей рядом (до +18), -4 на содержание' },
  farm: { id: 'farm', name: 'Ферма', cost: 220, income: 11, upkeep: 2, pop: 0, desc: 'Ферма: +11 дохода, -2 на содержание. Кафе в радиусе 4 клеток: +25% дохода' },
  factory: { id: 'factory', name: 'Завод', cost: 500, income: 30, upkeep: 0, pop: 0, desc: 'Завод: +30 дохода каждые 5 сек' },
  school: { id: 'school', name: 'Школа', cost: 400, income: 0, upkeep: 6, pop: 0, desc: 'Школа: -6 на содержание. Жильё в радиусе 5 клеток: +25% дохода' },
  hospital: { id: 'hospital', name: 'Больница', cost: 550, income: 0, upkeep: 10, pop: 0, desc: 'Больница: -10 на содержание. Жильё в радиусе 5 клеток: +25% жителей' },
  park: { id: 'park', name: 'Парк', cost: 120, income: 0, upkeep: 2, pop: 0, desc: 'Парк: -2 на содержание. Жильё, магазин и кафе в радиусе 3 клеток: +20% дохода' },
  powerplant: { id: 'powerplant', name: 'Электро\u00adстанция', cost: 900, income: 0, upkeep: 22, pop: 0, desc: 'Электростанция: -22 на содержание. Магазин, кафе, ферма и завод в радиусе 6 клеток: +30% дохода' },
  tree: { id: 'tree', name: 'Дерево', cost: 30, income: 0, upkeep: 0, pop: 0, desc: 'Дерево: украшает город' },
  road: { id: 'road', name: 'Дорога', cost: 10, income: 0, upkeep: 0, pop: 0, desc: 'Дорога: соединяется с соседними дорогами' },
};

const CATEGORIES = [
  { id: 'home', name: 'Жильё', buildings: ['house', 'apartment'] },
  { id: 'work', name: 'Работа', buildings: ['shop', 'cafe', 'farm', 'factory'] },
  { id: 'city', name: 'Город', buildings: ['school', 'hospital', 'park', 'powerplant'] },
  { id: 'infra', name: 'Инфра', buildings: ['road', 'tree', 'demolish'] },
  { id: 'land', name: 'Земля', buildings: ['expand'] },
];

const BUILD_ORDER = [
  'house', 'apartment', 'shop', 'cafe', 'farm', 'factory',
  'school', 'hospital', 'park', 'powerplant', 'tree', 'road',
];

const SYNERGY = {
  park: { radius: 3, targets: ['house', 'apartment', 'shop', 'cafe'], incomeMult: 1.2 },
  school: { radius: 5, targets: ['house', 'apartment'], incomeMult: 1.25 },
  farm: { radius: 4, targets: ['cafe'], incomeMult: 1.25 },
  powerplant: { radius: 6, targets: ['shop', 'cafe', 'farm', 'factory'], incomeMult: 1.3 },
  hospital: { radius: 5, targets: ['house', 'apartment'], popMult: 1.25 },
};

const DEMOLISH_DESC = 'Снос: убирает постройку и возвращает 50% цены';
const EXPAND_DESC = 'Нажмите на соседний закрытый участок';
const EARTH_HINT = 'Выберите «Расширить территорию» и нажмите на соседний участок';
const DEFAULT_HINT = 'Выберите здание и нажмите на клетку';

// Price of the next land plot. It grows with every bought plot.
function landPrice(ownedPlots) {
  const start = CONFIG.landStartPlots * CONFIG.landStartPlots;
  const bought = Math.max(0, ownedPlots - start);
  return Math.round((CONFIG.landBasePrice + CONFIG.landPriceStep * bought) / 10) * 10;
}
