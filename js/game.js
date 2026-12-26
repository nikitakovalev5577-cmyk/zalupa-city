/* Zalupa City — game logic: state, camera, input, UI, economy, autosave, loop. */
'use strict';

(function () {
  const T = CONFIG.tileSize;
  const N = CONFIG.mapSize;
  const WORLD = N * T;
  const Sprites = window.Sprites;
  const SYNERGY_KEYS = Object.keys(SYNERGY);
  const P = CONFIG.plotSize;                 // cells per side of one land plot
  const PN = Math.max(1, Math.round(N / P)); // plots per side of the map

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const view = { w: 1, h: 1, dpr: 1 };
  const camera = { x: WORLD / 2, y: WORLD / 2, zoom: 1 };

  let state = {
    money: CONFIG.startMoney,
    tiles: new Array(N * N).fill(null),
    owned: defaultOwned(),
  };
  let stats = { income: 0, upkeep: 0, pop: 0, jobs: 0, employed: 0, unemployed: 0, net: 0, perCell: {}, byType: {} };
  let level = 1;             // current city level (1..CITY_LEVELS.length)
  let xp = 0;                // total city XP
  let xpCells = [];          // cells that already gave XP for a building
  let needsLevelRestore = false; // old save: restore the level after stats are known
  const levelQueue = [];     // level-up notifications waiting to be shown
  let selected = null;       // building id | 'demolish' | null
  let activeCategory = CATEGORIES[0].id;
  let hover = null;          // { gx, gy } for the mouse cursor
  let saveTimer = null;
  let savedTimer = null;
  let toastTimer = null;
  let lastTick = 0;
  let brokeWarned = false;

  const moneyEl = document.getElementById('money-value');
  const popEl = document.getElementById('pop-value');
  const incomeEl = document.getElementById('income-value');
  const saveEl = document.getElementById('save-status');
  const toastEl = document.getElementById('toast');
  const barEl = document.getElementById('build-bar');
  const tabsEl = document.getElementById('build-tabs');
  const hintEl = document.getElementById('build-hint');
  const expandInfoEl = document.getElementById('expand-info');
  const landOwnedEl = document.getElementById('land-owned');
  const landTotalEl = document.getElementById('land-total');
  const landNextEl = document.getElementById('land-next');
  const gameRootEl = document.getElementById('game-root');
  const levelNumEl = document.getElementById('level-num');
  const levelNameEl = document.getElementById('level-name');
  const xpFillEl = document.getElementById('xp-fill');
  const xpTextEl = document.getElementById('xp-text');
  const levelsModalEl = document.getElementById('levels-modal');
  const levelsListEl = document.getElementById('levels-list');
  const levelupEl = document.getElementById('levelup');
  const econModalEl = document.getElementById('econ-modal');
  const econBodyEl = document.getElementById('econ-body');
  const econAlertEl = document.getElementById('econ-alert');

  /* ---------------- helpers ---------------- */

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function idx(gx, gy) {
    return gy * N + gx;
  }

  function inBounds(gx, gy) {
    return gx >= 0 && gy >= 0 && gx < N && gy < N;
  }

  function cleanTile(t) {
    return t && BUILDINGS[t] ? t : null;
  }

  /* ---------------- territory ---------------- */

  // Starting territory: the central block of plots.
  function defaultOwned() {
    const arr = new Array(PN * PN).fill(0);
    const c = Math.floor(PN / 2);
    const r = Math.floor(CONFIG.landStartPlots / 2);
    for (let py = c - r; py <= c + r; py++) {
      for (let px = c - r; px <= c + r; px++) arr[py * PN + px] = 1;
    }
    return arr;
  }

  function plotOwned(px, py) {
    return px >= 0 && py >= 0 && px < PN && py < PN && state.owned[py * PN + px] === 1;
  }

  function cellOwned(gx, gy) {
    return plotOwned(Math.floor(gx / P), Math.floor(gy / P));
  }

  function ownedCount() {
    let c = 0;
    for (let i = 0; i < state.owned.length; i++) if (state.owned[i]) c++;
    return c;
  }

  // A locked plot can be bought only if it touches owned land by a side.
  function plotCanBuy(px, py) {
    if (px < 0 || py < 0 || px >= PN || py >= PN) return false;
    if (plotOwned(px, py)) return false;
    return plotOwned(px - 1, py) || plotOwned(px + 1, py) ||
      plotOwned(px, py - 1) || plotOwned(px, py + 1);
  }

  function nextPlotPrice() {
    return landPrice(ownedCount());
  }

  /* ---------------- city levels and XP ---------------- */

  function levelDef(n) {
    return CITY_LEVELS[clamp((n || level) - 1, 0, CITY_LEVELS.length - 1)];
  }

  function levelValues() {
    return { xp: xp, pop: stats.pop, plots: ownedCount() };
  }

  function buildingUnlocked(id) {
    const b = BUILDINGS[id];
    return !b || (b.level || 1) <= level;
  }

  // Each level has its own accent colours of the interface.
  function applyTheme() {
    const theme = levelDef().theme;
    gameRootEl.dataset.level = String(level);
    gameRootEl.style.setProperty('--lvl-accent', theme.accent);
    gameRootEl.style.setProperty('--lvl-accent2', theme.accent2);
    gameRootEl.style.setProperty('--lvl-glow', theme.glow);
  }

  // Advances the city level while every requirement of the next level is met.
  // grant = false restores the level of an old save: no rewards and no popup.
  function checkLevelUp(grant) {
    let raised = false;
    const vals = levelValues();
    while (level < CITY_LEVELS.length) {
      const next = CITY_LEVELS[level];
      if (!reqsMet(next.req, vals)) break;
      level = next.level;
      raised = true;
      if (grant && next.reward) {
        if (next.reward.money) state.money += next.reward.money;
        levelQueue.push(next);
      }
    }
    if (raised) {
      applyTheme();
      buildCards();
      if (!levelsModalEl.hidden) renderLevelsModal();
      if (grant) showNextLevelPopup();
    }
    return raised;
  }

  function rewardLines(reward) {
    const lines = [];
    if (reward && reward.money) {
      lines.push({ cls: 'reward-money', text: '+' + reward.money.toLocaleString('ru-RU') + ' монет' });
    }
    if (reward && reward.buildings && reward.buildings.length) {
      const names = reward.buildings.map(function (id) { return BUILDINGS[id] ? BUILDINGS[id].name : id; });
      lines.push({ cls: 'reward-unlock', text: 'Новые здания: ' + names.join(', ') });
    }
    return lines;
  }

  function spawnConfetti() {
    const box = document.getElementById('levelup-confetti');
    box.innerHTML = '';
    const theme = levelDef().theme;
    const colors = [theme.accent, theme.accent2, '#fff3c4', '#7fe08f', '#a9e8ff'];
    for (let i = 0; i < 26; i++) {
      const px = document.createElement('span');
      px.className = 'confetti-px';
      px.style.left = ((i * 37) % 100) + '%';
      px.style.background = colors[i % colors.length];
      px.style.width = (4 + (i % 3) * 2) + 'px';
      px.style.height = (4 + ((i + 1) % 3) * 2) + 'px';
      px.style.animationDelay = ((i % 7) * 0.09).toFixed(2) + 's';
      px.style.animationDuration = (1.3 + (i % 5) * 0.22).toFixed(2) + 's';
      box.appendChild(px);
    }
  }

  let popupTimer = null;

  function showNextLevelPopup() {
    if (!levelupEl.hidden) return; // the next popup opens when this one closes
    const def = levelQueue.shift();
    if (!def) return;
    document.getElementById('levelup-num').textContent = String(def.level);
    document.getElementById('levelup-name').textContent = def.name;
    const box = document.getElementById('levelup-rewards');
    box.innerHTML = '';
    const lines = rewardLines(def.reward);
    if (!lines.length) lines.push({ cls: '', text: def.desc || 'Город растёт!' });
    lines.forEach(function (line, i) {
      const el = document.createElement('div');
      el.className = 'reward-line ' + line.cls;
      el.textContent = line.text;
      el.style.animationDelay = (0.25 + i * 0.16).toFixed(2) + 's';
      box.appendChild(el);
    });
    spawnConfetti();
    levelupEl.hidden = false;
    clearTimeout(popupTimer);
    popupTimer = setTimeout(closeLevelPopup, 5200);
  }

  function closeLevelPopup() {
    if (levelupEl.hidden) return;
    clearTimeout(popupTimer);
    levelupEl.hidden = true;
    if (levelQueue.length) showNextLevelPopup();
  }

  function reqHtml(req, vals, forceOk) {
    return Object.keys(req).map(function (k) {
      const ok = forceOk || (vals[k] || 0) >= req[k];
      return '<span class="req-item ' + (ok ? 'ok' : 'no') + '">' + (ok ? '✓' : '✗') + ' ' +
        REQ_LABELS[k] + ': ' + req[k] + (REQ_UNITS[k] || '') + '</span>';
    }).join('');
  }

  function renderLevelsModal() {
    const vals = levelValues();
    let html = '';
    CITY_LEVELS.forEach(function (def) {
      const cls = def.level < level ? 'done' : (def.level === level ? 'current' : 'future');
      const stateText = def.level < level ? 'ПОЛУЧЕН' : (def.level === level ? 'ТЕКУЩИЙ' : 'ЗАКРЫТ');
      html += '<div class="level-row ' + cls + '" data-level="' + def.level + '">';
      html += '<div class="level-row-head"><span class="level-row-num">' + def.level + '</span>';
      html += '<span class="level-row-name">' + def.name + '</span>';
      html += '<span class="level-row-state">' + stateText + '</span></div>';
      html += '<div class="level-row-desc">' + def.desc + '</div>';
      if (def.req) {
        html += '<div class="level-line"><span class="lbl">Требования:</span> ' + reqHtml(def.req, vals, def.level < level) + '</div>';
      } else {
        html += '<div class="level-line"><span class="lbl">Старт игры</span></div>';
      }
      if (def.reward) {
        const parts = [];
        if (def.reward.money) parts.push('<span class="reward-line">+' + def.reward.money.toLocaleString('ru-RU') + ' монет</span>');
        const unlocked = (def.reward.buildings || []).map(function (id) { return BUILDINGS[id] ? BUILDINGS[id].name : id; });
        if (unlocked.length) parts.push('<span class="reward-unlock">здания: ' + unlocked.join(', ') + '</span>');
        html += '<div class="level-line"><span class="lbl">Награда:</span> ' + parts.join(' · ') + '</div>';
      }
      html += '</div>';
    });
    levelsListEl.innerHTML = html;
  }

  function openLevels() {
    closeEconomy();
    renderLevelsModal();
    levelsModalEl.hidden = false;
  }

  function closeLevels() {
    levelsModalEl.hidden = true;
  }

  function toggleLevels() {
    if (levelsModalEl.hidden) openLevels();
    else closeLevels();
  }

  /* ---------------- economy panel ---------------- */

  const econPrev = {};              // last values shown in the panel: bump on change
  const ECON_TICKS_PER_MIN = Math.max(1, Math.round(60000 / CONFIG.incomeIntervalMs));
  let econBreakSig = '';            // signature of the building breakdown

  function signed(n) {
    return (n > 0 ? '+' : (n < 0 ? '−' : '')) + Math.abs(n).toLocaleString('ru-RU');
  }

  // Restarts a CSS animation on an element (pixel pulse when a number changes).
  function bumpEl(el) {
    if (!el) return;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  // Floating "+N" / "−N" near the money counter on every income tick.
  function flashMoneyTick(delta) {
    const anchor = document.getElementById('stat-money');
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'money-float ' + (delta > 0 ? 'pos' : 'neg');
    el.textContent = signed(delta);
    el.style.left = (rect.left + rect.width / 2) + 'px';
    el.style.top = (rect.bottom + 3) + 'px';
    gameRootEl.appendChild(el);
    bumpEl(document.getElementById('stat-money'));
    const remove = function () { if (el.parentNode) el.remove(); };
    el.addEventListener('animationend', remove);
    setTimeout(remove, 1500);
  }

  function econTile(id, label, iconId, cls, sub) {
    return '<div class="econ-tile ' + cls + '" id="econ-tile-' + id + '">' +
      '<div class="econ-tile-top">' +
      '<canvas class="econ-icon" id="' + iconId + '" width="16" height="16"></canvas>' +
      '<span class="econ-tile-label">' + label + '</span></div>' +
      '<div class="econ-tile-val" id="econ-' + id + '">0</div>' +
      '<div class="econ-tile-sub" id="econ-' + id + '-sub">' + sub + '</div>' +
      '</div>';
  }

  function buildEconomyPanel() {
    econBodyEl.innerHTML =
      '<div class="econ-net" id="econ-net-card">' +
        '<div class="econ-net-label">ЧИСТАЯ ПРИБЫЛЬ</div>' +
        '<div class="econ-net-val" id="econ-net">0</div>' +
        '<div class="econ-net-sub" id="econ-net-sub">каждые 5 сек</div>' +
      '</div>' +
      '<div class="econ-grid">' +
        econTile('pop', 'Население', 'econ-icon-pop', 'blue', 'жителей') +
        econTile('employed', 'Работают', 'econ-icon-work', 'green', 'занято мест') +
        econTile('unemployed', 'Безработные', 'econ-icon-idle', 'red', 'без работы') +
        econTile('jobs', 'Рабочие места', 'econ-icon-jobs', 'gold', 'всего в городе') +
        econTile('income', 'Доход', 'econ-icon-income', 'green', 'каждые 5 сек') +
        econTile('upkeep', 'Расходы', 'econ-icon-upkeep', 'red', 'каждые 5 сек') +
      '</div>' +
      '<div class="econ-jobs">' +
        '<div class="econ-jobs-head"><span>Занятость</span><b id="econ-jobs-text">0 из 0</b></div>' +
        '<div class="econ-bar"><div id="econ-bar-fill"></div></div>' +
        '<div class="econ-note" id="econ-note"></div>' +
      '</div>' +
      '<div class="econ-section-title">ДОХОД ПО ЗДАНИЯМ</div>' +
      '<div id="econ-breakdown" class="econ-breakdown"></div>';
    const icons = {
      'econ-icon-pop': Sprites.icons.person,
      'econ-icon-work': Sprites.icons.person,
      'econ-icon-idle': Sprites.icons.person,
      'econ-icon-jobs': Sprites.icons.chart,
      'econ-icon-income': Sprites.icons.income,
      'econ-icon-upkeep': Sprites.icons.money,
    };
    Object.keys(icons).forEach(function (id) {
      const c = document.getElementById(id);
      if (!c) return;
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = false;
      x.clearRect(0, 0, c.width, c.height);
      x.drawImage(icons[id], 0, 0);
    });
    econPrev.ready = false;
    econBreakSig = '';
    const s = stats;
    const pct = s.jobs > 0 ? Math.min(100, Math.round(s.employed / s.jobs * 100)) : 0;
    const jobsText = 'Занято ' + s.employed.toLocaleString('ru-RU') + ' из ' + s.jobs.toLocaleString('ru-RU');
    document.getElementById('econ-jobs-text').textContent = jobsText;
    document.getElementById('econ-bar-fill').style.width = pct + '%';
  }

  function setEconVal(id, text, bump) {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.textContent === text) return;
    el.textContent = text;
    if (bump) bumpEl(el);
  }

  function renderEconBreakdown() {
    const box = document.getElementById('econ-breakdown');
    if (!box) return;
    const s = stats;
    const sig = JSON.stringify(s.byType);
    if (sig === econBreakSig) return;
    econBreakSig = sig;
    let html = '';
    let any = false;
    BUILD_ORDER.forEach(function (id) {
      const row = s.byType[id];
      const def = BUILDINGS[id];
      if (!row || !def) return;
      any = true;
      const net = row.income - row.upkeep;
      html += '<div class="econ-row">' +
        '<div class="econ-row-name">' + def.name + ' <span class="econ-row-count">×' + row.count + '</span></div>' +
        '<div class="econ-row-nums">' +
        (row.jobs ? '<span class="er er-jobs" title="Занято рабочих мест">работы ' + row.staffed + '/' + row.jobs + '</span>' : '') +
        (row.pop ? '<span class="er er-pop" title="Жители">+' + row.pop + ' чел.</span>' : '') +
        '<span class="er er-inc" title="Доход за 5 сек">' + signed(row.income) + ' дох.</span>' +
        (row.upkeep ? '<span class="er er-up" title="Содержание за 5 сек">−' + row.upkeep + ' расх.</span>' : '') +
        '<span class="er er-net ' + (net > 0 ? 'pos' : (net < 0 ? 'neg' : '')) + '" title="Итог за 5 сек">' + signed(net) + '</span>' +
        '</div></div>';
    });
    box.innerHTML = any ? html : '<div class="econ-empty">В городе пока нет зданий.</div>';
  }

  // Updates the economy panel. force = true redraws all values without animation.
  function updateEconomy(force) {
    if (econModalEl.hidden && !force) return;
    const s = stats;
    const first = !econPrev.ready;
    const bump = !first && !force;

    setEconVal('econ-net', signed(s.net), bump);
    const netCard = document.getElementById('econ-net-card');
    if (netCard) {
      netCard.classList.toggle('neg', s.net < 0);
      netCard.classList.toggle('pos', s.net > 0);
    }
    setEconVal('econ-net-sub', 'каждые 5 сек · ' + signed(s.net * ECON_TICKS_PER_MIN) + ' за минуту', false);

    setEconVal('econ-pop', s.pop.toLocaleString('ru-RU'), bump);
    setEconVal('econ-employed', s.employed.toLocaleString('ru-RU'), bump);
    setEconVal('econ-unemployed', s.unemployed.toLocaleString('ru-RU'), bump);
    setEconVal('econ-jobs', s.jobs.toLocaleString('ru-RU'), bump);
    setEconVal('econ-income', signed(s.income), bump);
    setEconVal('econ-upkeep', signed(-s.upkeep), bump);

    const idleTile = document.getElementById('econ-tile-unemployed');
    if (idleTile) {
      idleTile.classList.toggle('warn', s.unemployed > 0);
      idleTile.classList.toggle('ok', s.unemployed === 0);
    }

    const pct = s.jobs > 0 ? Math.min(100, Math.round(s.employed / s.jobs * 100)) : 0;
    const fill = document.getElementById('econ-bar-fill');
    if (fill) {
      fill.style.width = pct + '%';
      fill.classList.toggle('low', s.jobs > 0 && pct < 50);
    }
    const jobsText = 'Занято ' + s.employed.toLocaleString('ru-RU') + ' из ' + s.jobs.toLocaleString('ru-RU');
    setEconVal('econ-jobs-text', jobsText, false);
    let note;
    if (s.jobs <= 0) {
      note = 'Рабочих мест нет. Магазин, кафе, ферма и завод создают рабочие места и приносят доход.';
    } else if (s.unemployed > 0) {
      note = 'Безработных: ' + s.unemployed.toLocaleString('ru-RU') + '. Им не хватает рабочих мест: постройте больше магазинов, кафе, ферм, заводов или служб города.';
    } else if (s.jobs > s.pop) {
      note = 'Все жители работают. Свободных рабочих мест: ' + (s.jobs - s.pop).toLocaleString('ru-RU') + '.';
    } else {
      note = 'Все жители работают, лишних рабочих мест нет.';
    }
    setEconVal('econ-note', note, false);

    renderEconBreakdown();
    econPrev.ready = true;
  }

  function openEconomy() {
    closeLevels();
    buildEconomyPanel();
    econModalEl.hidden = false;
    updateEconomy(true);
  }

  function closeEconomy() {
    if (econModalEl) econModalEl.hidden = true;
  }

  function toggleEconomy() {
    if (econModalEl.hidden) openEconomy();
    else closeEconomy();
  }

  /* ---------------- economy ---------------- */

  // Is there a tile of the given building type within Chebyshev radius r?
  function nearHas(type, x, y, r) {
    const x0 = Math.max(0, x - r);
    const x1 = Math.min(N - 1, x + r);
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(N - 1, y + r);
    for (let yy = y0; yy <= y1; yy++) {
      const row = yy * N;
      for (let xx = x0; xx <= x1; xx++) {
        if (state.tiles[row + xx] === type) return true;
      }
    }
    return false;
  }

  function hasIncomeBonus(key, type, x, y) {
    const s = SYNERGY[key];
    return !!(s && s.incomeMult && s.targets.indexOf(type) >= 0 && nearHas(key, x, y, s.radius));
  }

  // Computes income, upkeep, population, jobs and per-cell details for the whole city.
  // Workplaces hire residents automatically: the best profit per job is hired first.
  // A workplace earns its income only for the filled job slots; housing tax income
  // is paid only for the employed share of residents. Unemployed residents bring nothing.
  function computeStats() {
    const list = [];
    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      if (!t || !BUILDINGS[t]) continue;
      const x = i % N;
      list.push({ i: i, x: x, y: (i - x) / N, t: t });
    }

    // pass 1: population (hospital boosts nearby housing)
    const popAt = new Array(state.tiles.length).fill(0);
    let pop = 0;
    for (let k = 0; k < list.length; k++) {
      const b = list[k];
      const def = BUILDINGS[b.t];
      let p = def.pop || 0;
      if (p && SYNERGY.hospital.targets.indexOf(b.t) >= 0 && nearHas('hospital', b.x, b.y, SYNERGY.hospital.radius)) {
        p = Math.round(p * SYNERGY.hospital.popMult);
      }
      b.pop = p;
      b.jobs = def.jobs || 0;
      if (p) popAt[b.i] = p;
      pop += p;
    }

    // pass 2: potential income of every building (synergy bonuses, cafe depends on nearby people)
    let jobsTotal = 0;
    const workplaces = [];
    for (let k = 0; k < list.length; k++) {
      const b = list[k];
      const def = BUILDINGS[b.t];
      let inc = def.income || 0;

      if (def.cafePop) {
        const cp = def.cafePop;
        let nearby = 0;
        const x0 = Math.max(0, b.x - cp.radius);
        const x1 = Math.min(N - 1, b.x + cp.radius);
        const y0 = Math.max(0, b.y - cp.radius);
        const y1 = Math.min(N - 1, b.y + cp.radius);
        for (let yy = y0; yy <= y1; yy++) {
          const row = yy * N;
          for (let xx = x0; xx <= x1; xx++) nearby += popAt[row + xx];
        }
        inc += Math.min(cp.max, Math.floor(nearby / cp.perPop));
      }

      for (let s = 0; s < SYNERGY_KEYS.length; s++) {
        const key = SYNERGY_KEYS[s];
        if (hasIncomeBonus(key, b.t, b.x, b.y)) inc *= SYNERGY[key].incomeMult;
      }

      b.pot = inc;
      b.staffed = 0;
      if (b.jobs > 0) {
        b.perJob = inc / b.jobs;
        jobsTotal += b.jobs;
        workplaces.push(b);
      }
    }

    // pass 3: residents take jobs. The best profit per job gets workers first;
    // service buildings (income 0) are staffed last.
    const employed = Math.min(pop, jobsTotal);
    let left = employed;
    workplaces.sort(function (a, b) {
      return (b.perJob - a.perJob) || (a.i - b.i);
    });
    for (let k = 0; k < workplaces.length && left > 0; k++) {
      const b = workplaces[k];
      b.staffed = Math.min(left, b.jobs);
      left -= b.staffed;
    }
    const taxRatio = CONFIG.housingTaxNeedsWorkers && pop > 0 ? employed / pop : 1;

    // pass 4: actual income, upkeep, totals and the breakdown by building type
    let income = 0;
    let upkeep = 0;
    const perCell = {};
    const byType = {};
    for (let k = 0; k < list.length; k++) {
      const b = list[k];
      const def = BUILDINGS[b.t];
      let inc;
      if (b.jobs > 0) inc = Math.round(b.pot * b.staffed / b.jobs);
      else inc = Math.round(b.pot * taxRatio);
      const up = def.upkeep || 0;
      income += inc;
      upkeep += up;
      perCell[b.i] = { income: inc, upkeep: up, pop: b.pop, jobs: b.jobs, staffed: b.staffed };
      let row = byType[b.t];
      if (!row) row = byType[b.t] = { count: 0, jobs: 0, staffed: 0, income: 0, upkeep: 0, pop: 0 };
      row.count++;
      row.jobs += b.jobs;
      row.staffed += b.staffed;
      row.income += inc;
      row.upkeep += up;
      row.pop += b.pop;
    }

    return {
      income: income, upkeep: upkeep, pop: pop,
      jobs: jobsTotal, employed: employed, unemployed: pop - employed,
      net: income - upkeep, perCell: perCell, byType: byType,
    };
  }

  function updateHUD() {
    moneyEl.textContent = state.money.toLocaleString('ru-RU');
    popEl.textContent = stats.pop.toLocaleString('ru-RU');
    popEl.parentNode.title = 'Население: ' + stats.pop + '. Работают: ' + stats.employed + ', безработные: ' + stats.unemployed;
    const netText = (stats.net > 0 ? '+' : '') + stats.net.toLocaleString('ru-RU');
    if (incomeEl.textContent !== netText) {
      incomeEl.textContent = netText;
      bumpEl(incomeEl);
      bumpEl(popEl);
    }
    incomeEl.classList.toggle('neg', stats.net < 0);
    incomeEl.classList.toggle('pos', stats.net > 0);
    if (econAlertEl) econAlertEl.hidden = stats.unemployed <= 0;
    updateEconomy(false);

    // city level and XP progress
    const lvl = levelDef();
    const nextDef = CITY_LEVELS[level] || null;
    if (levelNumEl) levelNumEl.textContent = String(lvl.level);
    if (levelNameEl) levelNameEl.textContent = lvl.name;
    let pct = 100;
    let xpLabel = xp.toLocaleString('ru-RU') + ' XP · максимум';
    if (nextDef && nextDef.req && Number.isFinite(nextDef.req.xp)) {
      const base = lvl.req && Number.isFinite(lvl.req.xp) ? lvl.req.xp : 0;
      const goal = nextDef.req.xp;
      pct = Math.round(clamp((xp - base) / Math.max(1, goal - base), 0, 1) * 100);
      xpLabel = xp.toLocaleString('ru-RU') + ' / ' + goal.toLocaleString('ru-RU') + ' XP';
    }
    if (xpFillEl) xpFillEl.style.width = pct + '%';
    if (xpTextEl) xpTextEl.textContent = xpLabel;

    // territory info in the panel
    const price = nextPlotPrice();
    if (landOwnedEl) landOwnedEl.textContent = String(ownedCount());
    if (landTotalEl) landTotalEl.textContent = String(PN * PN);
    if (landNextEl) landNextEl.textContent = String(price);
    if (expandInfoEl) expandInfoEl.classList.toggle('show', activeCategory === 'land');
    document.getElementById('game-root').classList.toggle('land-tab', activeCategory === 'land');

    const cards = barEl.querySelectorAll('.build-card');
    cards.forEach(function (card) {
      const id = card.dataset.tool;
      if (id === 'expand') {
        const num = card.querySelector('.cost-num');
        if (num) num.textContent = String(price);
        card.classList.toggle('disabled', state.money < price);
        return;
      }
      if (id === 'demolish') return;
      const b = BUILDINGS[id];
      if (b && !card.classList.contains('locked')) card.classList.toggle('disabled', state.money < b.cost);
    });
  }

  function applySelection() {
    barEl.querySelectorAll('.build-card').forEach(function (c) {
      c.classList.toggle('selected', c.dataset.tool === selected);
    });
    tabsEl.querySelectorAll('.build-tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.cat === activeCategory);
    });
    canvas.style.cursor = selected ? 'crosshair' : 'grab';
    if (selected === 'expand') hintEl.textContent = EXPAND_DESC;
    else if (selected === 'demolish') hintEl.textContent = DEMOLISH_DESC;
    else if (selected && BUILDINGS[selected]) hintEl.textContent = BUILDINGS[selected].desc;
    else if (activeCategory === 'land') hintEl.textContent = EARTH_HINT;
    else hintEl.textContent = DEFAULT_HINT;
  }

  function categoryOf(id) {
    for (let i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].buildings.indexOf(id) >= 0) return CATEGORIES[i].id;
    }
    return null;
  }

  function selectTool(id) {
    if (BUILDINGS[id] && !buildingUnlocked(id)) {
      const b = BUILDINGS[id];
      showToast(b.name + ' откроется на уровне ' + b.level + ' «' + levelDef(b.level).name + '»');
      return;
    }
    selected = selected === id ? null : id;
    if (selected) {
      const cat = categoryOf(selected);
      if (cat && cat !== activeCategory) {
        activeCategory = cat;
        buildCards();
        updateHUD();
      }
    }
    applySelection();
  }

  function clearTool() {
    selected = null;
    applySelection();
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, 1800);
  }

  function flashSaved() {
    saveEl.classList.add('show');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(function () {
      saveEl.classList.remove('show');
    }, 1400);
  }

  /* ---------------- camera ---------------- */

  function screenToWorld(sx, sy) {
    return {
      x: (sx - view.w / 2) / camera.zoom + camera.x,
      y: (sy - view.h / 2) / camera.zoom + camera.y,
    };
  }

  function getInsets() {
    const hud = document.getElementById('hud').getBoundingClientRect();
    const panel = document.getElementById('build-panel').getBoundingClientRect();
    return {
      top: Math.max(0, hud.bottom),
      bottom: Math.max(0, view.h - panel.top),
    };
  }

  function freeArea() {
    const ins = getInsets();
    return {
      w: Math.max(120, view.w - 16),
      h: Math.max(120, view.h - ins.top - ins.bottom - 16),
      top: ins.top,
      bottom: view.h - ins.bottom,
    };
  }

  function minZoom() {
    const area = freeArea();
    const fit = Math.min(area.w / WORLD, area.h / WORLD);
    return clamp(fit * 0.98, CONFIG.minZoom, 1);
  }

  function clampAxis(v, half) {
    // If the whole map fits, keep it fully visible but let it move.
    // Otherwise allow panning with a small margin past the map edge.
    const margin = 24;
    const fitLo = WORLD - half;
    const fitHi = half;
    if (fitLo <= fitHi) return clamp(v, fitLo, fitHi);
    return clamp(v, half - margin, WORLD - half + margin);
  }

  function clampCamera() {
    const halfW = view.w / (2 * camera.zoom);
    const halfH = view.h / (2 * camera.zoom);
    camera.x = clampAxis(camera.x, halfW);
    camera.y = clampAxis(camera.y, halfH);
  }

  function setZoomAt(sx, sy, newZoom) {
    const wp = screenToWorld(sx, sy);
    camera.zoom = clamp(newZoom, minZoom(), CONFIG.maxZoom);
    camera.x = wp.x - (sx - view.w / 2) / camera.zoom;
    camera.y = wp.y - (sy - view.h / 2) / camera.zoom;
    clampCamera();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    view.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr);
    view.w = Math.max(1, rect.width);
    view.h = Math.max(1, rect.height);
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
    camera.zoom = clamp(camera.zoom, minZoom(), CONFIG.maxZoom);
    clampCamera();
  }

  function fitCamera() {
    camera.zoom = minZoom();
    const area = freeArea();
    const freeCenterY = (area.top + area.bottom) / 2;
    camera.x = WORLD / 2;
    camera.y = WORLD / 2 + (view.h / 2 - freeCenterY) / camera.zoom;
    clampCamera();
  }

  function updateHover(cx, cy) {
    const p = screenToWorld(cx, cy);
    const gx = Math.floor(p.x / T);
    const gy = Math.floor(p.y / T);
    if (!inBounds(gx, gy)) {
      hover = null;
      return;
    }
    if (!hover || hover.gx !== gx || hover.gy !== gy) hover = { gx: gx, gy: gy };
  }

  /* ---------------- actions ---------------- */

  function changed() {
    stats = computeStats();
    GameRenderer.invalidate();
    checkLevelUp(true);
    updateHUD();
    scheduleSave();
  }

  function describeCell(cell, current) {
    const b = BUILDINGS[current];
    const info = stats.perCell[cell];
    if (!b || !info) return b ? b.name : '';
    let msg = b.name + ': +' + info.income + ' дохода';
    if (info.upkeep) msg += ', -' + info.upkeep + ' на содержание';
    if (info.jobs) msg += ', работ ' + info.staffed + '/' + info.jobs;
    if (info.pop) msg += ', жителей ' + info.pop;
    return msg + ' за 5 сек';
  }

  function handleMapTap(sx, sy) {
    const p = screenToWorld(sx, sy);
    const gx = Math.floor(p.x / T);
    const gy = Math.floor(p.y / T);
    if (!inBounds(gx, gy)) return;

    const cell = idx(gx, gy);
    const current = state.tiles[cell];
    const open = cellOwned(gx, gy);

    if (!selected) {
      if (!open) showToast('Закрытая территория. Откройте вкладку «Земля»');
      else if (current) showToast(describeCell(cell, current));
      else showToast(DEFAULT_HINT);
      return;
    }

    if (selected === 'expand') {
      const px = Math.floor(gx / P);
      const py = Math.floor(gy / P);
      if (plotOwned(px, py)) {
        GameRenderer.flash(px, py, false);
        showToast('Этот участок уже открыт');
        return;
      }
      if (!plotCanBuy(px, py)) {
        GameRenderer.flash(px, py, false);
        showToast('Участок не граничит с вашей территорией');
        return;
      }
      const price = nextPlotPrice();
      if (state.money < price) {
        GameRenderer.flash(px, py, false);
        showToast('Недостаточно денег: нужно ' + price);
        return;
      }
      state.owned[py * PN + px] = 1;
      state.money -= price;
      xp += CONFIG.landXp;
      GameRenderer.unlock(px, py);
      showToast('Участок открыт! (-' + price + ', +' + CONFIG.landXp + ' XP)');
      changed();
      return;
    }

    if (!open) {
      showToast('Закрытая территория: сначала купите участок');
      return;
    }

    if (selected === 'demolish') {
      if (!current) {
        showToast('Здесь нечего сносить');
        return;
      }
      const b = BUILDINGS[current];
      state.tiles[cell] = null;
      const refund = Math.floor(b.cost * CONFIG.refundRate);
      state.money += refund;
      showToast('Снесено: ' + b.name + ' (+' + refund + ')');
      changed();
      return;
    }

    const b = BUILDINGS[selected];
    if (!b) return;
    if (current) {
      showToast('Клетка занята');
      return;
    }
    if (state.money < b.cost) {
      showToast('Недостаточно денег');
      return;
    }
    state.tiles[cell] = selected;
    state.money -= b.cost;
    // XP for a new building only once per cell: rebuilding on the same cell gives no XP.
    let gain = 0;
    if (xpCells.indexOf(cell) < 0) {
      xpCells.push(cell);
      gain = b.xp || 0;
      xp += gain;
    }
    showToast('Построено: ' + b.name + ' (-' + b.cost + (gain ? ', +' + gain + ' XP' : '') + ')');
    changed();
  }

  /* ---------------- input ---------------- */

  const pointers = new Map();
  let drag = null;
  let pinch = null;

  function pointerDistance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      drag = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        camX: camera.x,
        camY: camera.y,
        moved: false,
      };
      if (e.pointerType === 'mouse') updateHover(e.clientX, e.clientY);
    } else if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      pinch = {
        dist: Math.max(1, pointerDistance(pts[0], pts[1])),
        mx: (pts[0].x + pts[1].x) / 2,
        my: (pts[0].y + pts[1].y) / 2,
      };
      if (drag) drag.moved = true;
      hover = null;
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointers.size === 2 && pinch) {
      const pts = Array.from(pointers.values());
      const dist = Math.max(1, pointerDistance(pts[0], pts[1]));
      const mx = (pts[0].x + pts[1].x) / 2;
      const my = (pts[0].y + pts[1].y) / 2;

      // pan with the midpoint
      camera.x -= (mx - pinch.mx) / camera.zoom;
      camera.y -= (my - pinch.my) / camera.zoom;

      // zoom with the distance ratio, anchored at the midpoint
      const factor = dist / pinch.dist;
      const wp = screenToWorld(mx, my);
      camera.zoom = clamp(camera.zoom * factor, minZoom(), CONFIG.maxZoom);
      camera.x = wp.x - (mx - view.w / 2) / camera.zoom;
      camera.y = wp.y - (my - view.h / 2) / camera.zoom;
      clampCamera();

      pinch = { dist: dist, mx: mx, my: my };
      return;
    }

    if (drag && pointers.has(e.pointerId) && e.pointerId === drag.id) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
      if (drag.moved) {
        camera.x = drag.camX - dx / camera.zoom;
        camera.y = drag.camY - dy / camera.zoom;
        clampCamera();
        hover = null;
      }
    }

    if (e.pointerType === 'mouse' && !(drag && drag.moved)) {
      updateHover(e.clientX, e.clientY);
    }
  });

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);

    if (pinch) {
      if (pointers.size < 2) {
        pinch = null;
        if (pointers.size === 1) {
          // continue panning with the finger that is still on the screen
          const rest = Array.from(pointers.entries())[0];
          drag = {
            id: rest[0],
            startX: rest[1].x,
            startY: rest[1].y,
            camX: camera.x,
            camY: camera.y,
            moved: true,
          };
        } else {
          drag = null;
        }
      }
      return;
    }

    if (drag && drag.id === e.pointerId) {
      const d = drag;
      drag = null;
      if (!d.moved && e.type === 'pointerup') {
        handleMapTap(e.clientX, e.clientY);
      }
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', function (e) {
    if (e.pointerType === 'mouse') hover = null;
  });

  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    const factor = Math.exp(-dy * 0.0015);
    setZoomAt(e.clientX, e.clientY, camera.zoom * factor);
  }, { passive: false });

  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });

  document.getElementById('zoom-in').addEventListener('click', function () {
    setZoomAt(view.w / 2, view.h / 2, camera.zoom * 1.25);
  });

  document.getElementById('zoom-out').addEventListener('click', function () {
    setZoomAt(view.w / 2, view.h / 2, camera.zoom / 1.25);
  });

  window.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;

    const pan = 260 / camera.zoom;
    const k = e.key;
    // While the level-up window is shown, only Escape works.
    if (!levelupEl.hidden) {
      if (k === 'Escape') closeLevelPopup();
      return;
    }
    let dx = 0;
    let dy = 0;

    if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ф' || k === 'Ф') dx -= pan;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'в' || k === 'В') dx += pan;
    else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'ц' || k === 'Ц') dy -= pan;
    else if (k === 'ArrowDown' || k === 's' || k === 'S' || k === 'ы' || k === 'Ы') dy += pan;

    if (dx !== 0 || dy !== 0) {
      e.preventDefault();
      camera.x += dx;
      camera.y += dy;
      clampCamera();
      return;
    }

    if (k === 'Escape') {
      if (!levelupEl.hidden) closeLevelPopup();
      else if (!levelsModalEl.hidden) closeLevels();
      else if (!econModalEl.hidden) closeEconomy();
      else clearTool();
    } else if (k === 'l' || k === 'L' || k === 'д' || k === 'Д') {
      toggleLevels();
    } else if (k === 'k' || k === 'K' || k === 'л' || k === 'Л') {
      toggleEconomy();
    } else if (k === 'e' || k === 'E' || k === 'у' || k === 'У') {
      selectTool('expand');
    } else if (k === '0') {
      selectTool('demolish');
    } else if (k >= '1' && k <= '9') {
      const id = BUILD_ORDER[Number(k) - 1];
      if (id) selectTool(id);
    } else if (k === '+' || k === '=') {
      setZoomAt(view.w / 2, view.h / 2, camera.zoom * 1.25);
    } else if (k === '-' || k === '_') {
      setZoomAt(view.w / 2, view.h / 2, camera.zoom / 1.25);
    }
  });

  /* ---------------- build panel ---------------- */

  function addCard(id, name, sub, sprite, price, lockLevel) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'build-card' + (lockLevel ? ' locked' : '');
    card.dataset.tool = id;
    if (lockLevel) card.dataset.lockLevel = String(lockLevel);

    const thumbWrap = document.createElement('span');
    thumbWrap.className = 'build-thumb-wrap';
    const thumb = document.createElement('canvas');
    thumb.className = 'build-thumb';
    thumb.width = 32;
    thumb.height = 32;
    const tc = thumb.getContext('2d');
    tc.imageSmoothingEnabled = false;
    if (sprite) tc.drawImage(sprite, 0, 0);
    thumbWrap.appendChild(thumb);
    if (lockLevel) {
      const lock = document.createElement('canvas');
      lock.className = 'lock-badge';
      lock.width = 16;
      lock.height = 16;
      const lc = lock.getContext('2d');
      lc.imageSmoothingEnabled = false;
      lc.drawImage(Sprites.icons.lock, 0, 0);
      thumbWrap.appendChild(lock);
    }
    card.appendChild(thumbWrap);

    const label = document.createElement('span');
    label.className = 'build-name';
    label.textContent = name;
    card.appendChild(label);

    const cost = document.createElement('span');
    cost.className = 'build-cost';
    if (lockLevel) {
      cost.textContent = 'Ур. ' + lockLevel;
    } else if (price != null) {
      const ic = document.createElement('canvas');
      ic.className = 'cost-icon';
      ic.width = 16;
      ic.height = 16;
      const icc = ic.getContext('2d');
      icc.imageSmoothingEnabled = false;
      icc.drawImage(Sprites.icons.money, 0, 0);
      cost.appendChild(ic);
      const p = document.createElement('span');
      p.className = 'cost-num';
      p.textContent = String(price);
      cost.appendChild(p);
    } else {
      cost.textContent = sub;
    }
    card.appendChild(cost);

    card.addEventListener('click', function () {
      if (lockLevel) {
        showToast(name + ' откроется на уровне ' + lockLevel + ' «' + levelDef(lockLevel).name + '»');
        return;
      }
      selectTool(id);
    });

    barEl.appendChild(card);
  }

  function buildTabs() {
    tabsEl.innerHTML = '';
    CATEGORIES.forEach(function (c) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'build-tab';
      tab.dataset.cat = c.id;
      tab.textContent = c.name;
      tab.addEventListener('click', function () {
        if (activeCategory === c.id) return;
        activeCategory = c.id;
        buildCards();
        updateHUD();
        applySelection();
      });
      tabsEl.appendChild(tab);
    });
  }

  function buildCards() {
    barEl.innerHTML = '';
    barEl.scrollLeft = 0;
    const cat = CATEGORIES.filter(function (c) { return c.id === activeCategory; })[0] || CATEGORIES[0];
    cat.buildings.forEach(function (id) {
      if (id === 'demolish') {
        addCard('demolish', 'Снести', '50%', Sprites.icons.bulldozer, null);
        return;
      }
      if (id === 'expand') {
        addCard('expand', 'Расширить территорию', '', Sprites.icons.land, nextPlotPrice());
        return;
      }
      const b = BUILDINGS[id];
      if (!b) return;
      const sprite = id === 'road' ? Sprites.icons.road : Sprites.buildings[id];
      const locked = !buildingUnlocked(id);
      addCard(id, b.name, '', sprite, b.cost, locked ? b.level : 0);
    });
  }

  function drawIcon(id, sprite) {
    const c = document.getElementById(id);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(sprite, 0, 0);
  }

  /* ---------------- saving ---------------- */

  async function saveNow() {
    const ok = await GameStorage.save({
      version: CONFIG.saveVersion,
      mapSize: N,
      money: state.money,
      tiles: state.tiles,
      owned: state.owned,
      level: level,
      xp: xp,
      xpCells: xpCells.slice(),
    });
    if (ok) flashSaved();
  }

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      saveNow();
    }, 250);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      saveNow();
    }
  });

  // Builds the owned-plot list for an old save that has no land data:
  // the starting block is open, and every plot with a building is open too,
  // so no existing city or building is ever lost.
  function ownedFromTiles() {
    const arr = defaultOwned();
    for (let i = 0; i < state.tiles.length; i++) {
      if (!state.tiles[i]) continue;
      const x = i % N;
      const y = (i - x) / N;
      arr[Math.floor(y / P) * PN + Math.floor(x / P)] = 1;
    }
    return arr;
  }

  function applyOwned(saved) {
    let arr = null;
    if (saved && Array.isArray(saved.owned) && saved.owned.length === PN * PN) {
      arr = saved.owned.map(function (v) { return v ? 1 : 0; });
    } else {
      arr = defaultOwned();
    }
    state.owned = arr;
    // Safety net: a plot that already holds a building is always open.
    for (let i = 0; i < state.tiles.length; i++) {
      if (!state.tiles[i]) continue;
      const x = i % N;
      const y = (i - x) / N;
      state.owned[Math.floor(y / P) * PN + Math.floor(x / P)] = 1;
    }
  }

  function xpFromCity() {
    let total = 0;
    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      if (t && BUILDINGS[t]) total += BUILDINGS[t].xp || 0;
    }
    const start = CONFIG.landStartPlots * CONFIG.landStartPlots;
    total += Math.max(0, ownedCount() - start) * CONFIG.landXp;
    return total;
  }

  function cellsWithBuildings() {
    const arr = [];
    for (let i = 0; i < state.tiles.length; i++) if (state.tiles[i]) arr.push(i);
    return arr;
  }

  // Restores level, XP and the list of cells that already gave build XP.
  // Saves v1-v3 get XP for the city that already exists, so nothing is lost;
  // their level is then restored without extra rewards (see init).
  function applyProgress(saved) {
    const isNew = saved && saved.version >= 4 && Number.isFinite(saved.xp) && Number.isFinite(saved.level);
    if (isNew) {
      xp = Math.max(0, Math.floor(saved.xp));
      level = clamp(Math.floor(saved.level), 1, CITY_LEVELS.length);
      const seen = {};
      xpCells = [];
      if (Array.isArray(saved.xpCells)) {
        for (let i = 0; i < saved.xpCells.length; i++) {
          const c = saved.xpCells[i];
          if (Number.isInteger(c) && c >= 0 && c < N * N && !seen[c]) {
            seen[c] = 1;
            xpCells.push(c);
          }
        }
      }
      return false;
    }
    xp = xpFromCity();
    level = 1;
    xpCells = cellsWithBuildings();
    return true;
  }

  function loadSave(saved) {
    if (!saved || !Number.isFinite(saved.money) || !Array.isArray(saved.tiles)) return false;

    const oldSize = CONFIG.legacyMapSize;
    if (saved.version === 1 && saved.tiles.length === oldSize * oldSize) {
      // Old 30x30 save: place the city in the middle of the new map.
      const merged = new Array(N * N).fill(null);
      const off = Math.floor((N - oldSize) / 2);
      for (let y = 0; y < oldSize; y++) {
        for (let x = 0; x < oldSize; x++) {
          merged[(y + off) * N + (x + off)] = cleanTile(saved.tiles[y * oldSize + x]);
        }
      }
      state.tiles = merged;
      state.money = Math.max(0, Math.floor(saved.money));
      applyOwned(saved);
      needsLevelRestore = applyProgress(saved);
      return true;
    }

    if (saved.tiles.length === N * N &&
        (saved.version === CONFIG.saveVersion || (saved.mapSize === N && Number.isFinite(saved.version)))) {
      state.tiles = saved.tiles.map(cleanTile);
      state.money = Math.max(0, Math.floor(saved.money));
      applyOwned(saved);
      needsLevelRestore = applyProgress(saved);
      return true;
    }
    return false;
  }

  /* ---------------- main loop ---------------- */

  function loop(now) {
    if (now - lastTick >= CONFIG.incomeIntervalMs) {
      lastTick = now;
      const net = stats.net;
      if (net !== 0) {
        const next = state.money + net;
        if (next < 0) {
          state.money = 0;
          if (!brokeWarned) {
            brokeWarned = true;
            showToast('Не хватает денег на содержание');
          }
        } else {
          state.money = next;
          brokeWarned = false;
        }
        flashMoneyTick(net);
        updateHUD();
        scheduleSave();
      }
    }
    GameRenderer.draw(ctx, view, state, camera, hover, selected, now);
    requestAnimationFrame(loop);
  }

  /* ---------------- init ---------------- */

  async function init() {
    drawIcon('icon-money', Sprites.icons.money);
    drawIcon('icon-pop', Sprites.icons.person);
    drawIcon('icon-income', Sprites.icons.income);
    drawIcon('icon-econ', Sprites.icons.chart);
    buildTabs();
    buildCards();

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () {
      setTimeout(resize, 150);
    });
    fitCamera();

    document.getElementById('levels-btn').addEventListener('click', openLevels);
    document.getElementById('level-badge').addEventListener('click', openLevels);
    document.getElementById('levels-close').addEventListener('click', closeLevels);
    levelsModalEl.addEventListener('click', function (e) {
      if (e.target === levelsModalEl) closeLevels();
    });
    document.getElementById('econ-btn').addEventListener('click', openEconomy);
    document.getElementById('econ-close').addEventListener('click', closeEconomy);
    econModalEl.addEventListener('click', function (e) {
      if (e.target === econModalEl) closeEconomy();
    });
    // The popup closes only by its button, Escape or the timer: a tap that caused
    // the level-up must not close it by accident.
    document.getElementById('levelup-ok').addEventListener('click', closeLevelPopup);

    const saved = await GameStorage.load();
    loadSave(saved);

    stats = computeStats();
    if (needsLevelRestore) {
      checkLevelUp(false);
      scheduleSave(); // store the migrated level and XP in the new save format
    }
    GameRenderer.invalidate();
    applyTheme();
    buildCards();
    updateHUD();
    applySelection();
    lastTick = performance.now();
    requestAnimationFrame(loop);
  }

  init();
})();
