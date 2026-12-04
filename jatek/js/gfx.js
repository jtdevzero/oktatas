'use strict';
/* Néma Állomás – kódból rajzolt textúrák és sprite-ok (64×64) */
const GFX = (function () {
  let seed = 20261204;
  function rnd() {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function px(c) { return new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer); }
  function grain(g, amt) {
    const d = g.getImageData(0, 0, 64, 64), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3] === 0) continue;
      const n = (rnd() - 0.5) * amt;
      a[i] += n; a[i + 1] += n; a[i + 2] += n;
    }
    g.putImageData(d, 0, 0);
  }
  function make(draw, amt) {
    const c = cv(64, 64), g = c.getContext('2d');
    draw(g);
    if (amt) grain(g, amt);
    return px(c);
  }
  function R(g, col, x, y, w, h) { g.fillStyle = col; g.fillRect(x, y, w, h); }
  function C(g, col, x, y, r) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

  /* ---------- falak ---------- */
  function panel(g) {
    R(g, '#5b6874', 0, 0, 64, 64);
    for (let y = 0; y < 64; y += 32) for (let x = 0; x < 64; x += 32) {
      R(g, '#7f8c98', x, y, 32, 1); R(g, '#7f8c98', x, y, 1, 32);
      R(g, '#353d45', x, y + 31, 32, 1); R(g, '#353d45', x + 31, y, 1, 32);
      for (const [a, b] of [[3, 3], [27, 3], [3, 27], [27, 27]]) R(g, '#39424b', x + a, y + b, 2, 2);
    }
  }
  function tech(g) {
    R(g, '#2b323b', 0, 0, 64, 64);
    R(g, '#3d4853', 0, 0, 64, 2); R(g, '#171b20', 0, 62, 64, 2);
    R(g, '#12161a', 6, 6, 52, 22);
    for (let i = 0; i < 6; i++) R(g, i % 3 ? '#2bd66a' : '#35e0ff', 9, 9 + i * 3, 8 + rnd() * 36, 1);
    R(g, '#3b4550', 0, 32, 64, 4);
    for (let i = 0; i < 6; i++) R(g, i % 2 ? '#35e0ff' : '#ff9a2e', 7 + i * 9, 40, 5, 3);
    R(g, '#444f5b', 10, 48, 4, 14); R(g, '#444f5b', 22, 48, 4, 14);
    R(g, '#1c2127', 34, 48, 22, 10); R(g, '#ff3b3b', 37, 51, 3, 3); R(g, '#2bd66a', 43, 51, 3, 3);
  }
  function windowWall(g) {
    R(g, '#4b5662', 0, 0, 64, 64);
    R(g, '#6c7986', 0, 0, 64, 2); R(g, '#2c343c', 0, 62, 64, 2);
    g.save(); g.beginPath(); g.rect(8, 8, 48, 48); g.clip();
    R(g, '#04060c', 8, 8, 48, 48);
    for (let i = 0; i < 34; i++) R(g, rnd() > 0.8 ? '#ffffff' : '#8fa3c8', 8 + rnd() * 48, 8 + rnd() * 48, 1, 1);
    C(g, '#2b5fa8', 50, 58, 18); C(g, '#4a86d8', 46, 54, 9);
    g.restore();
    R(g, '#4b5662', 31, 8, 2, 48);
    R(g, '#2c343c', 7, 7, 50, 1); R(g, '#2c343c', 7, 7, 1, 50);
  }
  function hazard(g) {
    panel(g);
    g.save(); g.beginPath(); g.rect(0, 24, 64, 16); g.clip();
    R(g, '#e0b020', 0, 24, 64, 16);
    g.fillStyle = '#17191c';
    for (let x = -16; x < 80; x += 16) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 8, 40); g.lineTo(x + 24, 24); g.lineTo(x + 16, 24); g.fill(); }
    g.restore();
    R(g, '#2a2f35', 0, 23, 64, 1); R(g, '#2a2f35', 0, 40, 64, 1);
  }
  function door(col) {
    return function (g) {
      R(g, '#6f7b87', 0, 0, 64, 64);
      R(g, '#4a545e', 0, 0, 64, 3); R(g, '#4a545e', 0, 61, 64, 3);
      for (let y = 8; y < 60; y += 8) R(g, '#59646f', 4, y, 56, 1);
      R(g, '#2a3036', 31, 0, 2, 64);
      R(g, col, 6, 28, 18, 4); R(g, col, 40, 28, 18, 4);
      R(g, '#2a3036', 25, 23, 14, 14); C(g, col, 32, 30, 4);
    };
  }
  function exitWall(g) {
    R(g, '#232a31', 0, 0, 64, 64);
    R(g, '#07240f', 8, 6, 48, 38); R(g, '#3a4650', 7, 5, 50, 1);
    g.fillStyle = '#39ff6a';
    g.beginPath(); g.moveTo(32, 9); g.lineTo(44, 21); g.lineTo(36, 21); g.lineTo(36, 28); g.lineTo(28, 28); g.lineTo(28, 21); g.lineTo(20, 21); g.fill();
    g.font = 'bold 11px monospace'; g.textAlign = 'center'; g.fillText('LIFT', 32, 41);
    g.save(); g.beginPath(); g.rect(0, 50, 64, 10); g.clip();
    R(g, '#e0b020', 0, 50, 64, 10);
    g.fillStyle = '#17191c';
    for (let x = -16; x < 80; x += 12) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x + 6, 60); g.lineTo(x + 16, 50); g.lineTo(x + 10, 50); g.fill(); }
    g.restore();
  }
  function secretWall(g) { panel(g); R(g, '#515d68', 13, 41, 9, 1); R(g, '#515d68', 44, 20, 1, 7); }
  function floorTex(g) {
    R(g, '#343a41', 0, 0, 64, 64);
    for (let i = 0; i < 64; i += 16) { R(g, '#272c32', i, 0, 1, 64); R(g, '#272c32', 0, i, 64, 1); }
    R(g, '#4a525b', 0, 0, 64, 1); R(g, '#4a525b', 0, 0, 1, 64);
  }
  function ceilTex(g) {
    R(g, '#23272c', 0, 0, 64, 64);
    R(g, '#191c20', 0, 0, 64, 2); R(g, '#191c20', 0, 0, 2, 64);
    R(g, '#55626c', 22, 22, 20, 20); R(g, '#a9c3d2', 24, 24, 16, 16); R(g, '#e9f8ff', 27, 27, 10, 10);
  }

  /* ---------- ellenfelek ---------- */
  function boom(g, r) { C(g, '#ff7a1a', 32, 36, r); C(g, '#ffd23a', 32, 36, r * 0.65); C(g, '#ffffff', 32, 36, r * 0.3); }
  function wreck(g, col, n) {
    for (let i = 0; i < n; i++) R(g, i % 2 ? col : '#2a2f35', 12 + rnd() * 32, 53 + rnd() * 6, 4 + rnd() * 9, 3 + rnd() * 3);
    R(g, '#ff7a1a', 30, 58, 3, 2);
  }
  function drone(g, f) {
    if (f === 'die') return boom(g, 16);
    if (f === 'dead') return wreck(g, '#7a8794', 8);
    const w1 = f === 'w1', y = 30 + (w1 ? 2 : 0);
    R(g, '#444c55', 10, y - 13, 44, 2);
    R(g, '#aab4bd', w1 ? 6 : 12, y - 15, w1 ? 18 : 10, 2); R(g, '#aab4bd', 40, y - 15, w1 ? 18 : 10, 2);
    C(g, '#7a8794', 32, y, 13); C(g, '#5d6873', 32, y + 3, 11); C(g, '#8f9ba6', 28, y - 6, 4);
    C(g, '#1a1d21', 32, y + 1, 7); C(g, f === 'atk' ? '#fff7a0' : '#ff3030', 32, y + 1, f === 'atk' ? 6 : 4);
    R(g, '#444c55', 22, y + 11, 3, 7); R(g, '#444c55', 39, y + 11, 3, 7);
    if (f === 'atk') { R(g, '#99ccff', 17, y + 16, 4, 6); R(g, '#99ccff', 43, y + 16, 4, 6); }
  }
  function guard(g, f) {
    if (f === 'die') return boom(g, 18);
    if (f === 'dead') return wreck(g, '#56708f', 10);
    const s = f === 'w1';
    R(g, '#39424d', 25, 44, 6, s ? 16 : 19); R(g, '#39424d', 34, 44, 6, s ? 19 : 16);
    R(g, '#22272d', 24, s ? 60 : 62, 8, 2); R(g, '#22272d', 33, s ? 62 : 60, 8, 2);
    R(g, '#56708f', 22, 24, 21, 21); R(g, '#6f8cb0', 22, 24, 21, 3); R(g, '#3f546e', 22, 41, 21, 4);
    R(g, '#35e0ff', 30, 30, 5, 4);
    R(g, '#465a73', 16, 25, 6, 16); R(g, '#465a73', 43, 25, 6, 16);
    R(g, '#7d8a96', 26, 12, 13, 11); R(g, '#5a6570', 26, 21, 13, 2);
    R(g, f === 'atk' ? '#ffffff' : '#ff4a3a', 28, 16, 9, 3);
    R(g, '#1d2126', 41, 37, 9, 8); C(g, '#000000', 45, 41, 2);
    if (f === 'atk') { C(g, '#ffe066', 45, 41, 7); C(g, '#ffffff', 45, 41, 3); }
  }
  function mech(g, f) {
    if (f === 'die') return boom(g, 24);
    if (f === 'dead') return wreck(g, '#7b3b34', 14);
    const s = f === 'w1';
    R(g, '#3a3f46', 16, 44, 11, s ? 16 : 19); R(g, '#3a3f46', 38, 44, 11, s ? 19 : 16);
    R(g, '#1f2327', 14, s ? 59 : 61, 15, 3); R(g, '#1f2327', 36, s ? 61 : 59, 15, 3);
    R(g, '#7b3b34', 12, 16, 41, 30); R(g, '#9a4d43', 12, 16, 41, 4); R(g, '#59302b', 12, 40, 41, 6);
    R(g, '#1b1e22', 24, 22, 17, 10); R(g, f === 'atk' ? '#ffffff' : '#ff9a2e', 26, 24, 13, 6);
    R(g, '#2a2f35', 3, 20, 10, 17); R(g, '#2a2f35', 52, 20, 10, 17);
    C(g, '#000000', 8, 33, 3); C(g, '#000000', 57, 33, 3);
    R(g, '#e0b020', 14, 36, 37, 2);
    if (f === 'atk') { C(g, '#ff7a1a', 8, 33, 6); C(g, '#ff7a1a', 57, 33, 6); C(g, '#ffffff', 8, 33, 2); C(g, '#ffffff', 57, 33, 2); }
  }
  function boss(g, f) {
    if (f === 'die') return boom(g, 29);
    if (f === 'dead') return wreck(g, '#6a3a8a', 18);
    const b = f === 'w1' ? 2 : 0, a = f === 'atk';
    const cab = [[12, 16], [20, 12], [31, 18], [41, 12], [49, 16]];
    for (const [x, l] of cab) R(g, '#2a2f35', x, 44 + b, 3, l - b);
    g.strokeStyle = '#8f9ba6'; g.lineWidth = 4; g.beginPath(); g.ellipse(32, 30 + b, 29, 9, 0, 0, 7); g.stroke();
    C(g, '#3d2552', 32, 28 + b, 23); C(g, '#59347a', 32, 25 + b, 18); C(g, '#7a4aa6', 26, 18 + b, 6);
    R(g, '#8f9ba6', 30, 1 + b, 4, 7); R(g, '#8f9ba6', 12, 10 + b, 4, 5); R(g, '#8f9ba6', 48, 10 + b, 4, 5);
    C(g, '#12081a', 32, 28 + b, 11); C(g, a ? '#ffffff' : '#ff3ad0', 32, 28 + b, a ? 9 : 7); C(g, '#ffffff', 29, 25 + b, 2);
    if (a) { C(g, '#ff3ad0', 10, 30 + b, 4); C(g, '#ff3ad0', 54, 30 + b, 4); }
  }
  function frames(draw) {
    const o = {};
    for (const f of ['w0', 'w1', 'atk', 'die', 'dead']) o[f] = make(g => draw(g, f), 14);
    o.pain = make(g => { draw(g, 'w0'); g.globalCompositeOperation = 'source-atop'; R(g, 'rgba(255,255,255,0.7)', 0, 0, 64, 64); });
    return o;
  }

  /* ---------- tárgyak ---------- */
  const itemDraw = {
    medkit(g) { R(g, '#e8ecef', 22, 48, 20, 14); R(g, '#b9c0c6', 22, 60, 20, 2); R(g, '#d02828', 30, 50, 4, 10); R(g, '#d02828', 27, 53, 10, 4); },
    ammo(g) { R(g, '#2a2f35', 24, 46, 16, 16); R(g, '#ffd23a', 26, 49, 12, 10); R(g, '#fff3a0', 26, 49, 3, 10); R(g, '#35e0ff', 30, 43, 4, 3); },
    armor(g) {
      g.fillStyle = '#2f6fe0'; g.beginPath(); g.moveTo(32, 43); g.lineTo(43, 47); g.lineTo(41, 57); g.lineTo(32, 62); g.lineTo(23, 57); g.lineTo(21, 47); g.fill();
      g.fillStyle = '#7fb2ff'; g.beginPath(); g.moveTo(32, 46); g.lineTo(32, 59); g.lineTo(25, 55); g.lineTo(24, 49); g.fill();
    },
    keyR(g) { R(g, '#e03030', 23, 51, 18, 11); R(g, '#ffffff', 25, 53, 6, 3); R(g, '#7a1414', 25, 58, 14, 2); },
    keyB(g) { R(g, '#3060e8', 23, 51, 18, 11); R(g, '#ffffff', 25, 53, 6, 3); R(g, '#14257a', 25, 58, 14, 2); },
    rifle(g) { R(g, '#2a2f35', 12, 54, 40, 6); R(g, '#8a939c', 16, 51, 20, 3); R(g, '#35e0ff', 40, 56, 9, 2); R(g, '#2a2f35', 22, 60, 5, 3); },
    plasma(g) { R(g, '#3f4a41', 12, 49, 40, 11); R(g, '#33ff66', 17, 52, 12, 5); R(g, '#1b1e22', 44, 51, 8, 7); R(g, '#2a2f35', 24, 60, 6, 3); },
    chip(g) { R(g, '#ffd23a', 23, 53, 2, 2); R(g, '#ffd23a', 23, 58, 2, 2); R(g, '#ffd23a', 39, 53, 2, 2); R(g, '#ffd23a', 39, 58, 2, 2); R(g, '#16b050', 25, 51, 14, 11); R(g, '#7dffab', 28, 54, 8, 5); },
    canister(g) { R(g, '#7a1a14', 24, 31, 16, 3); R(g, '#b3261e', 22, 34, 20, 28); R(g, '#e3463c', 22, 34, 5, 28); R(g, '#ffd23a', 22, 44, 20, 7); R(g, '#17191c', 28, 45, 8, 5); },
    crate(g) { R(g, '#4d5a66', 12, 30, 40, 34); R(g, '#6a7986', 12, 30, 40, 3); R(g, '#2f3840', 12, 30, 3, 34); R(g, '#2f3840', 49, 30, 3, 34); R(g, '#2f3840', 12, 61, 40, 3); R(g, '#ff9a2e', 17, 44, 30, 4); },
    pillar(g) { R(g, '#3a434c', 26, 0, 12, 64); R(g, '#bff3ff', 29, 7, 6, 50); R(g, '#ffffff', 31, 7, 2, 50); R(g, '#2a2f35', 21, 0, 22, 6); R(g, '#2a2f35', 21, 58, 22, 6); }
  };
  function orb(c1, c2) { return make(g => { C(g, c1, 32, 32, 7); C(g, c2, 32, 32, 3.5); }); }

  /* ---------- fegyverek a kézben (96×80) ---------- */
  function wcv(draw) { const c = cv(96, 80); draw(c.getContext('2d')); return c; }
  const weaponDraw = [
    g => {
      R(g, '#2b2f36', 54, 58, 22, 22);
      g.save(); g.translate(62, 64); g.rotate(-0.45);
      R(g, '#555e68', -4, -52, 8, 58); R(g, '#7d8a96', -4, -52, 2, 58);
      R(g, '#35e0ff', -5, -60, 10, 12); R(g, '#e9fbff', -2, -58, 4, 8);
      g.restore();
    },
    g => {
      R(g, '#23272d', 38, 54, 20, 26);
      R(g, '#8a939c', 40, 30, 16, 30); R(g, '#aab4bd', 40, 30, 3, 30); R(g, '#5d6873', 53, 30, 3, 30);
      R(g, '#3a4149', 43, 22, 10, 10); R(g, '#ff3030', 46, 36, 4, 14);
    },
    g => {
      R(g, '#23272d', 34, 60, 28, 20);
      R(g, '#5d6873', 34, 26, 28, 40); R(g, '#8f9ba6', 34, 26, 4, 40); R(g, '#3f4852', 58, 26, 4, 40);
      R(g, '#2a2f35', 38, 12, 8, 16); R(g, '#2a2f35', 50, 12, 8, 16);
      R(g, '#35e0ff', 44, 34, 8, 20);
    },
    g => {
      R(g, '#23272d', 28, 62, 40, 18);
      R(g, '#3f4a41', 26, 26, 44, 42); R(g, '#59695c', 26, 26, 5, 42); R(g, '#2b332d', 65, 26, 5, 42);
      R(g, '#1b1e22', 34, 12, 28, 16); R(g, '#33ff66', 38, 16, 20, 3);
      C(g, '#33ff66', 48, 46, 10); C(g, '#ddffdd', 48, 46, 4);
    }
  ];

  const G = { walls: {}, enemies: {}, items: {}, weapons: [] };
  G.init = function () {
    G.walls[1] = make(panel, 16);
    G.walls[2] = make(tech, 10);
    G.walls[3] = make(windowWall, 6);
    G.walls[4] = make(hazard, 14);
    G.walls[T_EXIT] = make(exitWall, 6);
    G.walls[T_DOOR] = make(door('#2bd66a'), 12);
    G.walls[T_DOOR_R] = make(door('#ff3030'), 12);
    G.walls[T_DOOR_B] = make(door('#3a7bff'), 12);
    G.walls[T_SECRET] = make(secretWall, 16);
    G.floor = make(floorTex, 14);
    G.ceil = make(ceilTex, 8);
    G.enemies.drone = frames(drone);
    G.enemies.guard = frames(guard);
    G.enemies.mech = frames(mech);
    G.enemies.boss = frames(boss);
    for (const k in itemDraw) G.items[k] = make(itemDraw[k], 10);
    G.projP = orb('#33ff66', '#e8ffe8');
    G.projE = orb('#ff7a1a', '#fff2d0');
    G.projB = orb('#ff3ad0', '#ffe0fa');
    G.boom = [8, 15, 22, 14].map(r => make(g => { C(g, '#ff7a1a', 32, 34, r); C(g, '#ffd23a', 32, 34, r * 0.65); C(g, '#ffffff', 32, 34, r * 0.3); }));
    G.weapons = weaponDraw.map(wcv);
  };
  return G;
})();
