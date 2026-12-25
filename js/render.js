/* Zalupa City — canvas renderer.
 * Draws the map, buildings, roads, hover highlight and smoke.
 */
'use strict';

window.GameRenderer = (function () {
  const T = CONFIG.tileSize;
  const N = CONFIG.mapSize;
  const WORLD = N * T;
  const Sprites = window.Sprites;
  const GRASS_VARIANTS = Sprites.grass.length;

  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0);
  }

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

  function drawSmoke(ctx, gx, gy, time) {
    const x = gx * T;
    const y = gy * T;
    for (let i = 0; i < 3; i++) {
      const t = ((time / 1000) * 14 + i * 11 + gx * 3 + gy * 5) % 30;
      const alpha = 0.55 * (1 - t / 30);
      if (alpha <= 0) continue;
      const sx = x + 22 + Math.round(t * 0.18);
      const sy = y + 2 - t;
      ctx.fillStyle = 'rgba(240,240,240,' + alpha.toFixed(3) + ')';
      ctx.fillRect(sx, sy, 5, 4);
      ctx.fillRect(sx + 1, sy - 1, 3, 1);
    }
  }

  function drawHover(ctx, hover, state, selected) {
    if (!hover || !selected) return;
    const gx = hover.gx;
    const gy = hover.gy;
    const occupied = !!state.tiles[gy * N + gx];
    let valid = false;
    if (selected === 'demolish') valid = occupied;
    else if (selected && BUILDINGS[selected]) valid = !occupied;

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

  function draw(ctx, view, state, camera, hover, selected, time) {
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

    // grass
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        ctx.drawImage(Sprites.grass[hash(gx, gy) % GRASS_VARIANTS], gx * T, gy * T);
      }
    }

    // inner shadow on the top and left edges of the grass field
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 0, WORLD, 6);
    ctx.fillRect(0, 0, 6, WORLD);

    // roads
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        if (state.tiles[gy * N + gx] === 'road') drawRoad(ctx, gx, gy, state.tiles);
      }
    }

    // buildings and trees
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const t = state.tiles[gy * N + gx];
        if (t && t !== 'road' && Sprites.buildings[t]) {
          ctx.drawImage(Sprites.buildings[t], gx * T, gy * T);
        }
      }
    }

    // factory smoke
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        if (state.tiles[gy * N + gx] === 'factory') drawSmoke(ctx, gx, gy, time);
      }
    }

    drawHover(ctx, hover, state, selected);

    ctx.restore();

    // soft vignette for depth
    const cx = view.w / 2;
    const cy = view.h / 2;
    const vg = ctx.createRadialGradient(cx, cy, Math.min(view.w, view.h) * 0.35, cx, cy, Math.max(view.w, view.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, view.w, view.h);
  }

  return { draw: draw };
})();
