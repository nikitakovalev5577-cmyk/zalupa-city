/* Zalupa City — living city simulation: pedestrians and traffic.
 * Visual only: the module reads the city state and stats, and never changes them.
 * All motion is computed locally in the browser with requestAnimationFrame,
 * positions are not saved, settings live in their own localStorage key.
 */
'use strict';

window.LifeSim = (function () {
  const T = CONFIG.tileSize;
  const N = CONFIG.mapSize;
  const P = CONFIG.plotSize;
  const PN = Math.max(1, Math.round(N / P));
  const LV = N * N;
  const Sprites = window.Sprites;

  // Directions: 0 = east, 1 = west, 2 = south, 3 = north.
  const DX = [1, -1, 0, 0];
  const DY = [0, 0, 1, -1];
  const OPP = [1, 0, 3, 2];
  const RIGHT = [2, 3, 1, 0];        // right turn for each direction
  const SPRITE_DIR = [0, 2, 1, 3];   // car sprite views: 0 E, 1 S, 2 W, 3 N
  const LANE = LIFE.carLaneOffset;
  // Lane offset from the road center line (right-hand traffic).
  const OFFX = [0, 0, -LANE, LANE];
  const OFFY = [LANE, -LANE, 0, 0];

  /* ---------------- settings and performance mode ---------------- */

  const settings = { peds: true, cars: true, density: 'normal', auto: true };
  let liteDevice = false;
  let perfScale = 1;
  let fpsFrames = 0;
  let fpsTime = 0;
  let fpsGood = 0;
  let hidden = false;
  let lastNow = 0;
  let acc = 0;

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(LIFE.settingsKey);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.peds === 'boolean') settings.peds = s.peds;
      if (typeof s.cars === 'boolean') settings.cars = s.cars;
      if (typeof s.auto === 'boolean') settings.auto = s.auto;
      if (s.density && LIFE.density[s.density] != null) settings.density = s.density;
    } catch (err) {
      // broken or blocked settings storage: use the defaults
    }
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(LIFE.settingsKey, JSON.stringify(settings));
    } catch (err) {
      // settings just stay for this session
    }
  }

  function detectLiteDevice() {
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
      if (window.screen && Math.min(window.screen.width, window.screen.height) <= LIFE.liteMaxSide) return true;
      if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) return true;
    } catch (err) {
      // ignore
    }
    return false;
  }

  function isLite() {
    return settings.auto && liteDevice;
  }

  function densityMul() {
    return LIFE.density[settings.density] || 1;
  }

  function getSettings() {
    return { peds: settings.peds, cars: settings.cars, density: settings.density, auto: settings.auto };
  }

  function setSetting(key, value) {
    if (key === 'peds' || key === 'cars' || key === 'auto') {
      settings[key] = !!value;
    } else if (key === 'density') {
      if (LIFE.density[value] == null) return;
      settings.density = value;
    } else {
      return;
    }
    if (key === 'auto' && !settings.auto) {
      perfScale = 1;
      fpsFrames = 0;
      fpsTime = 0;
      fpsGood = 0;
    }
    if (key === 'peds' && !settings.peds) walkers.length = 0;
    if (key === 'cars' && !settings.cars) clearCars();
    saveSettings();
  }

  /* ---------------- helpers ---------------- */

  function rnd(a, b) {
    return a + Math.random() * (b - a);
  }

  function cellCX(cell) {
    return (cell % N) * T + T / 2;
  }

  function cellCY(cell) {
    return Math.floor(cell / N) * T + T / 2;
  }

  function isOwned(city, gx, gy) {
    return !!city.owned && city.owned[Math.floor(gy / P) * PN + Math.floor(gx / P)] === 1;
  }

  /* ---------------- city model (rebuilt on every city change) ---------------- */

  const walk = new Uint8Array(LV);   // 1 = pedestrians may walk here (open grass, road, park)
  const road = new Uint8Array(LV);   // 1 = road cell
  let rev = 0;                       // city revision: paths are rebuilt when it changes
  let homes = [];                    // { cell, doors: [cell], cap }
  let homeMap = new Map();
  let spots = [];                    // trip destinations { cell, kind, weight, doors }
  let spotTotal = 0;
  let roadCells = [];                // road cells that have at least one road neighbour
  let walkCells = [];                // all walkable cells (for small detours)
  let sumHomeCaps = 0;
  let lastStats = { pop: 0, employed: 0 };

  function neighboursWalk(gx, gy) {
    const out = [];
    // House doors look south, so the south cell goes first.
    const order = [2, 0, 1, 3];
    for (let k = 0; k < 4; k++) {
      const d = order[k];
      const nx = gx + DX[d];
      const ny = gy + DY[d];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const ni = ny * N + nx;
      if (walk[ni]) out.push(ni);
    }
    return out;
  }

  function sync(city, stats) {
    lastStats = { pop: stats ? stats.pop : 0, employed: stats ? stats.employed : 0 };
    const tiles = city.tiles;
    walk.fill(0);
    road.fill(0);
    walkCells = [];
    roadCells = [];

    for (let i = 0; i < LV; i++) {
      const gx = i % N;
      const gy = (i - gx) / N;
      if (!isOwned(city, gx, gy)) continue;
      const t = tiles[i];
      if (t === 'road') {
        road[i] = 1;
        walk[i] = 1;
      } else if (!t || t === 'park') {
        walk[i] = 1;
      }
    }

    for (let i = 0; i < LV; i++) {
      if (!walk[i]) continue;
      walkCells.push(i);
      if (!road[i]) continue;
      const gx = i % N;
      const gy = (i - gx) / N;
      for (let d = 0; d < 4; d++) {
        const nx = gx + DX[d];
        const ny = gy + DY[d];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        if (road[ny * N + nx]) { roadCells.push(i); break; }
      }
    }

    // Homes and destinations come from the existing buildings and the economy stats.
    const perCell = stats && stats.perCell ? stats.perCell : {};
    const newHomes = [];
    const newSpots = [];
    let caps = 0;
    for (let i = 0; i < LV; i++) {
      const t = tiles[i];
      if (!t) continue;
      const def = BUILDINGS[t];
      if (!def) continue;
      const gx = i % N;
      const gy = (i - gx) / N;

      if (t === 'house' || t === 'apartment') {
        const doors = neighboursWalk(gx, gy);
        if (!doors.length) continue;
        const cap = LIFE.pedHomeCap[t] || 0;
        newHomes.push({ cell: i, doors: doors, cap: cap });
        newSpots.push({ cell: i, kind: 'home', weight: 3, doors: doors });
        caps += cap;
      } else if (t === 'park') {
        newSpots.push({ cell: i, kind: 'park', weight: 2.5, doors: [i] });
      } else if (def.jobs > 0) {
        const doors = neighboursWalk(gx, gy);
        if (!doors.length) continue;
        const info = perCell[i];
        const staffed = info ? info.staffed : 0;
        // Workplaces with filled jobs attract more walkers.
        let weight = 1.6 + (staffed > 0 ? 2.4 : 0);
        if (t === 'shop' || t === 'cafe') weight += 0.8;
        newSpots.push({ cell: i, kind: t, weight: weight, doors: doors });
      }
    }

    homes = newHomes;
    homeMap = new Map();
    for (let i = 0; i < homes.length; i++) homeMap.set(homes[i].cell, homes[i]);
    spots = newSpots;
    spotTotal = 0;
    for (let i = 0; i < spots.length; i++) spotTotal += spots[i].weight;
    sumHomeCaps = caps;
    rev++;

    // Walkers whose home was demolished leave the simulation.
    for (let i = walkers.length - 1; i >= 0; i--) {
      if (!homeMap.has(walkers[i].homeCell)) walkers.splice(i, 1);
    }

    // Cars on a demolished road leave; the rest get a fresh cell lock table.
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i];
      if (c.delay > 0) {
        if (!roadCells.length) { killCar(c); cars.splice(i, 1); }
        continue;
      }
      if (!c.active) continue;
      if (!road[c.cell] || (c.next >= 0 && !road[c.next])) {
        killCar(c);
        cars.splice(i, 1);
      }
    }
    rebuildCarCells();
  }

  /* ---------------- path finding (walk grid, 4 directions) ---------------- */

  const bfsPrev = new Int32Array(LV);
  const bfsQueue = new Int32Array(LV);

  function findPath(from, to) {
    if (from === to) return [];
    if (from < 0 || to < 0 || !walk[from] || !walk[to]) return null;
    bfsPrev.fill(-1);
    let head = 0;
    let tail = 0;
    bfsQueue[tail++] = from;
    bfsPrev[from] = from;
    while (head < tail) {
      const c = bfsQueue[head++];
      if (c === to) break;
      const cx = c % N;
      const cy = (c - cx) / N;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d];
        const ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const ni = ny * N + nx;
        if (bfsPrev[ni] !== -1 || !walk[ni]) continue;
        bfsPrev[ni] = c;
        bfsQueue[tail++] = ni;
      }
    }
    if (bfsPrev[to] === -1) return null;
    const path = [];
    let cur = to;
    while (cur !== from) {
      path.push(cur);
      cur = bfsPrev[cur];
    }
    path.reverse();
    if (path.length > LIFE.maxPathCells) return null;
    return path;
  }

  /* ---------------- pedestrians ---------------- */

  const walkers = [];

  function targetPeds() {
    if (!settings.peds) return 0;
    const pop = lastStats.pop || 0;
    if (pop <= 0 || !homes.length) return 0;
    const liteNow = isLite();
    const capBase = liteNow ? LIFE.pedMaxLite : LIFE.pedMax;
    const liteFactor = liteNow ? LIFE.liteDensityFactor : 1;
    const dMul = densityMul();
    const dCap = dMul < 1 ? dMul : 1; // low density also lowers the limit
    const count = Math.round(pop * LIFE.pedsPerResident * dMul * perfScale * liteFactor);
    const cap = Math.min(Math.round(capBase * perfScale * dCap), sumHomeCaps);
    return Math.max(0, Math.min(cap, count));
  }

  function pickSpot() {
    if (!spots.length || spotTotal <= 0) return null;
    let r = Math.random() * spotTotal;
    for (let i = 0; i < spots.length; i++) {
      r -= spots[i].weight;
      if (r <= 0) return spots[i];
    }
    return spots[spots.length - 1];
  }

  function createWalker(home, delay) {
    const door = home.doors[(Math.random() * home.doors.length) | 0];
    const w = {
      homeCell: home.cell,
      look: (Math.random() * Sprites.people.length) | 0,
      speed: rnd(LIFE.pedSpeed[0], LIFE.pedSpeed[1]),
      jx: rnd(-2.2, 2.2),
      jy: rnd(-2.2, 2.2),
      cell: door,
      x: cellCX(door) + 0,
      y: cellCY(door) + 0,
      path: [],
      pi: 0,
      destCell: -1,
      viaCell: -1,
      stage: 'dest',
      state: 'wait',
      timerKind: 'new',
      timer: 0,
      delay: delay,
      walkT: Math.random() * 20,
      dir: 'down',
      flip: false,
      rev: rev,
      dead: false,
    };
    w.x += w.jx;
    w.y += w.jy;
    walkers.push(w);
    return w;
  }

  function ensureWalkers() {
    const target = targetPeds();
    while (walkers.length > target) walkers.pop();
    let need = target - walkers.length;
    if (need <= 0 || !homes.length) return;

    const used = new Map();
    for (let i = 0; i < walkers.length; i++) {
      const hc = walkers[i].homeCell;
      used.set(hc, (used.get(hc) || 0) + 1);
    }
    let totalFree = 0;
    for (let i = 0; i < homes.length; i++) {
      totalFree += Math.max(0, homes[i].cap - (used.get(homes[i].cell) || 0));
    }
    let guard = 0;
    while (need > 0 && totalFree > 0 && guard++ < 80) {
      let r = Math.random() * totalFree;
      let chosen = null;
      for (let i = 0; i < homes.length; i++) {
        const free = Math.max(0, homes[i].cap - (used.get(homes[i].cell) || 0));
        if (free <= 0) continue;
        r -= free;
        if (r <= 0) { chosen = homes[i]; break; }
      }
      if (!chosen) break;
      createWalker(chosen, rnd(LIFE.pedSpawnMs[0], LIFE.pedSpawnMs[1]) / 1000);
      used.set(chosen.cell, (used.get(chosen.cell) || 0) + 1);
      totalFree--;
      need--;
    }
  }

  function sendHome(w) {
    const home = homeMap.get(w.homeCell);
    if (!home) { w.dead = true; return; }
    const door = home.doors[(Math.random() * home.doors.length) | 0];
    w.jx = rnd(-2.2, 2.2);
    w.jy = rnd(-2.2, 2.2);
    w.cell = door;
    w.x = cellCX(door) + w.jx;
    w.y = cellCY(door) + w.jy;
    w.path = [];
    w.pi = 0;
    w.stage = 'dest';
    w.destCell = -1;
    w.viaCell = -1;
    w.state = 'wait';
    w.timerKind = 'new';
    w.delay = rnd(0.4, 1.4);
    w.dir = 'down';
    w.flip = false;
    w.rev = rev;
  }

  function beginTrip(w, from) {
    const ownHome = homeMap.get(w.homeCell);
    for (let attempt = 0; attempt < 5; attempt++) {
      const spot = pickSpot();
      if (!spot) break;
      if (spot.kind === 'home' && spot.cell === w.homeCell && ownHome &&
          ownHome.doors.indexOf(from) >= 0) {
        continue; // do not "visit" the home we just left
      }
      const door = spot.doors[(Math.random() * spot.doors.length) | 0];
      if (door === from) continue;
      const destPath = findPath(from, door);
      if (!destPath || !destPath.length) continue;

      w.destCell = door;
      w.stage = 'dest';
      w.viaCell = -1;
      w.path = destPath;

      // Sometimes take a small detour through another walkable cell.
      if (walkCells.length && Math.random() < LIFE.pedViaChance) {
        for (let k = 0; k < 2; k++) {
          const cand = walkCells[(Math.random() * walkCells.length) | 0];
          if (cand === from || cand === door) continue;
          const vp = findPath(from, cand);
          if (vp && vp.length >= LIFE.pedViaMin && vp.length <= LIFE.pedViaMax) {
            w.stage = 'via';
            w.viaCell = cand;
            w.path = vp;
            break;
          }
        }
      }
      w.pi = 0;
      w.rev = rev;
      w.state = 'walk';
      return true;
    }
    w.state = 'idle';
    w.timerKind = 'new';
    w.timer = 0.8 + Math.random() * 1.2;
    return false;
  }

  function goToDest(w) {
    if (w.destCell < 0 || !walk[w.destCell]) { beginTrip(w, w.cell); return; }
    if (w.cell === w.destCell) { onArrive(w); return; }
    const path = findPath(w.cell, w.destCell);
    if (!path || !path.length) { beginTrip(w, w.cell); return; }
    w.path = path;
    w.pi = 0;
    w.rev = rev;
    w.state = 'walk';
    w.stage = 'dest';
    w.viaCell = -1;
  }

  function onArrive(w) {
    if (w.stage === 'via') {
      w.stage = 'dest';
      w.timerKind = 'dest';
      w.timer = rnd(0.15, 0.75);
      w.state = 'visit';
      return;
    }
    w.stage = 'dest';
    w.timerKind = 'new';
    w.timer = rnd(LIFE.pedVisitMs[0], LIFE.pedVisitMs[1]) / 1000;
    w.state = 'visit';
    w.path = [];
    w.pi = 0;
  }

  // The city changed while the walker was on the way: rebuild the path.
  function replanWalker(w) {
    let from = w.cell;
    if (from < 0 || !walk[from]) {
      // The cell under the walker is gone (for example, a road was demolished).
      const nxt = w.pi < w.path.length ? w.path[w.pi] : -1;
      if (nxt >= 0 && walk[nxt]) {
        w.cell = nxt;
        w.x = cellCX(nxt) + w.jx;
        w.y = cellCY(nxt) + w.jy;
        w.pi++;
        from = nxt;
      } else {
        sendHome(w);
        return;
      }
    }
    w.rev = rev;
    let path = null;
    if (w.stage === 'via' && w.viaCell >= 0 && walk[w.viaCell]) {
      path = findPath(from, w.viaCell);
    }
    if (!path) {
      w.stage = 'dest';
      w.viaCell = -1;
      if (w.destCell >= 0 && walk[w.destCell]) path = findPath(from, w.destCell);
    }
    if (!path) {
      beginTrip(w, from);
      return;
    }
    if (!path.length) {
      w.path = [];
      w.pi = 0;
      onArrive(w);
      return;
    }
    w.path = path;
    w.pi = 0;
    w.state = 'walk';
  }

  function updateWalkers(dt) {
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (w.dead) continue;

      if (w.delay > 0) {
        w.delay -= dt;
        if (w.delay > 0) continue;
        if (w.cell < 0 || !walk[w.cell]) { sendHome(w); continue; }
        beginTrip(w, w.cell);
        continue;
      }

      if (w.state === 'visit' || w.state === 'idle') {
        if (w.cell < 0 || !walk[w.cell]) { sendHome(w); continue; }
        w.timer -= dt;
        if (w.timer > 0) continue;
        if (w.timerKind === 'dest') goToDest(w);
        else beginTrip(w, w.cell);
        continue;
      }

      if (w.state !== 'walk') continue;
      if (w.rev !== rev) {
        replanWalker(w);
        if (w.state !== 'walk' || w.dead) continue;
      }
      if (w.pi >= w.path.length) { onArrive(w); continue; }

      const target = w.path[w.pi];
      const tx = cellCX(target) + w.jx;
      const ty = cellCY(target) + w.jy;
      const dx = tx - w.x;
      const dy = ty - w.y;
      const dist = Math.hypot(dx, dy);
      const step = w.speed * dt;

      if (Math.abs(dx) >= Math.abs(dy)) {
        w.dir = 'side';
        w.flip = dx < 0;
      } else {
        w.dir = dy > 0 ? 'down' : 'up';
        w.flip = false;
      }

      if (dist <= step || dist < 0.001) {
        w.x = tx;
        w.y = ty;
        w.cell = target;
        w.pi++;
        w.walkT += dist;
        if (w.pi >= w.path.length) onArrive(w);
      } else {
        w.x += (dx / dist) * step;
        w.y += (dy / dist) * step;
        w.walkT += step;
      }
    }

    // drop walkers that lost their home
    for (let i = walkers.length - 1; i >= 0; i--) {
      if (walkers[i].dead) walkers.splice(i, 1);
    }
  }

  /* ---------------- cars ---------------- */

  const cars = [];
  const carById = new Map();
  const carAt = new Int16Array(LV); // car id for a cell that is occupied or reserved
  let nextCarId = 1;

  function killCar(c) {
    if (c.dead) return;
    c.dead = true;
    if (c.cell >= 0 && carAt[c.cell] === c.id) carAt[c.cell] = 0;
    if (c.next >= 0 && carAt[c.next] === c.id) carAt[c.next] = 0;
    carById.delete(c.id);
  }

  function clearCars() {
    for (let i = 0; i < cars.length; i++) killCar(cars[i]);
    cars.length = 0;
    carAt.fill(0);
  }

  function rebuildCarCells() {
    carAt.fill(0);
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.dead) continue;
      if (!c.active || c.delay > 0 || c.cell < 0) continue;
      carAt[c.cell] = c.id;
      if (c.next >= 0) carAt[c.next] = c.id;
    }
  }

  function targetCars() {
    if (!settings.cars) return 0;
    if (roadCells.length < 2) return 0;
    const pop = lastStats.pop || 0;
    if (pop < LIFE.carMinPop) return 0;
    const employed = lastStats.employed || 0;
    const liteNow = isLite();
    const capBase = liteNow ? LIFE.carMaxLite : LIFE.carMax;
    const dMul = densityMul();
    const dCap = dMul < 1 ? dMul : 1; // low density also lowers the limit
    const cap = Math.max(1, Math.min(
      Math.round(capBase * perfScale * dCap),
      Math.floor(roadCells.length / 2)
    ));
    const liteFactor = liteNow ? LIFE.liteDensityFactor : 1;
    let count = Math.round(
      (pop / LIFE.residentsPerCar + employed / LIFE.workersPerCar) * dMul * perfScale * liteFactor
    );
    if (count < 1) count = 1;
    return Math.min(cap, count);
  }

  function addCar(delay) {
    const c = {
      id: nextCarId++,
      cell: -1,
      next: -1,
      dirIn: 0,
      dirOut: 0,
      phase: 0,
      prog: 0,
      turnLen: 0,
      x: 0,
      y: 0,
      speed: rnd(LIFE.carSpeed[0], LIFE.carSpeed[1]),
      variant: (Math.random() * Sprites.cars.length) | 0,
      delay: delay,
      waitMs: 0,
      waiting: false,
      active: false,
      dead: false,
    };
    cars.push(c);
    carById.set(c.id, c);
    return c;
  }

  function ensureCars() {
    const target = targetCars();
    while (cars.length > target) {
      const c = cars.pop();
      killCar(c);
    }
    let need = target - cars.length;
    while (need-- > 0) {
      addCar(rnd(LIFE.carSpawnMs[0], LIFE.carSpawnMs[1]) / 1000);
    }
  }

  // Picks the next road cell at an intersection: straight is the most likely,
  // then a right turn, then a left turn. A dead end means a U-turn.
  function chooseNext(c) {
    const cx = c.cell % N;
    const cy = (c.cell - cx) / N;
    const back = c.dirIn >= 0 ? OPP[c.dirIn] : -1;
    const rightD = c.dirIn >= 0 ? RIGHT[c.dirIn] : -1;
    let total = 0;
    const opts = c.optBuf || (c.optBuf = []);
    const wts = c.wtBuf || (c.wtBuf = []);
    opts.length = 0;
    wts.length = 0;

    for (let d = 0; d < 4; d++) {
      if (d === back) continue;
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const ni = ny * N + nx;
      if (!road[ni]) continue;
      let wgt = 1;
      if (d === c.dirIn) wgt = 3.2;
      else if (d === rightD) wgt = 1.3;
      opts.push(ni);
      wts.push(wgt);
      total += wgt;
    }

    if (opts.length) {
      let r = Math.random() * total;
      let k = 0;
      for (; k < opts.length - 1; k++) {
        r -= wts[k];
        if (r <= 0) break;
      }
      c.next = opts[k];
      const diff = c.next - c.cell;
      c.dirOut = diff === 1 ? 0 : (diff === -1 ? 1 : (diff === N ? 2 : 3));
    } else if (back >= 0) {
      const bx = cx + DX[back];
      const by = cy + DY[back];
      if (bx < 0 || by < 0 || bx >= N || by >= N || !road[by * N + bx]) return false;
      c.next = by * N + bx;
      c.dirOut = back;
    } else {
      return false;
    }
    c.turnLen = Math.hypot(OFFX[c.dirIn] - OFFX[c.dirOut], OFFY[c.dirIn] - OFFY[c.dirOut]);
    return true;
  }

  function tryStartMove(c) {
    if (c.next < 0) return;
    if (carAt[c.next] === 0) {
      carAt[c.next] = c.id;
      c.phase = 1;
      c.prog = 0;
      c.waiting = false;
      c.waitMs = 0;
    } else {
      c.waiting = true;
      c.waitMs = 0;
    }
  }

  // The car sits in a cell: it turns to its exit lane, then drives to the next cell.
  function beginCell(c) {
    if (c.dead) return;
    if (!chooseNext(c)) { killCar(c); return; }
    c.phase = 0;
    c.prog = 0;
    c.waiting = false;
    c.waitMs = 0;
    if (c.turnLen > 0.01) {
      c.x = cellCX(c.cell) + OFFX[c.dirIn];
      c.y = cellCY(c.cell) + OFFY[c.dirIn];
    } else {
      c.x = cellCX(c.cell) + OFFX[c.dirOut];
      c.y = cellCY(c.cell) + OFFY[c.dirOut];
      tryStartMove(c);
    }
  }

  function placeCar(c) {
    if (!roadCells.length) return false;
    for (let attempt = 0; attempt < 24; attempt++) {
      const cell = roadCells[(Math.random() * roadCells.length) | 0];
      if (carAt[cell] !== 0) continue;
      const cx = cell % N;
      const cy = (cell - cx) / N;
      const dirs = c.dirBuf || (c.dirBuf = []);
      dirs.length = 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d];
        const ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        if (road[ny * N + nx]) dirs.push(d);
      }
      if (!dirs.length) continue;

      const d0 = dirs[(Math.random() * dirs.length) | 0];
      c.cell = cell;
      c.next = -1;
      c.dirIn = d0;
      c.dirOut = d0;
      c.phase = 0;
      c.prog = 0;
      c.turnLen = 0;
      c.waiting = false;
      c.waitMs = 0;
      c.active = true;
      c.delay = 0;
      c.x = cellCX(cell) + OFFX[d0];
      c.y = cellCY(cell) + OFFY[d0];
      carAt[cell] = c.id;
      beginCell(c);
      if (c.dead) return false;
      return true;
    }
    return false;
  }

  function arriveCar(c) {
    const old = c.cell;
    const came = c.dirOut;
    c.cell = c.next;
    c.next = -1;
    c.dirIn = came;
    // In a pass-by (two cars swap cells) the old cell already belongs to the other car.
    if (carAt[old] === c.id) carAt[old] = 0;
    carAt[c.cell] = c.id;
    c.x = cellCX(c.cell) + OFFX[c.dirIn];
    c.y = cellCY(c.cell) + OFFY[c.dirIn];
    c.waiting = false;
    c.waitMs = 0;
    beginCell(c);
  }

  function updateCars(dt) {
    const dtMs = dt * 1000;

    // 1) appearance and movement
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.dead) continue;
      if (c.delay > 0) {
        c.delay -= dt;
        if (c.delay > 0) continue;
        if (!placeCar(c)) c.delay = rnd(0.3, 0.9);
        continue;
      }
      if (!c.active) continue;

      if (c.waiting) {
        if (c.next >= 0 && carAt[c.next] === 0) tryStartMove(c);
        if (c.waiting) { c.waitMs += dtMs; continue; }
      }

      const len = c.phase === 0 ? c.turnLen : T;
      if (len <= 0.001) { tryStartMove(c); continue; }
      c.prog += (c.speed * dt) / len;

      if (c.prog >= 1) {
        c.prog = 1;
        if (c.phase === 0) {
          c.x = cellCX(c.cell) + OFFX[c.dirOut];
          c.y = cellCY(c.cell) + OFFY[c.dirOut];
          tryStartMove(c);
        } else {
          arriveCar(c);
        }
      } else if (c.phase === 0) {
        const ax = cellCX(c.cell) + OFFX[c.dirIn];
        const ay = cellCY(c.cell) + OFFY[c.dirIn];
        const bx = cellCX(c.cell) + OFFX[c.dirOut];
        const by = cellCY(c.cell) + OFFY[c.dirOut];
        c.x = ax + (bx - ax) * c.prog;
        c.y = ay + (by - ay) * c.prog;
      } else {
        const ax = cellCX(c.cell) + OFFX[c.dirOut];
        const ay = cellCY(c.cell) + OFFY[c.dirOut];
        const bx = cellCX(c.next) + OFFX[c.dirOut];
        const by = cellCY(c.next) + OFFY[c.dirOut];
        c.x = ax + (bx - ax) * c.prog;
        c.y = ay + (by - ay) * c.prog;
      }
    }

    // 2) deadlock handling
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.dead || !a.active || !a.waiting) continue;
      if (a.waitMs > LIFE.carMaxWaitMs) { killCar(a); continue; }
      const otherId = a.next >= 0 ? carAt[a.next] : 0;
      if (!otherId || otherId === a.id) continue;
      const b = carById.get(otherId);
      if (!b || b.dead || !b.waiting || b.next !== a.cell) continue;
      if (b.dirOut !== OPP[a.dirOut]) continue;
      // Two cars face each other: both drive on into the opposite lane of the other cell.
      a.waiting = false;
      b.waiting = false;
      a.phase = 1;
      b.phase = 1;
      a.prog = 0;
      b.prog = 0;
      a.waitMs = 0;
      b.waitMs = 0;
      carAt[a.next] = a.id;
      carAt[b.next] = b.id;
    }

    // 3) remove dead cars
    for (let i = cars.length - 1; i >= 0; i--) {
      if (cars[i].dead) cars.splice(i, 1);
    }
  }

  /* ---------------- frame update ---------------- */

  function measureFrame(raw) {
    if (!settings.auto) {
      fpsFrames = 0;
      fpsTime = 0;
      fpsGood = 0;
      return;
    }
    fpsFrames++;
    fpsTime += raw;
    if (fpsTime < LIFE.perfWindowMs / 1000) return;
    const f = fpsFrames / fpsTime;
    fpsFrames = 0;
    fpsTime = 0;
    if (f < LIFE.degradeMinFps && perfScale > LIFE.minPerfScale) {
      perfScale = Math.max(LIFE.minPerfScale, Math.round((perfScale - 0.2) * 100) / 100);
      fpsGood = 0;
    } else if (f > LIFE.recoverMinFps && perfScale < 1) {
      fpsGood++;
      if (fpsGood >= LIFE.perfRecoverWindows) {
        perfScale = Math.min(1, Math.round((perfScale + 0.2) * 100) / 100);
        fpsGood = 0;
      }
    } else {
      fpsGood = 0;
    }
  }

  function frame(now) {
    if (hidden) { lastNow = 0; acc = 0; return; }
    if (!lastNow) { lastNow = now; acc = 0; return; }
    const raw = (now - lastNow) / 1000;
    lastNow = now;
    if (raw <= 0) return;
    // A long gap means the tab was hidden or the frame stalled: never catch up.
    if (raw > 0.25) { acc = 0; return; }
    measureFrame(raw);

    const lite = isLite();
    acc += raw;
    if (lite && acc < 1 / LIFE.liteUpdateHz) return;
    const dt = lite ? Math.min(0.12, acc) : Math.min(0.1, raw);
    acc = 0;

    ensureWalkers();
    ensureCars();
    updateWalkers(dt);
    updateCars(dt);
  }

  /* ---------------- drawing ---------------- */

  function draw(ctx, time, view) {
    const minX = view.minX - 20;
    const maxX = view.maxX + 20;
    const minY = view.minY - 20;
    const maxY = view.maxY + 20;

    // cars first: pedestrians walk over the road
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.dead || c.delay > 0 || c.cell < 0) continue;
      if (c.x < minX || c.x > maxX || c.y < minY || c.y > maxY) continue;
      const spr = Sprites.cars[c.variant].dirs[SPRITE_DIR[c.dirOut]];
      ctx.drawImage(spr, Math.round(c.x) - 8, Math.round(c.y) - 8);
    }

    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (w.dead || w.delay > 0 || w.cell < 0) continue;
      if (w.x < minX || w.x > maxX || w.y < minY || w.y > maxY) continue;
      const sheet = Sprites.people[w.look];
      const viewName = w.dir === 'side' ? (w.flip ? 'sideL' : 'side') : w.dir;
      const frameIdx = w.state === 'walk' ? (Math.floor(w.walkT / 7) & 1) : 0;
      ctx.drawImage(sheet[viewName][frameIdx], Math.round(w.x) - 6, Math.round(w.y) - 12);
    }
  }

  /* ---------------- status for the settings panel ---------------- */

  function getStatus() {
    let peds = 0;
    for (let i = 0; i < walkers.length; i++) {
      if (!walkers[i].dead && walkers[i].delay <= 0) peds++;
    }
    let carCount = 0;
    for (let i = 0; i < cars.length; i++) {
      if (!cars[i].dead && cars[i].active && cars[i].delay <= 0) carCount++;
    }
    const lite = isLite();
    return {
      peds: peds,
      cars: carCount,
      targetPeds: targetPeds(),
      targetCars: targetCars(),
      lite: lite,
      liteDevice: liteDevice,
      perfScale: perfScale,
      pop: lastStats.pop,
      employed: lastStats.employed,
      homes: homes.length,
      roadCells: roadCells.length,
      settings: getSettings(),
    };
  }

  // Small read-only snapshot of moving objects (used by tests and diagnostics).
  function sample() {
    const w = [];
    for (let i = 0; i < walkers.length; i++) {
      const a = walkers[i];
      if (a.dead || a.delay > 0) continue;
      w.push({ x: Math.round(a.x), y: Math.round(a.y), cell: a.cell, state: a.state, home: a.homeCell, dir: a.dir });
    }
    const c = [];
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (a.dead || a.delay > 0 || !a.active) continue;
      c.push({
        x: Math.round(a.x), y: Math.round(a.y), cell: a.cell, next: a.next,
        dirOut: a.dirOut, phase: a.phase, waiting: a.waiting, variant: a.variant, id: a.id,
      });
    }
    return { walkers: w, cars: c, rev: rev };
  }

  /* ---------------- init ---------------- */

  function init() {
    loadSettings();
    liteDevice = detectLiteDevice();
    document.addEventListener('visibilitychange', function () {
      hidden = !!document.hidden;
      lastNow = 0;
      acc = 0;
    });
  }

  return {
    init: init,
    sync: sync,
    frame: frame,
    draw: draw,
    getSettings: getSettings,
    setSetting: setSetting,
    getStatus: getStatus,
    sample: sample,
  };
})();
