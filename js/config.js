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
  saveVersion: 4,
  // Territory: the map is split into square land plots (plotSize x plotSize cells).
  plotSize: 4,
  landStartPlots: 3,
  landBasePrice: 120,
  landPriceStep: 60,
  // City progression: XP for a new land plot (each plot is bought only once).
  landXp: 15,
  // Labor economy: workplaces hire residents automatically. A workplace earns its
  // income only for the job slots that are filled; housing income (tax) is paid
  // only for the employed share of residents. Unemployed residents bring nothing.
  // Buildings with a higher profit per job get workers first.
  housingTaxNeedsWorkers: true,
};

// level: the city level that unlocks the building.
// xp: XP for building it on a cell for the first time (no XP for rebuild on the same cell).
const BUILDINGS = {
  house: { id: 'house', name: 'Жилой дом', cost: 150, income: 3, upkeep: 0, pop: 8, jobs: 0, level: 1, xp: 10, desc: 'Жилой дом: +8 жителей. До +3 дохода дают работающие жители' },
  apartment: { id: 'apartment', name: 'Многоэтажка', cost: 650, income: 11, upkeep: 5, pop: 40, jobs: 0, level: 4, xp: 35, desc: 'Многоэтажка: +40 жителей, до +11 дохода от работающих, -5 на содержание' },
  shop: { id: 'shop', name: 'Магазин', cost: 250, income: 14, upkeep: 2, pop: 0, jobs: 4, level: 2, xp: 15, desc: 'Магазин: 4 рабочих места, до +14 дохода, -2 на содержание' },
  cafe: { id: 'cafe', name: 'Кафе', cost: 340, income: 7, upkeep: 4, pop: 0, jobs: 3, level: 3, xp: 20, cafePop: { radius: 3, perPop: 10, max: 18 }, desc: 'Кафе: 3 рабочих места, до +7 дохода (+до 18 от жителей рядом), -4 на содержание' },
  farm: { id: 'farm', name: 'Ферма', cost: 220, income: 11, upkeep: 2, pop: 0, jobs: 4, level: 1, xp: 14, desc: 'Ферма: 4 рабочих места, до +11 дохода, -2 на содержание. Кафе рядом: +25% дохода' },
  factory: { id: 'factory', name: 'Завод', cost: 500, income: 30, upkeep: 6, pop: 0, jobs: 10, level: 4, xp: 30, desc: 'Завод: 10 рабочих мест, до +30 дохода, -6 на содержание' },
  school: { id: 'school', name: 'Школа', cost: 400, income: 0, upkeep: 6, pop: 0, jobs: 6, level: 3, xp: 25, desc: 'Школа: 6 рабочих мест, -6 на содержание. Жильё в радиусе 5 клеток: +25% дохода' },
  hospital: { id: 'hospital', name: 'Больница', cost: 550, income: 0, upkeep: 10, pop: 0, jobs: 8, level: 5, xp: 30, desc: 'Больница: 8 рабочих мест, -10 на содержание. Жильё рядом: +25% жителей' },
  park: { id: 'park', name: 'Парк', cost: 120, income: 0, upkeep: 2, pop: 0, jobs: 0, level: 2, xp: 8, desc: 'Парк: -2 на содержание. Жильё, магазин и кафе в радиусе 3 клеток: +20% дохода' },
  powerplant: { id: 'powerplant', name: 'Электро\u00adстанция', cost: 900, income: 0, upkeep: 22, pop: 0, jobs: 6, level: 6, xp: 45, desc: 'Электростанция: 6 рабочих мест, -22 на содержание. Магазин, кафе, ферма и завод рядом: +30% дохода' },
  tree: { id: 'tree', name: 'Дерево', cost: 30, income: 0, upkeep: 0, pop: 0, level: 1, xp: 2, desc: 'Дерево: украшает город' },
  road: { id: 'road', name: 'Дорога', cost: 10, income: 0, upkeep: 0, pop: 0, level: 1, xp: 1, desc: 'Дорога: соединяется с соседними дорогами' },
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

/* ---------------- City levels and XP ----------------
 * The goal is the total city XP. The progress bar of a level counts from its goal.
 * req: requirements to reach the level (all must be met at the same time).
 * reward: money and buildings granted when the level is reached.
 * theme: accent colours of the interface for this level.
 */
const CITY_LEVELS = [
  {
    level: 1, name: 'Посёлок',
    req: null, reward: null,
    theme: { accent: '#8fd16a', accent2: '#e3f7b5', glow: 'rgba(143, 209, 106, 0.45)' },
    desc: 'Небольшое поселение: жилые дома, фермы, дороги и деревья.',
  },
  {
    level: 2, name: 'Деревня',
    req: { xp: 60, pop: 10, plots: 9 },
    reward: { money: 250, buildings: ['shop', 'park'] },
    theme: { accent: '#f2c14e', accent2: '#ffe9a8', glow: 'rgba(242, 193, 78, 0.45)' },
    desc: 'Появляются магазин и парк.',
  },
  {
    level: 3, name: 'Маленький город',
    req: { xp: 180, pop: 10, plots: 11 },
    reward: { money: 600, buildings: ['cafe', 'school'] },
    theme: { accent: '#ff9d4d', accent2: '#ffd6a1', glow: 'rgba(255, 157, 77, 0.45)' },
    desc: 'Открываются кафе и школа.',
  },
  {
    level: 4, name: 'Город',
    req: { xp: 420, pop: 40, plots: 11 },
    reward: { money: 1200, buildings: ['apartment', 'factory'] },
    theme: { accent: '#5cc8ff', accent2: '#bdeaff', glow: 'rgba(92, 200, 255, 0.45)' },
    desc: 'Многоэтажки и заводы меняют облик города.',
  },
  {
    level: 5, name: 'Большой город',
    req: { xp: 800, pop: 40, plots: 21 },
    reward: { money: 2500, buildings: ['hospital'] },
    theme: { accent: '#b57cff', accent2: '#e3ccff', glow: 'rgba(181, 124, 255, 0.45)' },
    desc: 'Открывается больница: жильё рядом получает больше жителей.',
  },
  {
    level: 6, name: 'Мегаполис',
    req: { xp: 1400, pop: 120, plots: 21 },
    reward: { money: 5000, buildings: ['powerplant'] },
    theme: { accent: '#ff6f91', accent2: '#ffd36b', glow: 'rgba(255, 111, 145, 0.5)' },
    desc: 'Открывается электростанция. Город достиг максимального уровня.',
  },
];

const REQ_LABELS = {
  xp: 'Опыт города',
  pop: 'Жителей',
  plots: 'Открытых участков',
};

const REQ_UNITS = {
  xp: ' XP',
  pop: ' чел.',
  plots: ' уч.',
};

// Does the city meet every requirement of a level?
function reqsMet(req, values) {
  if (!req) return true;
  return Object.keys(req).every(function (k) {
    return (values[k] || 0) >= req[k];
  });
}

// Price of the next land plot. It grows with every bought plot.
function landPrice(ownedPlots) {
  const start = CONFIG.landStartPlots * CONFIG.landStartPlots;
  const bought = Math.max(0, ownedPlots - start);
  return Math.round((CONFIG.landBasePrice + CONFIG.landPriceStep * bought) / 10) * 10;
}
