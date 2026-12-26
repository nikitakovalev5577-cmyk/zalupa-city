/* Zalupa City — canvas renderer.
 * Draws the map, buildings, roads, territory plots, hover highlight and smoke.
 * Grass, roads, buildings and the locked-land overlay are painted once into an
 * off-screen cache canvas. Each frame then blits that cache and draws moving
 * effects (smoke, plot prices, highlights, unlock animation), which keeps the
 * big map fast on phones.
 */
'use strict';

window.GameRenderer = (function () {
  const T = CONFIG.tileSize;
  const N = CONFIG.mapSize;
  const WORLD = N * T;
  const P = CONFIG.plotSize;
  const PN = Math.max(1, Math.round(N / P));
  const PLOT = P * T;
  const Sprites = window.Sprites;
  const GRASS_VARIANTS = Sprites.grass.length;
  const UNLOCK_MS = 750;
  const FLASH_MS = 450;

  // Smoke points (pixel offset inside the tile) for animated buildings.
  const SMOKE = {
    factory: [[22, 2]],
    powerplant: [[7, 2], [21, 2]],
  };

  const cache = document.createElement('canvas');
  cache.width = WORLD;
  cache.height = WORLD;
  const cctx = cache.getContext('2d');
  cctx.imageSmoothingEnabled = false;
  let dirty = true;

  const unlocks = [];   // land opening animations
  const flashes = [];   // short tap feedback on a plot

  let vignette = null;
  let vignetteKey = '';

  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0);
  }

  /* ---------- Territory helpers ---------- */

  function plotOwned(state, px, py) {
    return px >= 0 && py >= 0 && px < PN && py < PN && !!state.owned && state.owned[py * PN + px] === 1;
  }

  function cellOwned(state, gx, gy) {
    return plotOwned(state, Math.floor(gx / P), Math.floor(gy / P));
  }

  function plotCanBuy(state, px, py) {
    if (px < 0 || py < 0 || px >= PN || py >= PN) return false;
    if (plotOwned(state, px, py)) return false;
    return plotOwned(state, px - 1, py) || plotOwned(state, px + 1, py) ||
      plotOwned(state, px, py - 1) || plotOwned(state, px, py + 1);
  }

  function ownedCount(state) {
    let c = 0;
    const arr = state.owned;
    if (arr) {
      for (let i = 0; i < arr.length; i++) if (arr[i]) c++;
    }
    return c;
  }

  /* ---------- Roads ---------- */

  function drawRoad(ctx, gx, gy, tiles) {
    const x = gx * T;
    const y = gy * T;
    const isRoad = function (ax, ay) {
      return ax >= 0 && ay >= 0 && ax < N && ay < N && tiles[ay * N + ax] === 'road';
    };

    // asphalt
    ctx.fillStyle = '#4a5059';
    ctx.fillRect(x, y, T, T);
    ctx.fillStyle = '#565d67';
    const h = hash(gx, gy);
    ctx.fillRect(x + 4 + (h % 20), y + 5 + ((h >> 4) % 18), 3, 2);
    ctx.fillRect(x + 6 + ((h >> 8) % 18), y + 18 + ((h >> 12) % 8), 2, 2);

    const up = isRoad(gx, gy - 1);
    const down = isRoad(gx, gy + 1);
    const left = isRoad(gx - 1, gy);
    const right = isRoad(gx + 1, gy);

    // curb on open edges
    ctx.fillStyle = '#3c4149';
    if (!up) ctx.fillRect(x, y, T, 2);
    if (!down) ctx.fillRect(x, y + T - 2, T, 2);
    if (!left) ctx.fillRect(x, y, 2, T);
    if (!right) ctx.fillRect(x + T - 2, y, 2, T);

    // lane markings
    ctx.fillStyle = '#e8c84a';
    const m = Math.floor(T / 2);
    if (up || down || left || right) {
      if (up) ctx.fillRect(x + m - 2, y, 4, m);
      if (down) ctx.fillRect(x + m - 2, y + m, 4, m);
      if (left) ctx.fillRect(x, y + m - 2, m, 4);
      if (right) ctx.fillRect(x + m, y + m - 2, m, 4);
      ctx.fillRect(x + m - 2, y + m - 2, 4, 4);
    } else {
      ctx.fillRect(x + m - 4, y + m - 1, 8, 2);
      ctx.fillRect(x + m - 1, y + m - 4, 2, 8);
    }
  }

  /* ---------- Locked land overlay (drawn into the cache) ---------- */

  function drawLockedPlot(ctx, px, py) {
    const x = px * PLOT;
    const y = py * PLOT;

    // dark tint: closed land is clearly different from open grass
    ctx.fillStyle = 'rgba(16, 20, 10, 0.62)';
    ctx.fillRect(x, y, PLOT, PLOT);

    // dry earth patches and dead grass (deterministic per plot)
    for (let k = 0; k < 6; k++) {
      const hh = hash(px * 31 + k * 17 + 3, py * 29 + k * 7 + 11);
      const rx = x + 6 + (hh % (PLOT - 26));
      const ry = y + 6 + ((hh >> 8) % (PLOT - 26));
      const rw = 6 + ((hh >> 16) % 9);
      ctx.fillStyle = (k % 2) ? 'rgba(96, 76, 44, 0.50)' : 'rgba(28, 36, 20, 0.60)';
      ctx.fillRect(rx, ry, rw, 4);
      ctx.fillStyle = 'rgba(156, 132, 84, 0.28)';
      ctx.fillRect(rx, ry, rw, 1);
    }

    // wooden corner stakes
    for (let c = 0; c < 4; c++) {
      const cx = x + ((c % 2) ? PLOT - 14 : 6);
      const cy = y + ((c > 1) ? PLOT - 14 : 6);
      ctx.fillStyle = '#1a120b';
      ctx.fillRect(cx - 1, cy - 1, 10, 10);
      ctx.fillStyle = '#7a5936';
      ctx.fillRect(cx, cy, 8, 8);
      ctx.fillStyle = '#b08a56';
      ctx.fillRect(cx, cy, 8, 2);
    }

    // dashed "for sale" border
    ctx.fillStyle = 'rgba(242, 193, 78, 0.24)';
    for (let i = 2; i < PLOT - 2; i += 14) {
      ctx.fillRect(x + i, y + 2, 8, 2);
      ctx.fillRect(x + i, y + PLOT - 4, 8, 2);
      ctx.fillRect(x + 2, y + i, 2, 8);
      ctx.fillRect(x + PLOT - 4, y + i, 2, 8);
    }

    // soft inner shadow on the top and left edges
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(x, y, PLOT, 3);
    ctx.fillRect(x, y, 3, PLOT);
    ctx.fillStyle = 'rgba(255, 240, 200, 0.05)';
    ctx.fillRect(x, y + PLOT - 3, PLOT, 3);
    ctx.fillRect(x + PLOT - 3, y, 3, PLOT);
  }

  /* ---------- Fence on the border of owned land ---------- */

  function isRoad(state, gx, gy) {
    return gx >= 0 && gy >= 0 && gx < N && gy < N && state.tiles[gy * N + gx] === 'road';
  }

  function drawFence(ctx, state, px, py, side) {
    const gx0 = px * P;
    const gy0 = py * P;

    if (side === 'top' || side === 'bottom') {
      const gy = side === 'top' ? gy0 : gy0 + P;
      const ly = gy * T;
      for (let i = 0; i < P; i++) {
        const gx = gx0 + i;
        if (isRoad(state, gx, gy - 1) || isRoad(state, gx, gy)) continue;
        const lx = gx * T;
        ctx.fillStyle = '#1d130c';
        ctx.fillRect(lx, ly - 4, T, 8);
        ctx.fillStyle = '#7a5936';
        ctx.fillRect(lx, ly - 2, T, 4);
        ctx.fillStyle = '#a98250';
        ctx.fillRect(lx + 5, ly - 7, 6, 14);
        ctx.fillStyle = '#c9a36b';
        ctx.fillRect(lx + 5, ly - 7, 6, 2);
        ctx.fillRect(lx + 5, ly - 5, 1, 10);
      }
    } else {
      const gx = side === 'left' ? gx0 : gx0 + P;
      const lx = gx * T;
      for (let j = 0; j < P; j++) {
        const gy = gy0 + j;
        if (isRoad(state, gx - 1, gy) || isRoad(state, gx, gy)) continue;
        const ly = gy * T;
        ctx.fillStyle = '#1d130c';
        ctx.fillRect(lx - 4, ly, 8, T);
        ctx.fillStyle = '#7a5936';
        ctx.fillRect(lx - 2, ly, 4, T);
        ctx.fillStyle = '#a98250';
        ctx.fillRect(lx - 7, ly + 5, 14, 6);
        ctx.fillStyle = '#c9a36b';
        ctx.fillRect(lx - 7, ly + 5, 2, 6);
        ctx.fillRect(lx - 5, ly + 5, 10, 1);
      }
    }
  }

  /* ---------- Static world cache ---------- */

  function rebuild(state) {
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.clearRect(0, 0, WORLD, WORLD);

    // grass
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        cctx.drawImage(Sprites.grass[hash(gx, gy) % GRASS_VARIANTS], gx * T, gy * T);
      }
    }

    // locked land plots over the grass
    for (let py = 0; py < PN; py++) {
      for (let px = 0; px < PN; px++) {
        if (!plotOwned(state, px, py)) drawLockedPlot(cctx, px, py);
      }
    }

    // inner shadow on the top and left edges of the grass field
    cctx.fillStyle = 'rgba(0,0,0,0.16)';
    cctx.fillRect(0, 0, WORLD, 6);
    cctx.fillRect(0, 0, 6, WORLD);

    // roads
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        if (state.tiles[gy * N + gx] === 'road') drawRoad(cctx, gx, gy, state.tiles);
      }
    }

    // buildings and trees
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        const t = state.tiles[gy * N + gx];
        if (t && t !== 'road' && Sprites.buildings[t]) {
          cctx.drawImage(Sprites.buildings[t], gx * T, gy * T);
        }
      }
    }

    // wooden fence between owned and locked plots
    for (let py = 0; py < PN; py++) {
      for (let px = 0; px < PN; px++) {
        if (!plotOwned(state, px, py)) continue;
        if (py > 0 && !plotOwned(state, px, py - 1)) drawFence(cctx, state, px, py, 'top');
        if (py < PN - 1 && !plotOwned(state, px, py + 1)) drawFence(cctx, state, px, py, 'bottom');
        if (px > 0 && !plotOwned(state, px - 1, py)) drawFence(cctx, state, px, py, 'left');
        if (px < PN - 1 && !plotOwned(state, px + 1, py)) drawFence(cctx, state, px, py, 'right');
      }
    }

    dirty = false;
  }

  function invalidate() {
    dirty = true;
  }

  /* ---------- Live effects ---------- */

  function drawSmoke(ctx, gx, gy, time, ox, oy) {
    const x = gx * T + ox;
    const y = gy * T + oy;
    for (let i = 0; i < 3; i++) {
      const t = ((time / 1000) * 14 + i * 11 + gx * 3 + gy * 5 + ox) % 30;
      const alpha = 0.55 * (1 - t / 30);
      if (alpha <= 0) continue;
      const sx = x + Math.round(t * 0.18);
      const sy = y - t;
      ctx.fillStyle = 'rgba(240,240,240,' + alpha.toFixed(3) + ')';
      ctx.fillRect(sx, sy, 5, 4);
      ctx.fillRect(sx + 1, sy - 1, 3, 1);
    }
  }

  // Four pixel corner brackets.
  function drawBrackets(ctx, x, y, size, inset, len, thick, color) {
    const x0 = x + inset;
    const y0 = y + inset;
    const x1 = x + size - inset;
    const y1 = y + size - inset;
    ctx.fillStyle = color;
    ctx.fillRect(x0, y0, len, thick);
    ctx.fillRect(x0, y0, thick, len);
    ctx.fillRect(x1 - len, y0, len, thick);
    ctx.fillRect(x1 - thick, y0, thick, len);
    ctx.fillRect(x0, y1 - thick, len, thick);
    ctx.fillRect(x0, y1 - len, thick, len);
    ctx.fillRect(x1 - len, y1 - thick, len, thick);
    ctx.fillRect(x1 - thick, y1 - len, thick, len);
  }

  // Pixel highlight of the plot under the cursor in expand mode.
  function drawPlotCursor(ctx, px, py, valid, time) {
    const x = px * PLOT;
    const y = py * PLOT;
    const pulse = 0.5 + 0.5 * Math.sin(time / 220);
    const c = valid ? '255, 226, 122' : '255, 90, 77';

    ctx.fillStyle = 'rgba(' + c + ',' + (0.16 + 0.12 * pulse).toFixed(3) + ')';
    ctx.fillRect(x, y, PLOT, PLOT);

    // moving scanline band (only for a plot that can be bought)
    if (valid) {
      const band = y + ((time * 0.08) % (PLOT + 24)) - 12;
      const top = Math.max(y, band);
      const bottom = Math.min(y + PLOT, band + 12);
      if (bottom > top) {
        ctx.fillStyle = 'rgba(255, 244, 190, 0.24)';
        ctx.fillRect(x + 2, top, PLOT - 4, bottom - top);
      }
    }

    // dark pixel shadow under the frame gives contrast on any background
    drawBrackets(ctx, x + 2, y + 2, PLOT, 0, 30, 8, 'rgba(0, 0, 0, 0.55)');

    const a = (0.85 + 0.15 * pulse).toFixed(3);
    drawBrackets(ctx, x, y, PLOT, 1, 28, 6, 'rgba(' + c + ',' + a + ')');

    // bright core of the corner brackets
    const core = pulse > 0.5 ? '255, 252, 225' : c;
    drawBrackets(ctx, x, y, PLOT, 1, 16, 3, 'rgba(' + core + ',' + a + ')');

    // corner gems
    ctx.fillStyle = 'rgba(' + core + ',' + (0.6 + 0.4 * pulse).toFixed(3) + ')';
    ctx.fillRect(x + 1, y + 1, 7, 7);
    ctx.fillRect(x + PLOT - 8, y + 1, 7, 7);
    ctx.fillRect(x + 1, y + PLOT - 8, 7, 7);
    ctx.fillRect(x + PLOT - 8, y + PLOT - 8, 7, 7);

    // thin pixel frame
    ctx.fillStyle = 'rgba(' + c + ',' + (0.6 + 0.35 * pulse).toFixed(3) + ')';
    ctx.fillRect(x + 1, y + 1, PLOT - 2, 2);
    ctx.fillRect(x + 1, y + PLOT - 3, PLOT - 2, 2);
    ctx.fillRect(x + 1, y + 1, 2, PLOT - 2);
    ctx.fillRect(x + PLOT - 3, y + 1, 2, PLOT - 2);
  }

  function drawHover(ctx, hover, state, selected, time) {
    if (!hover) return;
    if (selected === 'expand') {
      const px = Math.floor(hover.gx / P);
      const py = Math.floor(hover.gy / P);
      drawPlotCursor(ctx, px, py, plotCanBuy(state, px, py), time);
      return;
    }
    if (!selected) return;
    const gx = hover.gx;
    const gy = hover.gy;
    const occupied = !!state.tiles[gy * N + gx];
    const open = cellOwned(state, gx, gy);
    let valid = false;
    if (selected === 'demolish') valid = occupied;
    else if (selected && BUILDINGS[selected]) valid = !occupied && open;

    const x = gx * T;
    const y = gy * T;
    ctx.fillStyle = valid ? 'rgba(255,255,255,0.22)' : 'rgba(255,70,60,0.32)';
    ctx.fillRect(x, y, T, T);

    ctx.fillStyle = valid ? '#ffffff' : '#ff5a4d';
    const s = 3;
    ctx.fillRect(x, y, T, s);
    ctx.fillRect(x, y + T - s, T, s);
    ctx.fillRect(x, y, s, T);
    ctx.fillRect(x + T - s, y, s, T);
  }

  // Pulsing gold corners on locked plots that touch owned land.
  function drawBuyableHints(ctx, state, px0, px1, py0, py1, time) {
    const pulse = 0.5 + 0.5 * Math.sin(time / 300);
    const a = (0.30 + 0.45 * pulse).toFixed(3);
    const fill = (0.04 + 0.05 * pulse).toFixed(3);
    ctx.fillStyle = 'rgba(255, 214, 92, ' + fill + ')';
    for (let py = py0; py <= py1; py++) {
      for (let px = px0; px <= px1; px++) {
        if (!plotCanBuy(state, px, py)) continue;
        ctx.fillRect(px * PLOT, py * PLOT, PLOT, PLOT);
      }
    }
    for (let py = py0; py <= py1; py++) {
      for (let px = px0; px <= px1; px++) {
        if (!plotCanBuy(state, px, py)) continue;
        drawBrackets(ctx, px * PLOT, py * PLOT, PLOT, 5, 14, 3, 'rgba(255, 214, 92, ' + a + ')');
      }
    }
  }

  // Opening animation: flash, expanding gold frame, inner frame, sparks.
  function drawUnlock(ctx, a, time) {
    const p = (time - a.t0) / UNLOCK_MS;
    if (p < 0 || p >= 1) return false;
    const x = a.x;
    const y = a.y;

    const flash = 0.85 * Math.pow(1 - p, 2);
    ctx.fillStyle = 'rgba(255, 250, 220, ' + flash.toFixed(3) + ')';
    ctx.fillRect(x, y, PLOT, PLOT);

    const grow = Math.round(16 * p);
    const ga = (0.9 * (1 - p)).toFixed(3);
    drawBrackets(ctx, x - grow, y - grow, PLOT + grow * 2, 0, 28, 4, 'rgba(255, 220, 120, ' + ga + ')');

    const shrink = Math.round(PLOT * 0.45 * p);
    drawBrackets(ctx, x + shrink, y + shrink, PLOT - shrink * 2, 0, 12, 3, 'rgba(255, 245, 200, ' + (0.8 * (1 - p)).toFixed(3) + ')');

    for (let i = 0; i < 14; i++) {
      const h = hash(a.seed + i * 13, i * 7 + 3);
      const sx = x + 8 + (h % (PLOT - 16));
      const sy = y + 12 + ((h >> 8) % (PLOT - 24));
      const rise = Math.round(30 * p * (0.5 + ((h >> 16) % 10) / 10));
      const al = (1 - p).toFixed(3);
      ctx.fillStyle = (i % 3 === 0) ? 'rgba(255, 245, 200, ' + al + ')' : 'rgba(255, 214, 92, ' + al + ')';
      ctx.fillRect(sx, sy - rise, 4 - (i % 2), 4);
    }
    return true;
  }

  function drawFlash(ctx, f, time) {
    const p = (time - f.t0) / FLASH_MS;
    if (p < 0 || p >= 1) return false;
    const a = 1 - p;
    const c = f.ok ? '255, 226, 122' : '255, 90, 77';
    ctx.fillStyle = 'rgba(' + c + ', ' + (0.20 * a).toFixed(3) + ')';
    ctx.fillRect(f.x, f.y, PLOT, PLOT);
    drawBrackets(ctx, f.x, f.y, PLOT, 3, 24, 4, 'rgba(' + c + ', ' + (0.9 * a).toFixed(3) + ')');
    return true;
  }

  // Price badges on locked plots. Drawn in screen space so the numbers stay readable at any zoom.
  function drawLandLabels(ctx, view, state, camera, originX, originY, zoom) {
    const price = landPrice(ownedCount(state));
    const text = String(price);
    const plotPx = PLOT * zoom;
    const small = plotPx < 44;
    const fs = small ? 7 : 8;
    const icon = small ? 9 : 12;
    const pad = small ? 2 : 3;
    const tw = text.length * fs;
    const w = pad * 2 + icon + 2 + tw;
    const h = small ? 12 : 15;

    const halfW = view.w / (2 * zoom);
    const halfH = view.h / (2 * zoom);
    const px0 = Math.max(0, Math.floor((camera.x - halfW) / PLOT));
    const px1 = Math.min(PN - 1, Math.floor((camera.x + halfW) / PLOT));
    const py0 = Math.max(0, Math.floor((camera.y - halfH) / PLOT));
    const py1 = Math.min(PN - 1, Math.floor((camera.y + halfH) / PLOT));

    ctx.font = fs + 'px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (let py = py0; py <= py1; py++) {
      for (let px = px0; px <= px1; px++) {
        if (plotOwned(state, px, py)) continue;
        const canBuy = plotCanBuy(state, px, py);
        const wx = px * PLOT + PLOT / 2;
        const wy = py * PLOT + PLOT / 2;
        const sx = originX + wx * zoom;
        const sy = originY + wy * zoom;
        const bx = Math.round(sx - w / 2);
        const by = Math.round(sy - h / 2);

        ctx.fillStyle = canBuy ? 'rgba(40, 30, 12, 0.92)' : 'rgba(18, 14, 9, 0.74)';
        ctx.fillRect(bx, by, w, h);
        ctx.fillStyle = canBuy ? '#f2c14e' : '#5b4a2c';
        ctx.fillRect(bx, by, w, 1);
        ctx.fillRect(bx, by + h - 1, w, 1);
        ctx.fillRect(bx, by, 1, h);
        ctx.fillRect(bx + w - 1, by, 1, h);

        ctx.drawImage(Sprites.icons.money, bx + pad, by + Math.floor((h - icon) / 2), icon, icon);

        ctx.fillStyle = canBuy ? '#ffe9a8' : '#cdb583';
        ctx.fillText(text, bx + pad + icon + 2, by + h / 2 + 1);
      }
    }
  }

  /* ---------- Public API ---------- */

  function unlock(px, py) {
    unlocks.push({
      x: px * PLOT,
      y: py * PLOT,
      t0: performance.now(),
      seed: (px * 97 + py * 53) | 0,
    });
  }

  function flash(px, py, ok) {
    flashes.push({
      x: px * PLOT,
      y: py * PLOT,
      t0: performance.now(),
      ok: !!ok,
    });
  }

  function draw(ctx, view, state, camera, hover, selected, time) {
    if (dirty) rebuild(state);

    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // background around the island
    ctx.fillStyle = '#22331f';
    ctx.fillRect(0, 0, view.w, view.h);

    const zoom = camera.zoom;
    const originX = view.w / 2 - camera.x * zoom;
    const originY = view.h / 2 - camera.y * zoom;

    const worldMinX = -originX / zoom;
    const worldMinY = -originY / zoom;
    const gx0 = Math.max(0, Math.floor(worldMinX / T));
    const gy0 = Math.max(0, Math.floor(worldMinY / T));
    const gx1 = Math.min(N - 1, Math.floor((worldMinX + view.w / zoom) / T));
    const gy1 = Math.min(N - 1, Math.floor((worldMinY + view.h / zoom) / T));

    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(zoom, zoom);

    // map board
    ctx.fillStyle = '#152415';
    ctx.fillRect(-20, -20, WORLD + 40, WORLD + 40);
    ctx.fillStyle = '#3c2a1c';
    ctx.fillRect(-10, -10, WORLD + 20, WORLD + 20);
    ctx.fillStyle = '#5c3d26';
    ctx.fillRect(-6, -6, WORLD + 12, WORLD + 12);

    // cached grass, locked land, roads, buildings and fences in one blit
    ctx.drawImage(cache, 0, 0);

    // smoke of visible factories and power plants
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const pts = SMOKE[state.tiles[gy * N + gx]];
        if (!pts) continue;
        for (let i = 0; i < pts.length; i++) {
          drawSmoke(ctx, gx, gy, time, pts[i][0], pts[i][1]);
        }
      }
    }

    // territory effects (visible plot range)
    const px0 = Math.max(0, Math.floor(worldMinX / PLOT));
    const px1 = Math.min(PN - 1, Math.floor((worldMinX + view.w / zoom) / PLOT));
    const py0 = Math.max(0, Math.floor(worldMinY / PLOT));
    const py1 = Math.min(PN - 1, Math.floor((worldMinY + view.h / zoom) / PLOT));

    drawBuyableHints(ctx, state, px0, px1, py0, py1, time);
    drawHover(ctx, hover, state, selected, time);

    for (let i = unlocks.length - 1; i >= 0; i--) {
      if (!drawUnlock(ctx, unlocks[i], time)) unlocks.splice(i, 1);
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      if (!drawFlash(ctx, flashes[i], time)) flashes.splice(i, 1);
    }

    ctx.restore();

    // price badges on locked plots
    drawLandLabels(ctx, view, state, camera, originX, originY, zoom);

    // soft vignette for depth (rebuilt only when the view size changes)
    const key = view.w + 'x' + view.h;
    if (key !== vignetteKey) {
      vignetteKey = key;
      const cx = view.w / 2;
      const cy = view.h / 2;
      vignette = ctx.createRadialGradient(cx, cy, Math.min(view.w, view.h) * 0.35, cx, cy, Math.max(view.w, view.h) * 0.75);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,0.35)');
    }
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, view.w, view.h);
  }

  return { draw: draw, invalidate: invalidate, unlock: unlock, flash: flash };
})();
