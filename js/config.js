/* Zalupa City — game configuration.
 * All balance values and map settings live here.
 */
'use strict';

const CONFIG = {
  mapSize: 30,               // 30 x 30 tiles
  tileSize: 32,              // world pixels per tile
  startMoney: 800,
  minZoom: 0.3,
  maxZoom: 3.2,
  incomeIntervalMs: 5000,    // local income tick (demo economy, no server)
  refundRate: 0.5,           // refund when a building is demolished
  maxDpr: 2,
  saveKey: 'zalupa-city-save-v1',
};

const BUILDINGS = {
  house: {
    id: 'house',
    name: 'Жилой дом',
    cost: 150,
    income: 3,
    pop: 8,
    desc: 'Жилой дом: +8 населения, +3 дохода каждые 5 сек',
  },
  shop: {
    id: 'shop',
    name: 'Магазин',
    cost: 250,
    income: 14,
    pop: 0,
    desc: 'Магазин: +14 дохода каждые 5 сек',
  },
  factory: {
    id: 'factory',
    name: 'Завод',
    cost: 500,
    income: 30,
    pop: 0,
    desc: 'Завод: +30 дохода каждые 5 сек',
  },
  tree: {
    id: 'tree',
    name: 'Дерево',
    cost: 30,
    income: 0,
    pop: 0,
    desc: 'Дерево: украшает город',
  },
  road: {
    id: 'road',
    name: 'Дорога',
    cost: 10,
    income: 0,
    pop: 0,
    desc: 'Дорога: соединяется с соседними дорогами',
  },
};

const BUILD_ORDER = ['house', 'shop', 'factory', 'tree', 'road'];

const DEMOLISH_DESC = 'Снос: убирает постройку и возвращает 50% цены';
const DEFAULT_HINT = 'Выберите здание и нажмите на клетку';
