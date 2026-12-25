/* Zalupa City — pixel art sprites.
 * Every sprite is painted pixel by pixel on a 32x32 (or 16x16) canvas.
 * No emoji, no image files: the game draws its own art.
 */
'use strict';

window.Sprites = (function () {
  const SIZE = 32;
  const S = { grass: [], buildings: {}, icons: {} };

  function make(size, fn) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    fn(x);
    return c;
  }

  function R(x, px, py, w, h, col) {
    x.fillStyle = col;
    x.fillRect(px, py, w, h);
  }

  function ellipse(x, cx, cy, rx, ry, col) {
    x.fillStyle = col;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const dy = (y - cy) / ry;
      const v = 1 - dy * dy;
      if (v <= 0) continue;
      const w = Math.round(rx * Math.sqrt(v));
      if (w > 0) x.fillRect(Math.round(cx - w), y, w * 2, 1);
    }
  }

  /* ---------- Grass tiles (4 variants) ---------- */

  const GRASS_BASES = ['#62a757', '#5fa354', '#63a959', '#60a555'];

  S.grass = GRASS_BASES.map(function (base, i) {
    return make(SIZE, function (x) {
      R(x, 0, 0, 32, 32, base);
      if (i === 0) {
        R(x, 6, 9, 1, 3, '#4c8d43');
        R(x, 7, 11, 1, 2, '#4c8d43');
        R(x, 22, 20, 1, 3, '#75ba68');
        R(x, 10, 24, 3, 1, '#4c8d43');
        R(x, 25, 6, 2, 2, '#75ba68');
      } else if (i === 1) {
        R(x, 18, 8, 2, 2, '#78be6b');
        R(x, 5, 20, 1, 3, '#4c8d43');
        R(x, 6, 22, 1, 2, '#4c8d43');
        R(x, 26, 25, 3, 1, '#4c8d43');
        R(x, 12, 14, 1, 2, '#75ba68');
      } else if (i === 2) {
        R(x, 15, 15, 1, 3, '#3f7f39');
        R(x, 14, 13, 3, 2, '#fff4c4');
        R(x, 15, 13, 1, 1, '#f2c14e');
        R(x, 24, 7, 1, 3, '#4c8d43');
        R(x, 6, 25, 2, 1, '#78be6b');
      } else {
        R(x, 8, 6, 3, 2, '#4c8d43');
        R(x, 24, 18, 1, 3, '#4c8d43');
        R(x, 25, 19, 1, 2, '#4c8d43');
        R(x, 14, 26, 2, 2, '#f2a25c');
        R(x, 15, 26, 1, 1, '#fff4c4');
        R(x, 3, 13, 2, 1, '#75ba68');
      }
    });
  });

  /* ---------- House ---------- */

  S.buildings.house = make(SIZE, function (x) {
    R(x, 4, 29, 24, 2, 'rgba(20,40,20,0.28)');
    // walls
    R(x, 5, 12, 22, 18, '#3b2a20');
    R(x, 6, 13, 20, 16, '#efdcb2');
    R(x, 22, 13, 4, 16, '#d6c191');
    R(x, 6, 28, 20, 1, '#b9a374');
    // roof
    for (let i = 0; i < 12; i++) {
      const w = Math.min(30, 8 + i * 2);
      const rx = Math.round(16 - w / 2);
      R(x, rx, 2 + i, w, 1, i === 11 ? '#6f231d' : '#a5352c');
    }
    for (let i = 0; i < 9; i++) {
      const w = 4 + i * 2;
      const rx = Math.round(16 - w / 2) - 1;
      R(x, rx, 3 + i, w, 1, '#cf4b3d');
    }
    R(x, 5, 13, 22, 1, '#6f231d');
    // chimney
    R(x, 20, 2, 7, 2, '#3b2a20');
    R(x, 21, 3, 5, 7, '#3b2a20');
    R(x, 22, 4, 3, 4, '#7a4a2b');
    // window 1
    R(x, 6, 16, 8, 8, '#3b2a20');
    R(x, 7, 17, 6, 6, '#8fd3ff');
    R(x, 7, 17, 6, 1, '#cdeeff');
    R(x, 8, 18, 1, 1, '#ffffff');
    R(x, 5, 24, 10, 1, '#b9a374');
    // window 2
    R(x, 19, 16, 7, 7, '#3b2a20');
    R(x, 20, 17, 5, 5, '#8fd3ff');
    R(x, 20, 17, 5, 1, '#cdeeff');
    R(x, 21, 18, 1, 1, '#ffffff');
    R(x, 19, 23, 7, 1, '#b9a374');
    // door
    R(x, 12, 21, 8, 9, '#3b2a20');
    R(x, 13, 22, 6, 7, '#7a4a2b');
    R(x, 14, 23, 4, 3, '#8f5a36');
    R(x, 17, 26, 1, 2, '#f2c14e');
    R(x, 11, 29, 10, 1, '#b9a374');
  });

  /* ---------- Shop ---------- */

  S.buildings.shop = make(SIZE, function (x) {
    // body
    R(x, 3, 13, 26, 17, '#3b2a20');
    R(x, 4, 14, 24, 15, '#f3e5c4');
    R(x, 24, 14, 4, 15, '#dcc9a1');
    R(x, 4, 27, 24, 2, '#c9b58c');
    // sign
    R(x, 9, 3, 14, 7, '#3b2a20');
    R(x, 10, 4, 12, 5, '#f2c14e');
    R(x, 10, 4, 12, 1, '#ffd97a');
    R(x, 11, 6, 10, 1, '#b5821f');
    // awning
    R(x, 2, 9, 28, 1, '#3b2a20');
    for (let i = 0; i < 7; i++) {
      R(x, 2 + i * 4, 10, 4, 6, i % 2 === 0 ? '#d94a3d' : '#f7f0e1');
    }
    for (let i = 0; i < 7; i++) {
      R(x, 2 + i * 4 + 1, 16, 2, 1, i % 2 === 0 ? '#b5372c' : '#e3d9c4');
    }
    // shop window
    R(x, 6, 18, 11, 9, '#3b2a20');
    R(x, 7, 19, 9, 7, '#8fd3ff');
    R(x, 7, 19, 9, 1, '#cdeeff');
    R(x, 11, 19, 1, 7, '#3b2a20');
    R(x, 7, 22, 9, 1, '#3b2a20');
    // door
    R(x, 19, 17, 8, 13, '#3b2a20');
    R(x, 20, 18, 6, 11, '#2f8f8a');
    R(x, 21, 19, 4, 4, '#8fd3ff');
    R(x, 21, 19, 4, 1, '#cdeeff');
    R(x, 25, 24, 1, 2, '#f2c14e');
    // shadow
    R(x, 2, 30, 28, 1, 'rgba(20,40,20,0.25)');
  });

  /* ---------- Factory ---------- */

  S.buildings.factory = make(SIZE, function (x) {
    // chimney (behind the roof)
    R(x, 20, 2, 7, 2, '#2b1d16');
    R(x, 21, 3, 5, 13, '#2b1d16');
    R(x, 22, 4, 3, 11, '#8a5a48');
    R(x, 22, 6, 3, 1, '#2b1d16');
    R(x, 22, 11, 3, 1, '#2b1d16');
    // body
    R(x, 3, 15, 26, 15, '#2b1d16');
    R(x, 4, 16, 24, 13, '#7d4b3a');
    R(x, 25, 16, 3, 13, '#64382a');
    // bricks
    for (let yy = 19; yy < 29; yy += 4) {
      R(x, 4, yy, 24, 1, '#6a3d2e');
    }
    for (let yy = 16; yy < 29; yy += 4) {
      for (let xx = 7; xx < 28; xx += 6) {
        R(x, xx, yy, 1, 3, '#6a3d2e');
      }
    }
    // sawtooth roof
    for (let k = 0; k < 3; k++) {
      const bx = 4 + k * 8;
      for (let i = 0; i < 7; i++) {
        R(x, bx + i, 8 + i, 8 - i, 1, '#4a2c1f');
      }
      R(x, bx, 8, 8, 1, '#6b4030');
      R(x, bx + 4, 12, 4, 1, '#5c3728');
    }
    // glowing windows
    R(x, 15, 19, 5, 5, '#2b1d16');
    R(x, 16, 20, 3, 3, '#ffd75e');
    R(x, 21, 19, 5, 5, '#2b1d16');
    R(x, 22, 20, 3, 3, '#ffd75e');
    // metal door
    R(x, 5, 21, 8, 9, '#2b1d16');
    R(x, 6, 22, 6, 7, '#5b6470');
    R(x, 6, 22, 6, 1, '#7c8794');
    R(x, 8, 25, 2, 2, '#9aa4b0');
    // shadow
    R(x, 2, 29, 28, 2, 'rgba(20,40,20,0.25)');
  });

  /* ---------- Tree ---------- */

  S.buildings.tree = make(SIZE, function (x) {
    R(x, 6, 28, 20, 2, 'rgba(20,40,20,0.25)');
    // trunk
    R(x, 13, 19, 6, 11, '#3b2a1c');
    R(x, 14, 20, 4, 10, '#6a4a2f');
    R(x, 15, 20, 1, 10, '#7d5a3a');
    R(x, 12, 29, 8, 1, '#3b2a1c');
    // canopy
    ellipse(x, 16, 13, 12, 11, '#1f5e2a');
    ellipse(x, 16, 13, 11, 10, '#2e7d36');
    ellipse(x, 13, 10, 7, 6, '#43a047');
    ellipse(x, 12, 9, 4, 3, '#63bf5b');
    // leaves
    R(x, 21, 15, 3, 2, '#1f5e2a');
    R(x, 8, 17, 3, 2, '#1f5e2a');
    R(x, 17, 6, 2, 2, '#63bf5b');
    R(x, 14, 18, 2, 2, '#2e7d36');
  });

  /* ---------- Bulldozer (demolish tool) ---------- */

  S.icons.bulldozer = make(SIZE, function (x) {
    // smoke
    R(x, 8, 3, 3, 2, '#c9d1d9');
    R(x, 10, 1, 2, 2, '#e6ecf2');
    // exhaust
    R(x, 7, 6, 4, 5, '#33241c');
    R(x, 8, 7, 2, 4, '#5b6470');
    // cab
    R(x, 8, 9, 9, 7, '#33241c');
    R(x, 9, 10, 7, 5, '#9fdcff');
    R(x, 10, 11, 2, 2, '#e8f7ff');
    // body
    R(x, 5, 13, 20, 10, '#33241c');
    R(x, 6, 14, 18, 8, '#e0a33a');
    R(x, 6, 14, 18, 2, '#f2c14e');
    R(x, 18, 18, 6, 4, '#c98a2b');
    // arm + blade
    R(x, 22, 16, 4, 4, '#5b6470');
    R(x, 25, 14, 5, 13, '#2f3238');
    R(x, 26, 15, 3, 11, '#9aa4b0');
    R(x, 26, 15, 1, 11, '#d7dee6');
    // tracks
    R(x, 3, 21, 23, 8, '#1c1a18');
    R(x, 4, 22, 21, 6, '#3a3d44');
    R(x, 6, 23, 4, 4, '#8a8f98');
    R(x, 12, 23, 4, 4, '#8a8f98');
    R(x, 18, 23, 4, 4, '#8a8f98');
    R(x, 7, 24, 2, 2, '#3a3d44');
    R(x, 13, 24, 2, 2, '#3a3d44');
    R(x, 19, 24, 2, 2, '#3a3d44');
  });

  /* ---------- Road thumbnail (the map road itself is drawn by the renderer) ---------- */

  S.icons.road = make(SIZE, function (x) {
    R(x, 0, 0, 32, 32, '#4a5059');
    R(x, 0, 0, 32, 2, '#3c4149');
    R(x, 0, 30, 32, 2, '#3c4149');
    R(x, 2, 14, 9, 4, '#e8c84a');
    R(x, 14, 14, 4, 4, '#e8c84a');
    R(x, 21, 14, 9, 4, '#e8c84a');
    R(x, 6, 6, 3, 2, '#565d67');
    R(x, 20, 24, 3, 2, '#565d67');
    R(x, 14, 4, 3, 2, '#565d67');
  });

  /* ---------- HUD icons ---------- */

  S.icons.money = make(16, function (x) {
    ellipse(x, 8, 8, 8, 8, '#7a5214');
    ellipse(x, 8, 8, 7, 7, '#f2c14e');
    ellipse(x, 8, 8, 5, 5, '#ffd75e');
    ellipse(x, 8, 8, 3, 3, '#f2c14e');
    R(x, 5, 3, 3, 2, '#fff3c4');
    R(x, 9, 12, 3, 1, '#b5821f');
    R(x, 7, 5, 2, 6, '#b5821f');
    R(x, 6, 7, 4, 2, '#b5821f');
  });

  S.icons.person = make(16, function (x) {
    // head
    ellipse(x, 8, 4, 4, 4, '#16304a');
    ellipse(x, 8, 4, 3, 3, '#a9e8ff');
    R(x, 6, 2, 2, 2, '#e8f7ff');
    // shoulders
    R(x, 3, 9, 10, 2, '#16304a');
    R(x, 2, 10, 12, 5, '#16304a');
    R(x, 3, 10, 10, 5, '#5fc3ef');
    R(x, 6, 10, 4, 4, '#a9e8ff');
    R(x, 2, 15, 12, 1, '#16304a');
  });

  return S;
})();
