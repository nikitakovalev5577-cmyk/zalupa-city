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

  /* ---------- Apartment block ---------- */

  S.buildings.apartment = make(SIZE, function (x) {
    R(x, 3, 30, 27, 1, 'rgba(20,40,20,0.25)');
    // body
    R(x, 4, 5, 24, 26, '#3b2a20');
    R(x, 5, 6, 22, 24, '#e7d4ae');
    R(x, 23, 6, 4, 24, '#cdb78e');
    R(x, 5, 29, 22, 1, '#b9a374');
    // roof
    R(x, 3, 3, 26, 3, '#3b2a20');
    R(x, 4, 4, 24, 2, '#8a3a2f');
    R(x, 4, 4, 24, 1, '#c0503f');
    R(x, 25, 1, 2, 2, '#4a3a30');
    // upper floors
    for (let f = 0; f < 3; f++) {
      const wy = 7 + f * 5;
      for (let c = 0; c < 3; c++) {
        const wx = 6 + c * 7;
        R(x, wx, wy, 6, 5, '#3b2a20');
        R(x, wx + 1, wy + 1, 4, 3, '#8fd3ff');
        R(x, wx + 1, wy + 1, 4, 1, '#cdeeff');
        R(x, wx + 1, wy + 2, 1, 1, '#ffffff');
        if (c !== 1) R(x, wx - 1, wy + 5, 8, 1, '#b9a374');
      }
    }
    // ground floor: door in the center, windows on the sides
    const gy = 22;
    R(x, 6, gy, 6, 5, '#3b2a20');
    R(x, 7, gy + 1, 4, 3, '#8fd3ff');
    R(x, 7, gy + 1, 4, 1, '#cdeeff');
    R(x, 20, gy, 6, 5, '#3b2a20');
    R(x, 21, gy + 1, 4, 3, '#8fd3ff');
    R(x, 21, gy + 1, 4, 1, '#cdeeff');
    R(x, 13, gy, 6, 8, '#3b2a20');
    R(x, 14, gy + 1, 4, 6, '#7a4a2b');
    R(x, 14, gy + 1, 4, 1, '#8f5a36');
    R(x, 17, gy + 4, 1, 2, '#f2c14e');
    R(x, 12, 29, 8, 1, '#b9a374');
  });

  /* ---------- Farm ---------- */

  S.buildings.farm = make(SIZE, function (x) {
    // crop rows in front
    R(x, 1, 25, 30, 5, '#6b4a2c');
    R(x, 2, 26, 28, 1, '#8a6238');
    R(x, 2, 28, 28, 1, '#8a6238');
    for (let i = 0; i < 9; i++) {
      R(x, 3 + i * 3, 25, 2, 2, '#e3c14b');
      R(x, 3 + i * 3, 27, 2, 2, '#d1a93a');
    }
    // silo
    R(x, 22, 9, 8, 17, '#3b2a20');
    R(x, 23, 10, 6, 15, '#cfc8b6');
    R(x, 23, 10, 2, 15, '#e8e2d2');
    ellipse(x, 26, 10, 3, 2, '#a8a08c');
    R(x, 23, 14, 6, 1, '#9a927e');
    R(x, 23, 19, 6, 1, '#9a927e');
    // barn
    R(x, 2, 13, 20, 14, '#3b2a20');
    R(x, 3, 14, 18, 12, '#b03a2e');
    R(x, 17, 14, 4, 12, '#8f2f25');
    R(x, 3, 14, 18, 1, '#f7f0e1');
    // barn roof
    for (let i = 0; i < 5; i++) {
      const w = 8 + i * 3;
      const rx = Math.round(12 - w / 2) + 1;
      R(x, rx, 8 + i, w, 1, i === 4 ? '#4a241c' : '#6d2b22');
      if (i < 4) R(x, rx + 1, 8 + i, Math.max(1, w - 2), 1, '#8a3a2f');
    }
    // hay loft window
    R(x, 10, 15, 4, 4, '#3b2a20');
    R(x, 11, 16, 2, 2, '#ffd75e');
    // white double door with a red cross brace
    R(x, 5, 18, 10, 9, '#3b2a20');
    R(x, 6, 19, 8, 7, '#f7f0e1');
    R(x, 9, 19, 1, 7, '#3b2a20');
    for (let i = 0; i < 5; i++) {
      R(x, 7 + i, 20 + i, 1, 1, '#b03a2e');
      R(x, 12 - i, 20 + i, 1, 1, '#b03a2e');
    }
    R(x, 1, 30, 30, 1, 'rgba(20,40,20,0.25)');
  });

  /* ---------- School ---------- */

  S.buildings.school = make(SIZE, function (x) {
    R(x, 2, 30, 28, 1, 'rgba(20,40,20,0.25)');
    // body
    R(x, 3, 13, 26, 17, '#3b2a20');
    R(x, 4, 14, 24, 15, '#e8c98f');
    R(x, 24, 14, 4, 15, '#cfae74');
    R(x, 4, 28, 24, 1, '#b39a66');
    // roof
    for (let i = 0; i < 4; i++) {
      const w = 28 - i * 2;
      R(x, 16 - w / 2, 10 + i, w, 1, i === 3 ? '#5e2a1f' : '#8a3a2c');
    }
    R(x, 2, 13, 28, 1, '#5e2a1f');
    // clock tower
    R(x, 10, 1, 12, 2, '#8a3a2c');
    R(x, 11, 2, 10, 11, '#3b2a20');
    R(x, 12, 3, 8, 10, '#f1d9a6');
    ellipse(x, 16, 7, 3, 3, '#3b2a20');
    ellipse(x, 16, 7, 2, 2, '#fff4c4');
    R(x, 16, 5, 1, 3, '#3b2a20');
    R(x, 17, 7, 2, 1, '#3b2a20');
    // upper windows
    [5, 11, 17, 23].forEach(function (wx) {
      R(x, wx, 15, 5, 6, '#3b2a20');
      R(x, wx + 1, 16, 3, 4, '#8fd3ff');
      R(x, wx + 1, 16, 3, 1, '#cdeeff');
      R(x, wx - 1, 21, 7, 1, '#b39a66');
    });
    // lower windows
    R(x, 5, 23, 5, 6, '#3b2a20');
    R(x, 6, 24, 3, 4, '#8fd3ff');
    R(x, 6, 24, 3, 1, '#cdeeff');
    R(x, 22, 23, 5, 6, '#3b2a20');
    R(x, 23, 24, 3, 4, '#8fd3ff');
    R(x, 23, 24, 3, 1, '#cdeeff');
    // entrance
    R(x, 12, 21, 8, 9, '#3b2a20');
    R(x, 13, 22, 6, 8, '#7a4a2b');
    R(x, 13, 22, 6, 1, '#8f5a36');
    R(x, 15, 22, 2, 8, '#3b2a20');
    R(x, 18, 26, 1, 2, '#f2c14e');
    R(x, 11, 29, 10, 1, '#b39a66');
  });

  /* ---------- Hospital ---------- */

  S.buildings.hospital = make(SIZE, function (x) {
    R(x, 2, 30, 28, 1, 'rgba(20,40,20,0.25)');
    // body
    R(x, 3, 11, 26, 19, '#3b2a20');
    R(x, 4, 12, 24, 17, '#f4f1e8');
    R(x, 24, 12, 4, 17, '#d8d4c6');
    R(x, 4, 28, 24, 1, '#b9b5a8');
    // roof
    R(x, 2, 9, 28, 3, '#3b2a20');
    R(x, 3, 10, 26, 2, '#9aa4b0');
    R(x, 3, 10, 26, 1, '#c4ccd6');
    // red cross sign on the roof
    R(x, 11, 1, 10, 10, '#3b2a20');
    R(x, 12, 2, 8, 8, '#ffffff');
    R(x, 15, 3, 2, 6, '#d94a3d');
    R(x, 13, 5, 6, 2, '#d94a3d');
    // red stripe under the roof
    R(x, 4, 13, 8, 1, '#d94a3d');
    R(x, 20, 13, 8, 1, '#d94a3d');
    // upper windows
    [5, 11, 17, 23].forEach(function (wx) {
      R(x, wx, 15, 5, 5, '#3b2a20');
      R(x, wx + 1, 16, 3, 3, '#8fd3ff');
      R(x, wx + 1, 16, 3, 1, '#cdeeff');
    });
    // lower windows
    R(x, 5, 21, 5, 7, '#3b2a20');
    R(x, 6, 22, 3, 5, '#8fd3ff');
    R(x, 6, 22, 3, 1, '#cdeeff');
    R(x, 22, 21, 5, 7, '#3b2a20');
    R(x, 23, 22, 3, 5, '#8fd3ff');
    R(x, 23, 22, 3, 1, '#cdeeff');
    // entrance with canopy
    R(x, 11, 20, 10, 2, '#3b2a20');
    R(x, 12, 22, 8, 8, '#3b2a20');
    R(x, 13, 23, 6, 7, '#2f8f8a');
    R(x, 13, 23, 6, 1, '#4fb3ad');
    R(x, 15, 23, 2, 7, '#236b67');
    R(x, 14, 25, 1, 3, '#8fd3ff');
    R(x, 17, 25, 1, 3, '#8fd3ff');
    R(x, 10, 29, 12, 1, '#b9b5a8');
  });

  /* ---------- Park ---------- */

  S.buildings.park = make(SIZE, function (x) {
    // lawn
    R(x, 2, 7, 28, 23, '#3f7f39');
    R(x, 3, 6, 26, 25, '#4a9243');
    R(x, 2, 30, 28, 1, 'rgba(20,40,20,0.25)');
    // path
    R(x, 14, 6, 4, 25, '#d9c79a');
    R(x, 15, 6, 1, 25, '#c4b183');
    // pond with a fountain
    ellipse(x, 9, 18, 6, 4, '#3b2a20');
    ellipse(x, 9, 18, 5, 3, '#5fb7e8');
    ellipse(x, 9, 18, 3, 2, '#8fd3ff');
    R(x, 8, 15, 2, 1, '#ffffff');
    R(x, 9, 14, 1, 2, '#cdeeff');
    // bench
    R(x, 20, 21, 8, 2, '#3b2a20');
    R(x, 21, 20, 6, 1, '#8f5a36');
    R(x, 20, 23, 8, 1, '#6a4a2f');
    R(x, 21, 23, 1, 3, '#3b2a20');
    R(x, 26, 23, 1, 3, '#3b2a20');
    // trees
    function littleTree(cx, cy) {
      R(x, cx - 1, cy + 2, 2, 4, '#6a4a2f');
      ellipse(x, cx, cy, 5, 4, '#1f5e2a');
      ellipse(x, cx, cy - 1, 4, 3, '#2e7d36');
      ellipse(x, cx - 1, cy - 2, 2, 2, '#43a047');
    }
    littleTree(7, 11);
    littleTree(24, 11);
    // flowers
    R(x, 5, 26, 2, 2, '#f2c14e');
    R(x, 8, 27, 1, 1, '#ff8a6b');
    R(x, 20, 27, 1, 1, '#f2c14e');
    R(x, 23, 26, 2, 1, '#ff8a6b');
  });

  /* ---------- Power plant ---------- */

  S.buildings.powerplant = make(SIZE, function (x) {
    // cooling towers (behind the hall)
    function tower(tx) {
      R(x, tx, 4, 9, 16, '#3b2a20');
      R(x, tx + 1, 5, 7, 14, '#b9c0c9');
      R(x, tx + 1, 5, 2, 14, '#d7dee6');
      R(x, tx + 1, 5, 7, 2, '#6f7780');
      R(x, tx + 1, 9, 7, 1, '#8a929c');
      R(x, tx + 1, 14, 7, 1, '#d94a3d');
      R(x, tx, 18, 9, 2, '#2b1d16');
    }
    tower(4);
    tower(18);
    // main hall
    R(x, 2, 18, 28, 12, '#2b1d16');
    R(x, 3, 19, 26, 10, '#6a7480');
    R(x, 26, 19, 3, 10, '#56606c');
    R(x, 3, 19, 26, 1, '#8a94a0');
    // hazard stripes
    for (let i = 0; i < 8; i++) {
      R(x, 4 + i * 3, 27, 2, 2, i % 2 === 0 ? '#f2c14e' : '#2b1d16');
    }
    // door
    R(x, 5, 22, 7, 8, '#2b1d16');
    R(x, 6, 23, 5, 7, '#5b6470');
    R(x, 6, 23, 5, 1, '#7c8794');
    R(x, 8, 26, 2, 2, '#9aa4b0');
    // lightning sign
    ellipse(x, 16, 23, 4, 4, '#3b2a20');
    ellipse(x, 16, 23, 3, 3, '#f2c14e');
    R(x, 16, 20, 2, 3, '#3b2a20');
    R(x, 15, 22, 3, 1, '#3b2a20');
    R(x, 15, 23, 2, 2, '#3b2a20');
    R(x, 16, 24, 2, 2, '#3b2a20');
    // signal lights
    R(x, 22, 22, 3, 3, '#2b1d16');
    R(x, 23, 23, 1, 1, '#ffd75e');
    R(x, 25, 22, 3, 3, '#2b1d16');
    R(x, 26, 23, 1, 1, '#ffd75e');
    R(x, 1, 30, 30, 1, 'rgba(20,40,20,0.25)');
  });

  /* ---------- Cafe ---------- */

  S.buildings.cafe = make(SIZE, function (x) {
    R(x, 2, 30, 28, 1, 'rgba(20,40,20,0.25)');
    // body
    R(x, 4, 12, 24, 18, '#3b2a20');
    R(x, 5, 13, 22, 16, '#e9b872');
    R(x, 23, 13, 4, 16, '#c99755');
    R(x, 5, 28, 22, 1, '#a97c44');
    // roof
    R(x, 3, 10, 26, 3, '#3b2a20');
    R(x, 4, 11, 24, 2, '#7a3d2c');
    R(x, 4, 11, 24, 1, '#a5352c');
    // cup sign on the roof
    R(x, 11, 2, 10, 9, '#3b2a20');
    R(x, 12, 3, 8, 7, '#d94a3d');
    R(x, 13, 5, 5, 3, '#fff4dc');
    R(x, 18, 5, 2, 2, '#fff4dc');
    R(x, 12, 8, 7, 1, '#fff4dc');
    R(x, 14, 4, 1, 1, '#fff4dc');
    R(x, 16, 4, 1, 1, '#fff4dc');
    // striped awning
    R(x, 2, 12, 28, 1, '#3b2a20');
    for (let i = 0; i < 7; i++) {
      R(x, 2 + i * 4, 13, 4, 5, i % 2 === 0 ? '#d94a3d' : '#f7f0e1');
      R(x, 2 + i * 4 + 1, 18, 2, 1, i % 2 === 0 ? '#b5372c' : '#e3d9c4');
    }
    // warm shop window
    R(x, 6, 20, 11, 8, '#3b2a20');
    R(x, 7, 21, 9, 6, '#ffd98a');
    R(x, 7, 21, 9, 1, '#fff1bf');
    R(x, 11, 21, 1, 6, '#3b2a20');
    // door
    R(x, 19, 19, 8, 11, '#3b2a20');
    R(x, 20, 20, 6, 10, '#2f8f8a');
    R(x, 21, 21, 4, 4, '#8fd3ff');
    R(x, 21, 21, 4, 1, '#cdeeff');
    R(x, 25, 25, 1, 2, '#f2c14e');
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

  /* ---------- Economy chart icon (HUD economy button, jobs tile) ---------- */

  S.icons.chart = make(16, function (x) {
    // dark frame
    R(x, 1, 1, 14, 14, '#14281a');
    R(x, 2, 2, 12, 12, '#1f3a26');
    // axis
    R(x, 3, 12, 10, 1, '#8fd16a');
    R(x, 3, 3, 1, 10, '#8fd16a');
    // bars
    R(x, 5, 9, 2, 3, '#7fe08f');
    R(x, 8, 6, 2, 6, '#f2c14e');
    R(x, 11, 4, 2, 8, '#ffd97a');
    R(x, 5, 9, 1, 1, '#d9f7c9');
    R(x, 8, 6, 1, 1, '#fff3c4');
    R(x, 11, 4, 1, 1, '#fff3c4');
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

  S.icons.income = make(16, function (x) {
    // green banknote
    R(x, 1, 4, 16, 9, '#14281a');
    R(x, 2, 5, 12, 7, '#3fa65a');
    R(x, 2, 5, 12, 1, '#7fe08f');
    R(x, 2, 11, 10, 1, '#2f7d43');
    ellipse(x, 8, 8, 3, 3, '#d9f7c9');
    R(x, 7, 6, 2, 1, '#2f7d43');
    R(x, 7, 7, 2, 3, '#2f7d43');
    R(x, 7, 10, 2, 1, '#2f7d43');
  });

  /* ---------- Land plot icon (expand territory tool) ---------- */

  S.icons.land = make(SIZE, function (x) {
    // dark outer frame
    R(x, 1, 5, 30, 24, '#1c2a17');
    // grass slab
    R(x, 3, 7, 26, 20, '#4f9146');
    R(x, 3, 7, 26, 2, '#62a757');
    R(x, 5, 12, 5, 2, '#3f7f39');
    R(x, 20, 21, 6, 2, '#3f7f39');
    R(x, 22, 13, 3, 2, '#75ba68');
    R(x, 8, 23, 3, 1, '#3f7f39');
    // gold dashed border (land for sale)
    for (let i = 4; i < 26; i += 6) {
      R(x, 1 + i, 5, 4, 2, '#f2c14e');
      R(x, 1 + i, 27, 4, 2, '#f2c14e');
      R(x, 1, 5 + i, 2, 4, '#f2c14e');
      R(x, 29, 5 + i, 2, 4, '#f2c14e');
    }
    // plus sign
    R(x, 14, 11, 4, 14, '#2a1c12');
    R(x, 9, 16, 14, 4, '#2a1c12');
    R(x, 15, 12, 2, 12, '#ffd97a');
    R(x, 10, 17, 12, 2, '#ffd97a');
    R(x, 15, 12, 1, 3, '#fff3c4');
  });

  /* ---------- Lock icon (level-locked buildings) ---------- */

  S.icons.lock = make(16, function (x) {
    // shackle
    R(x, 4, 1, 8, 2, '#2a1c12');
    R(x, 3, 2, 2, 6, '#2a1c12');
    R(x, 11, 2, 2, 6, '#2a1c12');
    R(x, 5, 2, 6, 1, '#f2c14e');
    R(x, 4, 3, 1, 5, '#f2c14e');
    R(x, 11, 3, 1, 5, '#f2c14e');
    // body
    R(x, 2, 7, 12, 8, '#2a1c12');
    R(x, 3, 8, 10, 6, '#f2c14e');
    R(x, 3, 8, 10, 1, '#ffe9a8');
    R(x, 3, 13, 10, 1, '#b5821f');
    // keyhole
    R(x, 7, 9, 2, 2, '#2a1c12');
    R(x, 7, 11, 2, 2, '#2a1c12');
  });

  return S;
})();
