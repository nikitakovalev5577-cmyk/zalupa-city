/* Zalupa City — game logic: state, camera, input, UI, autosave, loop. */
'use strict';

(function () {
  const T = CONFIG.tileSize;
  const N = CONFIG.mapSize;
  const WORLD = N * T;
  const Sprites = window.Sprites;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const view = { w: 1, h: 1, dpr: 1 };
  const camera = { x: WORLD / 2, y: WORLD / 2, zoom: 1 };

  let state = {
    money: CONFIG.startMoney,
    tiles: new Array(N * N).fill(null),
  };
  let selected = null;       // building id | 'demolish' | null
  let hover = null;          // { gx, gy } for the mouse cursor
  let saveTimer = null;
  let savedTimer = null;
  let toastTimer = null;
  let lastTick = 0;

  const moneyEl = document.getElementById('money-value');
  const popEl = document.getElementById('pop-value');
  const saveEl = document.getElementById('save-status');
  const toastEl = document.getElementById('toast');
  const barEl = document.getElementById('build-bar');
  const hintEl = document.getElementById('build-hint');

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

  function population() {
    let p = 0;
    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      if (t && BUILDINGS[t]) p += BUILDINGS[t].pop;
    }
    return p;
  }

  function income() {
    let s = 0;
    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      if (t && BUILDINGS[t]) s += BUILDINGS[t].income;
    }
    return s;
  }

  function updateHUD() {
    moneyEl.textContent = state.money.toLocaleString('ru-RU');
    popEl.textContent = population().toLocaleString('ru-RU');
    const cards = barEl.querySelectorAll('.build-card');
    cards.forEach(function (card) {
      const id = card.dataset.tool;
      if (id === 'demolish') return;
      const b = BUILDINGS[id];
      if (b) card.classList.toggle('disabled', state.money < b.cost);
    });
  }

  function applySelection() {
    barEl.querySelectorAll('.build-card').forEach(function (c) {
      c.classList.toggle('selected', c.dataset.tool === selected);
    });
    canvas.style.cursor = selected ? 'crosshair' : 'grab';
    if (selected === 'demolish') hintEl.textContent = DEMOLISH_DESC;
    else if (selected && BUILDINGS[selected]) hintEl.textContent = BUILDINGS[selected].desc;
    else hintEl.textContent = DEFAULT_HINT;
  }

  function selectTool(id) {
    selected = selected === id ? null : id;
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
    }, 1500);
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
    updateHUD();
    scheduleSave();
  }

  function handleMapTap(sx, sy) {
    const p = screenToWorld(sx, sy);
    const gx = Math.floor(p.x / T);
    const gy = Math.floor(p.y / T);
    if (!inBounds(gx, gy)) return;

    if (!selected) {
      showToast(DEFAULT_HINT);
      return;
    }

    const cell = idx(gx, gy);
    const current = state.tiles[cell];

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
    showToast('Построено: ' + b.name + ' (-' + b.cost + ')');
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
      clearTool();
    } else if (k === '0') {
      selectTool('demolish');
    } else if (k >= '1' && k <= String(BUILD_ORDER.length)) {
      selectTool(BUILD_ORDER[Number(k) - 1]);
    } else if (k === '+' || k === '=') {
      setZoomAt(view.w / 2, view.h / 2, camera.zoom * 1.25);
    } else if (k === '-' || k === '_') {
      setZoomAt(view.w / 2, view.h / 2, camera.zoom / 1.25);
    }
  });

  /* ---------------- build panel ---------------- */

  function addCard(id, name, sub, sprite, price) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'build-card';
    card.dataset.tool = id;

    const thumb = document.createElement('canvas');
    thumb.className = 'build-thumb';
    thumb.width = 32;
    thumb.height = 32;
    const tc = thumb.getContext('2d');
    tc.imageSmoothingEnabled = false;
    if (sprite) tc.drawImage(sprite, 0, 0);
    card.appendChild(thumb);

    const label = document.createElement('span');
    label.className = 'build-name';
    label.textContent = name;
    card.appendChild(label);

    const cost = document.createElement('span');
    cost.className = 'build-cost';
    if (price != null) {
      const ic = document.createElement('canvas');
      ic.className = 'cost-icon';
      ic.width = 16;
      ic.height = 16;
      const icc = ic.getContext('2d');
      icc.imageSmoothingEnabled = false;
      icc.drawImage(Sprites.icons.money, 0, 0);
      cost.appendChild(ic);
      const p = document.createElement('span');
      p.textContent = String(price);
      cost.appendChild(p);
    } else {
      cost.textContent = sub;
    }
    card.appendChild(cost);

    card.addEventListener('click', function () {
      selectTool(id);
    });

    barEl.appendChild(card);
  }

  function buildCards() {
    BUILD_ORDER.forEach(function (id) {
      const b = BUILDINGS[id];
      const sprite = id === 'road' ? Sprites.icons.road : Sprites.buildings[id];
      addCard(id, b.name, '', sprite, b.cost);
    });
    addCard('demolish', 'Снести', '50%', Sprites.icons.bulldozer, null);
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
      version: 1,
      money: state.money,
      tiles: state.tiles,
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

  /* ---------------- main loop ---------------- */

  function loop(now) {
    if (now - lastTick >= CONFIG.incomeIntervalMs) {
      const inc = income();
      if (inc > 0) {
        state.money += inc;
        updateHUD();
        scheduleSave();
      }
      lastTick = now;
    }
    GameRenderer.draw(ctx, view, state, camera, hover, selected, now);
    requestAnimationFrame(loop);
  }

  /* ---------------- init ---------------- */

  async function init() {
    drawIcon('icon-money', Sprites.icons.money);
    drawIcon('icon-pop', Sprites.icons.person);
    buildCards();

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () {
      setTimeout(resize, 150);
    });
    fitCamera();

    const saved = await GameStorage.load();
    if (
      saved &&
      saved.version === 1 &&
      Array.isArray(saved.tiles) &&
      saved.tiles.length === N * N &&
      Number.isFinite(saved.money)
    ) {
      state.money = Math.max(0, Math.floor(saved.money));
      state.tiles = saved.tiles.map(function (t) {
        return t && BUILDINGS[t] ? t : null;
      });
    }

    updateHUD();
    applySelection();
    lastTick = performance.now();
    requestAnimationFrame(loop);
  }

  init();
})();
