'use strict';
/* Néma Állomás – kockákból épített 3D modellek: ellenfelek, tárgyak, lövedékek, szikrák, fegyver a kézben.
   Helyi tengelyek: x előre, y fel, z jobbra. A méretek fél-élhosszak, a pálya egy csempéje 1 egység. */
const Models = (function () {
  const C = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  const DARK = C(0x23272d), STEEL = C(0x8a96a2), LIGHT = C(0xb4bec8), BLUE = C(0x56708f), NAVY = C(0x39424d);
  const RUST = C(0x8a4238), RUSTD = C(0x59302b), PURPLE = C(0x4a2c66), VIOLET = C(0x6a3d96);
  const RED = C(0xff3030), CYAN = C(0x45e4ff), ORANGE = C(0xff9a2e), YELLOW = C(0xffd23a), GREEN = C(0x39ff6e);
  const MAGENTA = C(0xff3ad0), WHITE = C(0xf0f4f7), KEYB = C(0x3d7bff), SLATE = C(0x4d5a66), GUNGREEN = C(0x46544a);
  const FULL = [1, 1, 1];
  const ent = Render.ent, box = Render.box;

  function hash(s, k) { const v = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }
  function wreck(e, col, n, spread) {
    for (let k = 0; k < n; k++) {
      const a = hash(e.seed, k) * 6.283, r = 0.05 + hash(e.seed, k + 50) * spread;
      box(Math.cos(a) * r, 0.03 + hash(e.seed, k + 9) * 0.03, Math.sin(a) * r, 0.04 + hash(e.seed, k + 20) * 0.08, 0.025 + hash(e.seed, k + 30) * 0.03, 0.04 + hash(e.seed, k + 40) * 0.07, k % 3 ? col : DARK, 0, hash(e.seed, k + 3) * 3);
    }
    box(0, 0.05, 0, 0.035, 0.02, 0.035, ORANGE, 1.6 * Math.max(0, 1 - e.t / 8));
  }

  function drone(e, t, atk) {
    const y = 0.52 + Math.sin(t * 3 + e.seed) * 0.04;
    box(0, y, 0, 0.13, 0.11, 0.13, STEEL);
    box(0, y + 0.12, 0, 0.09, 0.02, 0.09, NAVY);
    box(0.13, y, 0, 0.02, 0.055, 0.055, atk ? YELLOW : RED, atk ? 3 : 1.8);
    box(0, y + 0.16, 0, 0.27, 0.007, 0.03, LIGHT, 0, t * 26);
    box(0, y + 0.16, 0, 0.27, 0.007, 0.03, LIGHT, 0, t * 26 + 1.571);
    box(0.06, y - 0.16, -0.07, 0.014, 0.06, 0.014, DARK);
    box(0.06, y - 0.16, 0.07, 0.014, 0.06, 0.014, atk ? CYAN : DARK, atk ? 2 : 0);
  }
  function guard(e, t, atk) {
    const s = Math.sin(e.walkT * 9) * 0.07;
    box(s, 0.17, -0.07, 0.045, 0.17, 0.045, NAVY); box(-s, 0.17, 0.07, 0.045, 0.17, 0.045, NAVY);
    box(s + 0.02, 0.02, -0.07, 0.065, 0.02, 0.05, DARK); box(-s + 0.02, 0.02, 0.07, 0.065, 0.02, 0.05, DARK);
    box(0, 0.5, 0, 0.085, 0.16, 0.135, BLUE);
    box(0, 0.63, 0, 0.09, 0.03, 0.15, STEEL);
    box(0.09, 0.52, 0, 0.008, 0.03, 0.045, CYAN, 1.8);
    box(0, 0.75, 0, 0.07, 0.075, 0.07, STEEL);
    box(0.066, 0.76, 0, 0.012, 0.02, 0.058, atk ? WHITE : RED, atk ? 3 : 1.8);
    box(0, 0.48, -0.17, 0.04, 0.14, 0.035, NAVY);
    box(0.09, 0.46, 0.17, 0.11, 0.04, 0.035, NAVY);
    box(0.24, 0.46, 0.17, 0.08, 0.03, 0.03, DARK);
    if (atk && e.fired) box(0.36, 0.46, 0.17, 0.05, 0.05, 0.05, YELLOW, 3.5, t * 30);
  }
  function mech(e, t, atk) {
    const s = Math.sin(e.walkT * 6) * 0.08;
    box(s, 0.2, -0.18, 0.08, 0.2, 0.09, DARK); box(-s, 0.2, 0.18, 0.08, 0.2, 0.09, DARK);
    box(s + 0.03, 0.025, -0.18, 0.12, 0.025, 0.1, NAVY); box(-s + 0.03, 0.025, 0.18, 0.12, 0.025, 0.1, NAVY);
    box(0, 0.6, 0, 0.2, 0.2, 0.27, RUST);
    box(-0.04, 0.83, 0, 0.12, 0.035, 0.16, RUSTD);
    box(0.2, 0.66, 0, 0.012, 0.07, 0.12, atk ? WHITE : ORANGE, atk ? 3 : 1.6);
    box(0.203, 0.47, 0, 0.008, 0.02, 0.25, YELLOW, 0.3);
    box(0.1, 0.62, -0.35, 0.2, 0.06, 0.06, DARK); box(0.1, 0.62, 0.35, 0.2, 0.06, 0.06, DARK);
    box(0.31, 0.62, -0.35, 0.012, 0.035, 0.035, atk ? ORANGE : RUSTD, atk ? 3 : 0);
    box(0.31, 0.62, 0.35, 0.012, 0.035, 0.035, atk ? ORANGE : RUSTD, atk ? 3 : 0);
  }
  function boss(e, t, atk) {
    const y = 0.5 + Math.sin(t * 2) * 0.03;
    box(0, 0.9, 0, 0.03, 0.1, 0.03, DARK); box(-0.12, 0.92, 0.1, 0.02, 0.08, 0.02, DARK); box(-0.12, 0.92, -0.1, 0.02, 0.08, 0.02, DARK);
    box(0, y, 0, 0.25, 0.25, 0.25, PURPLE, 0.05, t * 0.8);
    box(0, y, 0, 0.2, 0.3, 0.2, VIOLET, 0.1, -t * 0.5);
    box(0.27, y, 0, 0.03, 0.1, 0.1, atk ? WHITE : MAGENTA, atk ? 4 : 2.4);
    for (let i = 0; i < 8; i++) {
      const a = t * 1.5 + i * 0.785;
      box(Math.cos(a) * 0.44, y + Math.sin(t * 2 + i) * 0.06, Math.sin(a) * 0.44, 0.045, 0.045, 0.045, i % 2 ? STEEL : MAGENTA, i % 2 ? 0 : 1.6, a);
    }
  }
  const ENEMY = { drone, guard, mech, boss };
  const WRECK = { drone: [STEEL, 7, 0.22], guard: [BLUE, 9, 0.28], mech: [RUST, 13, 0.4], boss: [VIOLET, 18, 0.55] };

  function item(it, t) {
    const a = Render.amb(it.x, it.y), spin = t * 1.8 + it.x * 3 + it.y, y = 0.2 + Math.sin(t * 2.4 + it.x + it.y) * 0.03;
    switch (it.type) {
      case 'medkit':
        ent(it.x, 0, it.y, spin, a);
        box(0, y, 0, 0.11, 0.08, 0.075, WHITE); box(0, y, 0, 0.113, 0.055, 0.02, RED, 0.6); box(0, y, 0, 0.113, 0.02, 0.055, RED, 0.6);
        break;
      case 'ammo': {
        const k = it.small ? 0.65 : 1;
        ent(it.x, 0, it.y, spin, a);
        box(0, y, 0, 0.07 * k, 0.1 * k, 0.07 * k, DARK); box(0, y, 0, 0.075 * k, 0.06 * k, 0.04 * k, YELLOW, 1.6); box(0, y + 0.11 * k, 0, 0.03 * k, 0.015, 0.03 * k, CYAN, 1.5);
        break;
      }
      case 'armor':
        ent(it.x, 0, it.y, spin, a);
        box(0, y + 0.03, 0, 0.025, 0.12, 0.1, KEYB, 0.5); box(0, y + 0.04, 0, 0.03, 0.07, 0.06, CYAN, 1.3); box(0, y - 0.1, 0, 0.025, 0.03, 0.05, KEYB, 0.5);
        break;
      case 'keyR': case 'keyB': {
        const c = it.type === 'keyR' ? RED : KEYB;
        ent(it.x, 0, it.y, spin, a);
        box(0, y + 0.04, 0, 0.1, 0.065, 0.012, c, 1.6); box(-0.04, y + 0.06, 0, 0.035, 0.02, 0.014, WHITE, 1);
        break;
      }
      case 'rifle':
        ent(it.x, 0, it.y, spin, a);
        box(0, y + 0.03, 0, 0.2, 0.035, 0.03, STEEL); box(0.1, y + 0.03, 0, 0.08, 0.02, 0.034, CYAN, 1.6); box(-0.12, y - 0.02, 0, 0.03, 0.05, 0.025, DARK);
        break;
      case 'plasma':
        ent(it.x, 0, it.y, spin, a);
        box(0, y + 0.03, 0, 0.18, 0.06, 0.06, GUNGREEN); box(0.05, y + 0.03, 0, 0.06, 0.064, 0.064, GREEN, 1.6); box(0.19, y + 0.03, 0, 0.02, 0.045, 0.045, DARK);
        break;
      case 'chip':
        ent(it.x, 0, it.y, spin, a);
        box(0, y + 0.02, 0, 0.07, 0.07, 0.012, GREEN, 1.3); box(0, y + 0.02, 0, 0.035, 0.035, 0.016, YELLOW, 1.2);
        break;
      case 'canister': {
        const hot = it.fuse >= 0 ? 0.6 : 0;
        ent(it.x, 0, it.y, 0, a, hot);
        box(0, 0.25, 0, 0.14, 0.25, 0.14, RED); box(0, 0.28, 0, 0.145, 0.05, 0.145, YELLOW, 0.2); box(0, 0.52, 0, 0.08, 0.02, 0.08, DARK);
        break;
      }
      case 'crate':
        ent(it.x, 0, it.y, 0, a);
        box(0, 0.26, 0, 0.3, 0.26, 0.3, SLATE); box(0, 0.26, 0, 0.305, 0.04, 0.305, ORANGE, 0.15); box(0, 0.52, 0, 0.27, 0.012, 0.27, DARK);
        break;
      case 'pillar':
        ent(it.x, 0, it.y, 0, a);
        box(0, 0.5, 0, 0.065, 0.42, 0.065, CYAN, 2.2);
        box(0, 0.04, 0, 0.16, 0.04, 0.16, DARK); box(0, 0.96, 0, 0.16, 0.04, 0.16, DARK);
        for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(x * 0.11, 0.5, z * 0.11, 0.015, 0.42, 0.015, DARK);
        break;
    }
  }

  // a játéktér összes mozgó eleme
  function world(ex, ey, ez) {
    const L = G.L, p = G.p, t = G.time;
    const fx = Math.cos(p.a), fz = Math.sin(p.a);
    const visible = (x, z) => { const dx = x - ex, dz = z - ez; return dx * dx + dz * dz < 1100 && dx * fx + dz * fz > -1.5; };
    for (const it of L.items) if (!it.gone && visible(it.x, it.y)) item(it, t);
    for (const e of L.enemies) {
      if (!visible(e.x, e.y)) continue;
      const a = Render.amb(e.x, e.y);
      if (e.state === 'dead') { ent(e.x, 0, e.y, e.face, a); const w = WRECK[e.type]; wreck(e, w[0], w[1], w[2]); continue; }
      ent(e.x, 0, e.y, e.face, a, e.state === 'pain' ? 0.7 : 0);
      ENEMY[e.type](e, t, e.state === 'atk');
    }
    for (const pr of L.proj) {
      const c = projCol[pr.kind];
      ent(pr.x, 0.5, pr.y, t * 7, FULL);
      box(0, 0, 0, 0.065, 0.065, 0.065, c, 3); box(0, 0, 0, 0.045, 0.09, 0.045, WHITE, 3, 0.785);
    }
    for (const pt of L.parts) {
      const s = pt.size * Math.min(1, pt.life / pt.max * 1.6);
      ent(pt.x, pt.y, pt.z, pt.rot, FULL);
      box(0, 0, 0, s, s, s, pt.col, pt.em);
    }
    if (G.tracerT > 0) {
      const len = Math.max(0.2, G.tracerDist - 0.45);
      ent(ex, ey - 0.06, ez, G.tracerAng, FULL);
      box(0.45 + len / 2, 0, 0.03, len / 2, 0.005, 0.005, weaponLight[p.cur], 4);
    }
  }

  // a kézben tartott fegyver, a kamerához rögzítve (K: a modell kicsinyítése a kamera elé)
  const K = 0.42, GUN = C(0x59626c), GUND = C(0x2e343a);
  const AX = 0.3, AY = -0.115, AZ = 0.115;
  function wb(lx, ly, lz, hx, hy, hz, col, em, yaw2) { box(AX + lx * K, AY + ly * K, AZ + lz * K, hx * K, hy * K, hz * K, col, em, yaw2); }
  function weapon(ex, ey, ez) {
    const p = G.p, w = WEAPONS[p.cur];
    if (G.state === 'dead') return;
    const bz = Math.sin(p.bob) * 0.02, by = -Math.abs(Math.cos(p.bob)) * 0.006;
    const firing = p.fireT > 0, rec = firing && w.kind !== 'melee' ? -0.06 : 0;
    ent(ex, ey + by, ez, p.a, Render.amb(p.x, p.y));
    const X = rec, Y = 0, Z = bz;
    switch (p.cur) {
      case 0: {
        const sw = p.cool > w.rate - 0.16 ? 1 : 0;
        const x = X + sw * 0.25, z = Z - sw * 0.15;
        wb(x - 0.02, Y - 0.03, z, 0.07, 0.022, 0.022, GUND);
        wb(x + 0.11, Y - 0.01, z, 0.08, 0.012, 0.012, GUN);
        wb(x + 0.2, Y - 0.01, z, 0.025, 0.02, 0.02, CYAN, sw ? 2.5 : 1);
        break;
      }
      case 1:
        wb(X + 0.04, Y, Z, 0.085, 0.03, 0.022, GUN);
        wb(X - 0.02, Y - 0.055, Z, 0.022, 0.04, 0.02, GUND);
        wb(X + 0.07, Y + 0.034, Z, 0.035, 0.005, 0.006, RED, 1);
        wb(X + 0.13, Y, Z, 0.008, 0.016, 0.012, GUND);
        if (firing) wb(X + 0.17, Y, Z, 0.03, 0.03, 0.03, RED, 3, G.time * 40);
        break;
      case 2:
        wb(X + 0.06, Y - 0.01, Z, 0.14, 0.04, 0.03, GUN);
        wb(X - 0.03, Y - 0.07, Z, 0.025, 0.04, 0.022, GUND);
        wb(X + 0.23, Y, Z - 0.013, 0.05, 0.011, 0.009, GUND); wb(X + 0.23, Y, Z + 0.013, 0.05, 0.011, 0.009, GUND);
        wb(X + 0.05, Y + 0.034, Z, 0.07, 0.006, 0.014, CYAN, 0.9);
        if (firing) wb(X + 0.31, Y, Z, 0.03, 0.035, 0.035, CYAN, 3, G.time * 40);
        break;
      case 3:
        wb(X + 0.06, Y - 0.02, Z + 0.02, 0.14, 0.06, 0.055, GUNGREEN);
        wb(X - 0.03, Y - 0.1, Z + 0.02, 0.03, 0.04, 0.025, GUND);
        wb(X + 0.22, Y - 0.02, Z + 0.02, 0.03, 0.045, 0.045, GUND);
        wb(X + 0.08, Y + 0.044, Z + 0.02, 0.06, 0.006, 0.03, GREEN, 1);
        wb(X + 0.252, Y - 0.02, Z + 0.02, 0.004, 0.03, 0.03, GREEN, firing ? 3 : 0.8);
        break;
    }
  }

  const projCol = { P: GREEN, E: ORANGE, B: MAGENTA };
  const weaponLight = [CYAN, RED, CYAN, GREEN];
  const burstCol = { drone: STEEL, guard: BLUE, mech: RUST, boss: MAGENTA, spark: YELLOW, fire: ORANGE };
  return { world, weapon, projCol, weaponLight, burstCol, ORANGE, YELLOW };
})();
