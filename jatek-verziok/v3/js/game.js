'use strict';
/* Néma Állomás – játékmenet, bemenet, menük (a megjelenítés a render.js dolga) */

const $ = id => document.getElementById(id);

/* ---------- mentés (verziózott, hibatűrő) ---------- */
const Save = {
  data: null,
  defaults() {
    return { v: SAVE_VERSION, unlocked: 0, run: null, best: {}, custom: [], times: {}, ach: {}, settings: { vol: 0.6, mus: 0.5, sens: 1, map: true, gfx: 'high', shake: true, bigsub: false } };
  },
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { d = null; }
    const def = this.defaults();
    if (!d || typeof d !== 'object' || d.v !== SAVE_VERSION) d = def;
    d.settings = Object.assign(def.settings, d.settings || {});
    if (!Array.isArray(d.custom)) d.custom = [];
    if (!d.best || typeof d.best !== 'object') d.best = {};
    if (typeof d.unlocked !== 'number') d.unlocked = 0;
    if (!d.times || typeof d.times !== 'object') d.times = {};
    if (!d.ach || typeof d.ach !== 'object') d.ach = {};
    this.data = d;
  },
  store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* privát mód: mentés nélkül megy */ } }
};

const G = {
  state: 'menu', L: null, p: null, diffIdx: 1, diff: DIFFS[1], levelIdx: 0, custom: null, snap: null,
  time: 0, par: 200, msgT: 0, tracerT: 0, tracerDist: 0, tracerAng: 0, frameN: 0, slow: 0, hadLock: false, shake: 0, kick: 0, swapT: 0, hitT: 0, dmgT: 0, dmgAng: 0, radioT: 0, radioQ: [], said: {}, noDmg: true, cp: null, def: null, resumeCp: false, pausedAt: 0, setBack: 's-main', helpBack: 's-main'
};
const IN = { keys: Object.create(null), mdx: 0, mfire: false, tfire: false, joyX: 0, joyY: 0, touch: false, joyId: -1, lookId: -1, lookX: 0, fireId: -1, fireX: 0, jox: 0, joy0: 0 };

/* ---------- pálya betöltése ---------- */
function mkEnemy(type, x, y) {
  return { type, x, y, hp: ENEMIES[type].hp * G.diff.hp, max: ENEMIES[type].hp * G.diff.hp, state: 'idle', t: 0, cool: 0, alert: false, see: false, losT: Math.random() * 0.2, walkT: Math.random(), fired: false, seed: Math.random() * 100, moving: false, hang: type === 'spider' ? 1 : 0, drop: false, strafe: Math.random() < 0.5 ? -1 : 1, sideT: 0, hitT: 0, phase: 1, face: ((Math.random() * 4) | 0) * Math.PI / 2 };
}
function parseLevel(def) {
  const rows = def.rows, h = rows.length;
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  const n = w * h;
  const L = {
    name: def.name, w, h, map: new Uint8Array(n), door: new Float32Array(n), dstate: new Uint8Array(n), dtimer: new Float32Array(n),
    block: new Uint8Array(n), seen: new Uint8Array(n), flow: new Int16Array(n), q: new Int32Array(n), active: [],
    enemies: [], items: [], proj: [], fx: [], parts: [], start: { x: 1.5, y: 1.5, a: 0 }, kills: 0, secrets: 0, totalSecrets: 0, boss: null, flowT: 0, turretsOff: false
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x] || '#', i = y * w + x;
    if (WALL_CH[ch]) { L.map[i] = WALL_CH[ch]; if (ch === 'S') L.totalSecrets++; }
    else if (ch in START_CH) L.start = { x: x + 0.5, y: y + 0.5, a: START_CH[ch] };
    else if (ENEMY_CH[ch]) { const e = mkEnemy(ENEMY_CH[ch], x + 0.5, y + 0.5); L.enemies.push(e); if (e.type === 'boss') L.boss = e; }
    else if (ITEM_CH[ch]) { const type = ITEM_CH[ch]; L.items.push({ type, x: x + 0.5, y: y + 0.5, gone: false, fuse: -1, small: false }); if (BLOCKING[type]) L.block[i] = 1; }
  }
  return L;
}
function freshInv(idx) {
  return { hp: 100, armor: 0, ammo: idx > 0 ? 60 : 40, weapons: [true, true, idx >= 3, idx >= 5], cur: 1, score: 0 };
}
function beginLevel(def) {
  G.L = parseLevel(def);
  const s = G.snap, st = G.L.start;
  G.p = { x: st.x, y: st.y, a: st.a, hp: s.hp, armor: s.armor, ammo: s.ammo, weapons: s.weapons.slice(), cur: s.cur, score: s.score, keyR: false, keyB: false, cool: 0, fireT: 0, bob: 0, hurtT: 0, pickT: 0 };
  G.time = 0; G.par = def.par || 240; G.msgT = 0; G.tracerT = 0; G.def = def;
  G.shake = G.kick = G.swapT = G.hitT = G.dmgT = G.radioT = 0; G.radioQ = []; G.said = {}; G.noDmg = true; G.lowT = 0;
  $('msg').textContent = ''; $('radio').classList.add('hidden');
  computeFlow();
  Render.buildLevel(G.L, def.theme);
}

/* ---------- ütközés, rálátás ---------- */
function wallSolid(x, y) {
  const L = G.L;
  if (x < 0 || y < 0 || x >= L.w || y >= L.h) return true;
  const i = y * L.w + x, t = L.map[i];
  if (t === 0) return false;
  if (t >= 10) return L.door[i] < 0.5;
  return true;
}
function solidAt(x, y) {
  const L = G.L;
  if (x < 0 || y < 0 || x >= L.w || y >= L.h) return true;
  const i = y * L.w + x, t = L.map[i];
  if (t === 0) return L.block[i] !== 0;
  if (t >= 10) return L.door[i] < 0.85;
  return true;
}
function canStand(x, y, r) {
  return !(solidAt((x - r) | 0, (y - r) | 0) || solidAt((x + r) | 0, (y - r) | 0) || solidAt((x - r) | 0, (y + r) | 0) || solidAt((x + r) | 0, (y + r) | 0));
}
function los(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.hypot(dx, dy) / 0.2);
  for (let i = 1; i < n; i++) if (wallSolid((x0 + dx * i / n) | 0, (y0 + dy * i / n) | 0)) return false;
  return true;
}
function rayWall(x, y, c, s, max) {
  for (let d = 0.05; d < max; d += 0.05) if (wallSolid((x + c * d) | 0, (y + s * d) | 0)) return d;
  return max;
}
function computeFlow() {
  const L = G.L, w = L.w, n = w * L.h, f = L.flow, q = L.q, map = L.map;
  f.fill(-1);
  let qh = 0, qt = 0;
  const s = (G.p.y | 0) * w + (G.p.x | 0);
  f[s] = 0; q[qt++] = s;
  while (qh < qt) {
    const i = q[qh++], d = f[i] + 1, x = i % w;
    for (let k = 0; k < 4; k++) {
      let j;
      if (k === 0) { if (x === 0) continue; j = i - 1; }
      else if (k === 1) { if (x === w - 1) continue; j = i + 1; }
      else if (k === 2) { if (i < w) continue; j = i - w; }
      else { if (i >= n - w) continue; j = i + w; }
      if (f[j] >= 0) continue;
      const t = map[j];
      if (t === 0 ? L.block[j] : (t === T_DOOR ? false : (t >= 10 ? L.door[j] <= 0.85 : true))) continue;
      f[j] = d; q[qt++] = j;
    }
  }
}

/* ---------- ajtók ---------- */
function tileFree(i) {
  const L = G.L, cx = i % L.w + 0.5, cy = (i / L.w | 0) + 0.5, p = G.p;
  if (Math.abs(p.x - cx) < 0.8 && Math.abs(p.y - cy) < 0.8) return false;
  for (const e of L.enemies) if (e.state !== 'dead' && Math.abs(e.x - cx) < 0.8 && Math.abs(e.y - cy) < 0.8) return false;
  return true;
}
function openDoor(i, byPlayer) {
  const L = G.L, t = L.map[i], p = G.p;
  if (byPlayer) {
    if (t === T_DOOR_R && !p.keyR) { msg('Piros kulcskártya kell!'); SFX.play('deny'); return; }
    if (t === T_DOOR_B && !p.keyB) { msg('Kék kulcskártya kell!'); SFX.play('deny'); return; }
  }
  const st = L.dstate[i];
  const near = Math.abs(p.x - i % L.w) + Math.abs(p.y - (i / L.w | 0)) < 12;
  if (st === 0 || st === 3) {
    if (st === 0) L.active.push(i);
    L.dstate[i] = 1;
    if (near) SFX.play('door');
    if (t === T_SECRET && st === 0) { L.secrets++; p.score += 250; msg('Titkos kamra!'); SFX.play('secret'); radio('secret'); }
  } else if (byPlayer && st === 2 && t !== T_SECRET && tileFree(i)) {
    L.dstate[i] = 3; L.active.indexOf(i) < 0 && L.active.push(i); SFX.play('door');
  }
}
function updateDoors(dt) {
  const L = G.L;
  for (let k = L.active.length - 1; k >= 0; k--) {
    const i = L.active[k], st = L.dstate[i];
    if (st === 1) {
      L.door[i] += dt * 1.7;
      if (L.door[i] >= 1) { L.door[i] = 1; L.dstate[i] = 2; L.dtimer[i] = 4; }
    } else if (st === 2) {
      if (L.map[i] === T_SECRET) { L.active.splice(k, 1); continue; }
      L.dtimer[i] -= dt;
      if (L.dtimer[i] <= 0) { if (tileFree(i)) L.dstate[i] = 3; else L.dtimer[i] = 1; }
    } else if (st === 3) {
      if (!tileFree(i)) { L.dstate[i] = 1; continue; }
      L.door[i] -= dt * 1.7;
      if (L.door[i] <= 0) { L.door[i] = 0; L.dstate[i] = 0; L.active.splice(k, 1); }
    } else L.active.splice(k, 1);
  }
}
function useAction() {
  const L = G.L, p = G.p, c = Math.cos(p.a), s = Math.sin(p.a);
  for (const d of [0.5, 0.9, 1.3]) {
    const x = (p.x + c * d) | 0, y = (p.y + s * d) | 0;
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) return;
    const i = y * L.w + x, t = L.map[i];
    if (t === 0) {
      const term = L.items.find(it => it.type === 'terminal' && (it.x | 0) === x && (it.y | 0) === y);
      if (!term) continue;
      if (L.turretsOff) msg('A tornyok már ki vannak kapcsolva.');
      else {
        L.turretsOff = true; SFX.play('power'); msg('Tornyok kikapcsolva');
        for (const e of L.enemies) if (e.type === 'turret' && e.state !== 'dead') { e.state = 'idle'; burst(e.x, 0.4, e.y, 6, 1.5, FX_COL.spark, 0.015, 2.5, 0.4); }
        award('hacker'); radio('term'); checkpoint();
      }
      return;
    }
    if (t === T_EXIT) {
      if (L.boss && L.boss.state !== 'dead') { msg('A lift zárolva, amíg a MAG aktív!'); SFX.play('deny'); }
      else levelDone();
    } else if (t >= 10) openDoor(i, true);
    return;
  }
}

/* ---------- harc ---------- */
function msg(text) { $('msg').textContent = text; G.msgT = 2.6; }
// térbeli hang: a forrás iránya és távolsága szerint szól
function sfxAt(name, x, y) {
  const p = G.p, dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
  if (d > 18) return;
  const pan = d < 0.4 ? 0 : Math.max(-0.9, Math.min(0.9, (-dx * Math.sin(p.a) + dy * Math.cos(p.a)) / d));
  SFX.play(name, pan, Math.max(0.12, 1 - d / 18));
}
function shake(v) { if (Save.data.settings.shake) G.shake = Math.min(1.2, Math.max(G.shake, v)); }
// rádióüzenet a technikustól (pályánként egyszer, feliratként)
function radio(key) {
  const r = G.def && G.def.radio;
  if (!r || !r[key] || G.said[key]) return;
  G.said[key] = 1; G.radioQ.push(r[key]);
}
function award(id) {
  const a = Save.data.ach;
  if (a[id]) return;
  const def = ACHS.find(x => x[0] === id);
  if (!def) return;
  a[id] = 1; Save.store();
  msg('Teljesítmény: ' + def[1]); SFX.play('secret');
}
function freeNear(x, y) {
  for (let k = 0; k < 24; k++) {
    const a = Math.random() * 6.283, d = 1 + Math.random() * 2, nx = x + Math.cos(a) * d, ny = y + Math.sin(a) * d;
    if (canStand(nx, ny, 0.32) && los(x, y, nx, ny)) return [nx, ny];
  }
  return null;
}
function alertEnemy(e) {
  if (e.alert || e.state === 'dead') return;
  e.alert = true; e.cool = 0.4 + Math.random() * 0.6;
  sfxAt({ drone: 'aDrone', guard: 'aGuard', mech: 'aMech', spider: 'aSpider', turret: 'aTurret', boss: 'aBoss' }[e.type], e.x, e.y);
  if (e.type === 'boss') { msg('A MAG észrevett!'); radio('boss'); checkpoint(); }
}
function burst(x, y, z, n, speed, col, size, em, life) {
  const P = G.L.parts;
  for (let i = 0; i < n && P.length < 240; i++) {
    const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.6), m = life * (0.6 + Math.random() * 0.6);
    P.push({ x, y, z, vx: Math.cos(a) * s, vy: (Math.random() * 1.6 - 0.3) * s, vz: Math.sin(a) * s, life: m, max: m, size: size * (0.6 + Math.random() * 0.8), col, em, rot: Math.random() * 6 });
  }
}
function flash(x, y, small, col) { G.L.fx.push({ x, y, t: 0, small, dur: small ? 0.18 : 0.42, col }); }
function damageEnemy(e, d) {
  if (e.state === 'dead') return;
  const L = G.L, def = ENEMIES[e.type];
  let crit = false;
  if (e.type === 'mech' && e.state === 'atk') { d *= 2; crit = true; } // töltés közben nyitva a páncél
  e.hp -= d; e.hitT = 0.12; G.hitT = crit ? 0.25 : 0.12;
  if (e.hang > 0) e.drop = true;
  alertEnemy(e);
  if (e === L.boss && e.hp > 0) {
    const ph = e.hp < e.max * 0.33 ? 3 : e.hp < e.max * 0.66 ? 2 : 1;
    if (ph > e.phase) {
      e.phase = ph; shake(0.8); SFX.play('aBoss');
      msg(ph === 2 ? 'A MAG erősítést hív!' : 'A MAG magja szabadon!'); radio('phase' + ph);
      for (let k = 0; k < 2; k++) {
        const f = freeNear(e.x, e.y);
        if (!f) continue;
        const n = mkEnemy(ph === 2 ? 'drone' : 'spider', f[0], f[1]);
        n.hang = 0; n.alert = true; L.enemies.push(n);
        flash(f[0], f[1], true, FX_COL.B);
      }
    }
  }
  if (e.hp <= 0) {
    if (crit) award('crit');
    e.state = 'dead'; e.t = 0; L.kills++; G.p.score += def.score;
    sfxAt(e.type === 'spider' ? 'squish' : e.type === 'drone' || e.type === 'guard' ? 'die' : 'boom', e.x, e.y);
    if (e.type === 'mech' || e.type === 'boss') shake(e.type === 'boss' ? 1.2 : 0.5);
    if (e.type === 'guard' && Math.random() < 0.4) L.items.push({ type: 'ammo', x: e.x, y: e.y, gone: false, fuse: -1, small: true });
    burst(e.x, 0.5, e.y, e.type === 'boss' ? 40 : 16, 3.2, FX_COL[e.type], 0.045, 0.3, 0.9);
    burst(e.x, 0.5, e.y, 8, 2.4, FX_COL.fire, 0.03, 2.5, 0.5);
    flash(e.x, e.y, e.type !== 'mech' && e.type !== 'boss', FX_COL.orange);
    if (e === L.boss) { msg('A MAG megsemmisült! Irány a lift!'); radio('bossdead'); award('mag'); }
  } else {
    SFX.play(crit ? 'crit' : 'hit');
    if (crit && G.msgT <= 0) msg('Gyenge pont!');
    burst(e.x, 0.5, e.y, crit ? 9 : 4, 2.2, FX_COL.spark, 0.02, 2.5, 0.3);
    if (Math.random() < def.pain) { e.state = 'pain'; e.t = 0.18; }
  }
}
function damagePlayer(d, sx, sy) {
  const p = G.p;
  if (G.state !== 'play') return;
  d *= G.diff.dmg;
  G.noDmg = false; shake(Math.min(0.9, 0.25 + d * 0.03));
  if (sx !== undefined) { G.dmgT = 0.9; G.dmgAng = Math.atan2(sy - p.y, sx - p.x) - p.a; }
  if (p.armor > 0) { const ab = Math.min(p.armor, d * 0.5); p.armor -= ab; d -= ab; }
  p.hp -= d; p.hurtT = 0.35;
  SFX.play('hurt');
  if (p.hp <= 0) {
    p.hp = 0; G.state = 'dead';
    unlockPointer(); hud(); Render.draw(); SFX.intensity(0);
    $('b-cp').classList.toggle('hidden', !G.cp);
    showScreen('s-dead', true);
  }
}
function explode(x, y, rad, dmg, playerMul) {
  const L = G.L, p = G.p;
  flash(x, y, false, FX_COL.orange);
  burst(x, 0.45, y, 22, 4.2, FX_COL.fire, 0.04, 2.8, 0.6);
  sfxAt('boom', x, y);
  const k0 = L.kills;
  shake(Math.max(0, 0.9 - Math.hypot(p.x - x, p.y - y) * 0.12));
  for (const e of L.enemies) {
    if (e.state === 'dead') continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < rad && los(x, y, e.x, e.y)) damageEnemy(e, dmg * (1 - d / rad * 0.7));
  }
  for (const it of L.items) {
    if (it.gone || it.type !== 'canister' || it.fuse >= 0) continue;
    if (Math.hypot(it.x - x, it.y - y) < rad) it.fuse = 0.12;
  }
  if (L.kills - k0 >= 3) award('boom');
  const pd = Math.hypot(p.x - x, p.y - y);
  if (pd < rad && los(x, y, p.x, p.y)) damagePlayer(dmg * (1 - pd / rad * 0.7) * playerMul, x, y);
}
function hitscan(ang, range, rad) {
  const p = G.p, L = G.L, c = Math.cos(ang), s = Math.sin(ang);
  let bt = rayWall(p.x, p.y, c, s, range), enemy = null, can = null;
  for (const e of L.enemies) {
    if (e.state === 'dead') continue;
    const dx = e.x - p.x, dy = e.y - p.y, t = dx * c + dy * s;
    if (t <= 0 || t >= bt) continue;
    if (Math.abs(dx * s - dy * c) < ENEMIES[e.type].r + rad) { enemy = e; can = null; bt = t; }
  }
  for (const it of L.items) {
    if (it.gone || it.type !== 'canister') continue;
    const dx = it.x - p.x, dy = it.y - p.y, t = dx * c + dy * s;
    if (t <= 0 || t >= bt) continue;
    if (Math.abs(dx * s - dy * c) < 0.3 + rad) { can = it; enemy = null; bt = t; }
  }
  return { enemy, can, dist: bt };
}
function spawnProj(x, y, a, speed, dmg, fp, kind) {
  const c = Math.cos(a), s = Math.sin(a);
  G.L.proj.push({ x: x + c * 0.4, y: y + s * 0.4, vx: c * speed, vy: s * speed, dmg, fp, kind, life: 5 });
}
function selectWeapon(n) {
  const p = G.p;
  if (p.weapons[n] && p.cur !== n) { p.cur = n; p.cool = Math.max(p.cool, 0.22); G.swapT = 0.2; SFX.play('swap'); }
}
function nextWeapon(dir) {
  const p = G.p;
  for (let k = 1; k <= 4; k++) { const n = (p.cur + dir * k + 8) % 4; if (p.weapons[n]) { selectWeapon(n); return; } }
}
function fire() {
  const p = G.p, L = G.L, w = WEAPONS[p.cur];
  if (w.ammo > p.ammo) {
    msg('Elfogyott az energia!');
    let n = 0;
    for (let k = 3; k > 0; k--) if (p.weapons[k] && WEAPONS[k].ammo <= p.ammo) { n = k; break; }
    p.cur = n; p.cool = 0.3; G.swapT = 0.2;
    return;
  }
  p.ammo -= w.ammo; p.cool = w.rate; p.fireT = 0.1;
  G.kick = [0.5, 0.8, 0.45, 1.6][p.cur];
  if (p.cur === 3) shake(0.3);
  SFX.play(w.sfx);
  const dmg = w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0]);
  if (w.kind === 'melee') {
    const h = hitscan(p.a, 1.4, 0.35);
    if (h.enemy) damageEnemy(h.enemy, dmg); else if (h.can) h.can.fuse = 0.05;
    return;
  }
  if (w.kind === 'hit') {
    const ang = p.a + (Math.random() - 0.5) * w.spread, h = hitscan(ang, 40, 0.05);
    if (h.enemy) damageEnemy(h.enemy, dmg);
    else if (h.can) h.can.fuse = 0.05;
    else burst(p.x + Math.cos(ang) * (h.dist - 0.08), 0.5, p.y + Math.sin(ang) * (h.dist - 0.08), 3, 1.6, FX_COL.spark, 0.015, 2.5, 0.25);
    G.tracerT = 0.05; G.tracerDist = h.dist; G.tracerAng = ang;
  } else spawnProj(p.x, p.y, p.a, 11, dmg, true, 'P');
  // a lövés zaja felriasztja a közeli ellenfeleket
  for (const e of L.enemies) {
    if (e.alert || e.state === 'dead') continue;
    const f = L.flow[(e.y | 0) * L.w + (e.x | 0)];
    if (f >= 0 && f < 11) alertEnemy(e);
  }
}

/* ---------- ellenfelek ---------- */
function enemyAttack(e, def, dist) {
  const p = G.p, dm = def.dmg * (0.7 + Math.random() * 0.6);
  if (def.kind === 'melee') {
    sfxAt('zap', e.x, e.y);
    if (dist < def.range + 0.3) damagePlayer(dm, e.x, e.y);
  } else if (def.kind === 'hit') {
    sfxAt(e.type === 'turret' ? 'tshot' : 'eshot', e.x, e.y);
    if (!e.see) return;
    const ch = Math.max(0.15, Math.min(0.85, 0.9 - dist * 0.06));
    if (Math.random() < ch) damagePlayer(dm, e.x, e.y);
    else burst(p.x + (Math.random() - 0.5), 0.5, p.y + (Math.random() - 0.5), 2, 1.4, FX_COL.spark, 0.012, 2.5, 0.2);
  } else {
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    sfxAt('eproj', e.x, e.y);
    if (def.kind === 'boss') {
      // három fázis, mindegyik más támadásmintával
      e.alt = !e.alt;
      if (e.phase === 3 && e.alt) for (let k = 0; k < 10; k++) spawnProj(e.x, e.y, a + k * 0.6283, 5.5, dm, false, 'B');
      else if (e.phase >= 2) for (const o of [-0.4, -0.2, 0, 0.2, 0.4]) spawnProj(e.x, e.y, a + o, 8, dm, false, 'B');
      else for (const o of [-0.22, 0, 0.22]) spawnProj(e.x, e.y, a + o, 7, dm, false, 'B');
    } else spawnProj(e.x, e.y, a, 6, dm, false, 'E');
  }
}
function updateEnemy(e, dt) {
  const L = G.L, p = G.p, def = ENEMIES[e.type];
  if (e.state === 'dead') { e.t += dt; return; }
  e.moving = false;
  if (e.hitT > 0) e.hitT -= dt;
  if (e.type === 'turret' && L.turretsOff) return;
  const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy);
  e.losT -= dt;
  if (e.losT <= 0) { e.losT = 0.15 + Math.random() * 0.1; e.see = dist < 16 && los(e.x, e.y, p.x, p.y); }
  if (e.hang > 0) { // a pók a mennyezeten les, és csak közelről ereszkedik le
    if (!e.drop) { if (e.see && dist < 3.4) { e.drop = true; alertEnemy(e); radio('spider'); } return; }
    e.hang = Math.max(0, e.hang - dt * 3.2); e.face = Math.atan2(dy, dx);
    return;
  }
  if (!e.alert) { if (e.see && dist < 13) alertEnemy(e); else return; }
  e.face = Math.atan2(dy, dx);
  if (e.state === 'pain') { e.t -= dt; if (e.t <= 0) e.state = 'walk'; return; }
  e.cool -= dt;
  if (e.state === 'atk') {
    e.t -= dt;
    if (!e.fired && e.t <= def.atk * 0.5) { e.fired = true; enemyAttack(e, def, dist); }
    if (e.t <= 0) { e.state = 'walk'; if (e.type === 'guard') { e.sideT = 0.5; e.strafe = Math.random() < 0.5 ? -1 : 1; } }
    return;
  }
  e.state = 'walk';
  if (e.see && dist < def.range && e.cool <= 0) {
    e.state = 'atk'; e.t = def.atk; e.fired = false;
    e.cool = def.cool * (0.7 + Math.random() * 0.6) * (e.phase === 3 ? 0.6 : e.phase === 2 ? 0.8 : 1);
    if (e.type === 'mech') sfxAt('charge', e.x, e.y);
    return;
  }
  if (def.fixed) return;
  const px = -dy / Math.max(dist, 0.01), py = dx / Math.max(dist, 0.01); // oldalirány a játékoshoz képest
  if (e.sideT > 0) { // az őrrobot lövés után oldalra lép
    e.sideT -= dt;
    const sp = def.speed * 1.5 * dt * e.strafe;
    if (canStand(e.x + px * sp, e.y + py * sp, def.r)) { e.x += px * sp; e.y += py * sp; e.moving = true; e.walkT += dt; }
    else e.strafe = -e.strafe;
    return;
  }
  if (e.see && dist < Math.max(def.keep, 0.7)) return; // távolsági: megáll és céloz; közelharci: már odaért
  let tx, ty;
  if (e.see && dist < 2.2) { tx = p.x; ty = p.y; }
  else {
    const cx = e.x | 0, cy = e.y | 0, w = L.w;
    let best = L.flow[cy * w + cx], bx = -1, by = -1;
    if (best < 0) best = 32000;
    const nb = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
    for (const [nx, ny] of nb) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= L.h) continue;
      const v = L.flow[ny * w + nx];
      if (v >= 0 && v < best) { best = v; bx = nx; by = ny; }
    }
    if (bx < 0) { if (!e.see) return; tx = p.x; ty = p.y; }
    else {
      const j = by * w + bx;
      if (L.map[j] === T_DOOR && L.door[j] < 0.85) openDoor(j, false);
      tx = bx + 0.5; ty = by + 0.5;
    }
  }
  let mx = tx - e.x, my = ty - e.y, ml = Math.hypot(mx, my);
  if (ml < 0.01) return;
  mx /= ml; my /= ml;
  if (e.type === 'drone' && e.see && dist < 5 && dist > 1.2) { // a drón ívben, oldalazva közelít
    e.sideT -= dt;
    if (e.sideT < -1.1) { e.sideT = 0; e.strafe = -e.strafe; }
    mx += px * 0.9 * e.strafe; my += py * 0.9 * e.strafe;
    ml = Math.hypot(mx, my); mx /= ml; my /= ml;
  }
  const sp = def.speed * (e.phase === 3 ? 1.5 : 1) * dt, vx = mx * sp, vy = my * sp;
  if (canStand(e.x + vx, e.y, def.r)) { e.x += vx; e.moving = true; }
  if (canStand(e.x, e.y + vy, def.r)) { e.y += vy; e.moving = true; }
  e.walkT += dt;
}
function separateEnemies() {
  const es = G.L.enemies;
  for (let i = 0; i < es.length; i++) {
    const a = es[i];
    if (a.state === 'dead' || !a.alert || a.hang > 0 || a.type === 'turret') continue;
    for (let j = i + 1; j < es.length; j++) {
      const b = es[j];
      if (b.state === 'dead' || b.hang > 0 || b.type === 'turret') continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > 0.001 && d < 0.6) {
        const k = (0.6 - d) / d * 0.5, px = dx * k, py = dy * k;
        if (canStand(a.x - px, a.y - py, 0.3)) { a.x -= px; a.y -= py; }
        if (canStand(b.x + px, b.y + py, 0.3)) { b.x += px; b.y += py; }
      }
    }
  }
}

/* ---------- lövedékek, tárgyak ---------- */
function updateProj(dt) {
  const L = G.L, p = G.p;
  for (let k = L.proj.length - 1; k >= 0; k--) {
    const pr = L.proj[k];
    const sp = Math.hypot(pr.vx, pr.vy), n = Math.max(1, Math.ceil(sp * dt / 0.12));
    let hit = false;
    pr.life -= dt;
    for (let s = 0; s < n && !hit; s++) {
      const ox = pr.x, oy = pr.y;
      pr.x += pr.vx * dt / n; pr.y += pr.vy * dt / n;
      if (wallSolid(pr.x | 0, pr.y | 0)) { pr.x = ox; pr.y = oy; hit = true; break; }
      if (pr.fp) {
        for (const e of L.enemies) if (e.state !== 'dead' && Math.hypot(e.x - pr.x, e.y - pr.y) < ENEMIES[e.type].r + 0.15) { hit = true; break; }
        if (!hit) for (const it of L.items) if (!it.gone && it.type === 'canister' && Math.hypot(it.x - pr.x, it.y - pr.y) < 0.4) { hit = true; break; }
      } else if (Math.hypot(p.x - pr.x, p.y - pr.y) < 0.32) {
        damagePlayer(pr.dmg, pr.x - pr.vx, pr.y - pr.vy); hit = true;
      }
    }
    if (hit || pr.life <= 0) {
      L.proj.splice(k, 1);
      if (pr.fp) explode(pr.x, pr.y, 1.5, pr.dmg, 0.3);
      else { flash(pr.x, pr.y, true, FX_COL[pr.kind]); burst(pr.x, 0.5, pr.y, 5, 1.8, FX_COL[pr.kind], 0.02, 2.5, 0.3); }
    }
  }
}
function pickup(it) {
  const p = G.p;
  switch (it.type) {
    case 'medkit': if (p.hp >= 100) return; p.hp = Math.min(100, p.hp + 25); msg('Elsősegély +25'); SFX.play('pick'); break;
    case 'ammo': {
      if (p.ammo >= MAX_AMMO) return;
      const n = Math.round((it.small ? 6 : 20) * G.diff.ammo);
      p.ammo = Math.min(MAX_AMMO, p.ammo + n); msg('Energiacella +' + n); SFX.play('pick'); break;
    }
    case 'armor': if (p.armor >= 100) return; p.armor = Math.min(100, p.armor + 50); msg('Pajzs +50'); SFX.play('pick'); break;
    case 'keyR': p.keyR = true; msg('Piros kulcskártya'); SFX.play('key'); radio('keyR'); it.gone = true; checkpoint(); break;
    case 'keyB': p.keyB = true; msg('Kék kulcskártya'); SFX.play('key'); radio('keyB'); it.gone = true; checkpoint(); break;
    case 'rifle': p.weapons[2] = true; p.cur = 2; p.ammo = Math.min(MAX_AMMO, p.ammo + 20); msg('Impulzuskarabély!'); SFX.play('weapon'); break;
    case 'plasma': p.weapons[3] = true; p.cur = 3; p.ammo = Math.min(MAX_AMMO, p.ammo + 20); msg('Plazmaágyú!'); SFX.play('weapon'); break;
    case 'chip': p.score += 500; msg('Adatchip +500'); SFX.play('pick'); break;
    default: return;
  }
  it.gone = true; p.pickT = 0.25;
}
function updateItems(dt) {
  const L = G.L, p = G.p;
  for (const it of L.items) {
    if (it.gone) continue;
    if (it.fuse >= 0) {
      it.fuse -= dt;
      if (it.fuse < 0) { it.gone = true; L.block[(it.y | 0) * L.w + (it.x | 0)] = 0; explode(it.x, it.y, 2.2, 90, 0.5); }
      continue;
    }
    if (BLOCKING[it.type]) continue;
    if (Math.abs(it.x - p.x) < 0.55 && Math.abs(it.y - p.y) < 0.55) pickup(it);
  }
  for (let k = L.fx.length - 1; k >= 0; k--) { const f = L.fx[k]; f.t += dt; if (f.t > f.dur) L.fx.splice(k, 1); }
  const P = L.parts;
  for (let k = P.length - 1; k >= 0; k--) {
    const q = P[k];
    q.life -= dt;
    if (q.life <= 0) { P[k] = P[P.length - 1]; P.pop(); continue; }
    q.vy -= 6 * dt;
    const nx = q.x + q.vx * dt, nz = q.z + q.vz * dt;
    if (wallSolid(nx | 0, nz | 0)) { q.vx *= -0.3; q.vz *= -0.3; } else { q.x = nx; q.z = nz; }
    q.y += q.vy * dt;
    if (q.y < q.size) { q.y = q.size; q.vy *= -0.4; q.vx *= 0.6; q.vz *= 0.6; }
    else if (q.y > 0.98) { q.y = 0.98; q.vy = -Math.abs(q.vy) * 0.4; }
  }
}
// a minitérképhez: amit a játékos lát, az felkerül a térképre
function scanSeen() {
  const L = G.L, p = G.p;
  for (let k = -12; k <= 12; k++) {
    const a = p.a + k * 0.075, c = Math.cos(a), s = Math.sin(a);
    for (let d = 0; d < 18; d += 0.3) {
      const x = (p.x + c * d) | 0, y = (p.y + s * d) | 0;
      if (x < 0 || y < 0 || x >= L.w || y >= L.h) break;
      const i = y * L.w + x, t = L.map[i];
      L.seen[i] = 1;
      if (t !== 0 && !(t >= 10 && L.door[i] > 0.5)) break;
    }
  }
}

/* ---------- játékos ---------- */
function updatePlayer(dt) {
  const p = G.p, K = IN.keys, sens = Save.data.settings.sens;
  let f = 0, s = 0;
  if (K.KeyW || K.ArrowUp) f += 1;
  if (K.KeyS || K.ArrowDown) f -= 1;
  if (K.KeyA) s -= 1;
  if (K.KeyD) s += 1;
  if (K.ArrowLeft) p.a -= 2.6 * dt;
  if (K.ArrowRight) p.a += 2.6 * dt;
  f -= IN.joyY; s += IN.joyX;
  p.a += IN.mdx * 0.0028 * sens; IN.mdx = 0;
  const len = Math.hypot(f, s);
  if (len > 1) { f /= len; s /= len; }
  if (len > 0.05) {
    const c = Math.cos(p.a), sn = Math.sin(p.a), sp = 3.6 * dt;
    const dx = (c * f - sn * s) * sp, dy = (sn * f + c * s) * sp;
    let okx = canStand(p.x + dx, p.y, 0.25), oky = canStand(p.x, p.y + dy, 0.25);
    for (const e of G.L.enemies) {
      if (e.state === 'dead') continue;
      const cur = Math.hypot(e.x - p.x, e.y - p.y);
      if (cur > 1.2) continue;
      if (Math.hypot(e.x - p.x - dx, e.y - p.y) < 0.5 && Math.hypot(e.x - p.x - dx, e.y - p.y) < cur) okx = false;
      if (Math.hypot(e.x - p.x, e.y - p.y - dy) < 0.5 && Math.hypot(e.x - p.x, e.y - p.y - dy) < cur) oky = false;
    }
    if (okx) p.x += dx;
    if (oky && canStand(p.x, p.y + dy, 0.25)) p.y += dy;
    p.bob += dt * 9 * Math.min(1, len);
  }
  if (p.cool > 0) p.cool -= dt;
  if (p.fireT > 0) p.fireT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.pickT > 0) p.pickT -= dt;
  if ((IN.mfire || IN.tfire || K.ControlLeft || K.ControlRight || K.KeyF) && p.cool <= 0) fire();
}
function update(dt) {
  const L = G.L;
  G.time += dt;
  updatePlayer(dt);
  updateDoors(dt);
  L.flowT -= dt;
  if (L.flowT <= 0) { L.flowT = 0.3; computeFlow(); }
  for (const e of L.enemies) { updateEnemy(e, dt); if (G.state !== 'play') return; }
  separateEnemies();
  updateProj(dt);
  if (G.state !== 'play') return;
  updateItems(dt);
  if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) $('msg').textContent = ''; }
  if (G.tracerT > 0) G.tracerT -= dt;
  G.shake = Math.max(0, G.shake - dt * 2.8); G.kick = Math.max(0, G.kick - dt * 9);
  if (G.swapT > 0) G.swapT -= dt;
  if (G.hitT > 0) G.hitT -= dt;
  if (G.dmgT > 0) G.dmgT -= dt;
  if (G.p.hp < 30) radio('low');
  // rádió: egyszerre egy üzenet, a többi sorban vár
  const rb = $('radio');
  if (G.radioT > 0) { G.radioT -= dt; if (G.radioT <= 0) rb.classList.add('hidden'); }
  else if (G.radioQ.length) {
    const tx = G.radioQ.shift();
    $('radio-text').textContent = tx; rb.classList.remove('hidden');
    G.radioT = 3 + tx.length * 0.055; SFX.play('radio');
  }
  // a zene a közeli, éber ellenfelek számával erősödik
  G.musT = (G.musT || 0) - dt;
  if (G.musT <= 0) {
    G.musT = 0.4;
    let n = 0;
    for (const e of L.enemies) if (e.alert && e.state !== 'dead' && !(e.type === 'turret' && L.turretsOff) && Math.abs(e.x - G.p.x) + Math.abs(e.y - G.p.y) < 14) n += e.type === 'boss' ? 3 : 1;
    SFX.intensity(n / 3);
  }
}
/* ---------- ellenőrzőpont: a pálya állapota kulcsfontosságú pillanatokban mentődik ---------- */
function checkpoint() {
  const L = G.L, p = G.p;
  if (G.state !== 'play' || p.hp <= 0) return;
  const open = [];
  for (let i = 0; i < L.map.length; i++) if (L.map[i] === T_SECRET && L.dstate[i] !== 0) open.push(i);
  G.cp = {
    t: G.time, noDmg: G.noDmg, said: Object.assign({}, G.said), kills: L.kills, secrets: L.secrets, off: L.turretsOff, open,
    p: { x: p.x, y: p.y, a: p.a, hp: Math.ceil(p.hp), armor: Math.ceil(p.armor), ammo: p.ammo, weapons: p.weapons.slice(), cur: p.cur, score: p.score, keyR: p.keyR, keyB: p.keyB },
    en: L.enemies.map(e => [e.type, +e.x.toFixed(2), +e.y.toFixed(2), Math.ceil(e.hp), e.state === 'dead' ? 1 : 0, e.alert ? 1 : 0, e.hang > 0 ? 1 : 0, e.phase]),
    it: L.items.map(it => [it.type, it.x, it.y, it.gone ? 1 : 0, it.small ? 1 : 0])
  };
  if (!G.custom && Save.data.run) { Save.data.run.cp = G.cp; Save.store(); }
  if (G.msgT <= 0) msg('Ellenőrzőpont mentve');
}
function restoreCheckpoint(c) {
  const L = G.L, p = G.p;
  try {
    Object.assign(p, c.p); p.weapons = c.p.weapons.slice();
    G.time = c.t; G.noDmg = c.noDmg; G.said = Object.assign({}, c.said);
    L.kills = c.kills; L.secrets = c.secrets; L.turretsOff = !!c.off;
    for (const i of c.open) { L.door[i] = 1; L.dstate[i] = 2; }
    L.enemies = c.en.map(a => {
      const e = mkEnemy(a[0], a[1], a[2]);
      e.hp = a[3]; e.alert = !!a[5]; e.hang = a[6] ? 1 : 0; e.phase = a[7] || 1;
      if (a[4]) { e.state = 'dead'; e.hp = 0; e.hang = 0; }
      return e;
    });
    L.boss = L.enemies.find(e => e.type === 'boss') || null;
    L.block.fill(0);
    L.items = c.it.map(a => ({ type: a[0], x: a[1], y: a[2], gone: !!a[3], fuse: -1, small: !!a[4] }));
    for (const it of L.items) if (!it.gone && BLOCKING[it.type]) L.block[(it.y | 0) * L.w + (it.x | 0)] = 1;
    computeFlow();
    return true;
  } catch (e) { return false; }
}

/* ---------- megjelenítés ---------- */
function resize() {
  Render.resize();
  if (G.L && G.state !== 'menu') Render.draw();
}
function drawMinimap() {
  const g = G.mctx, L = G.L, p = G.p, S = 5, N = 12;
  g.fillStyle = '#05080c'; g.fillRect(0, 0, 120, 120);
  const cx = p.x | 0, cy = p.y | 0;
  for (let dy = -N - 1; dy <= N + 1; dy++) for (let dx = -N - 1; dx <= N + 1; dx++) {
    const x = cx + dx, y = cy + dy;
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) continue;
    const i = y * L.w + x;
    if (!L.seen[i]) continue;
    const t = L.map[i];
    g.fillStyle = t === 0 ? '#1d2a33' : t === T_EXIT ? '#39ff6a' : t === T_DOOR ? '#2bd66a' : t === T_DOOR_R ? '#ff3030' : t === T_DOOR_B ? '#3a7bff' : (t === T_SECRET && L.door[i] > 0) ? '#b07aff' : '#6b7884';
    g.fillRect(Math.round(60 + (x - p.x) * S), Math.round(60 + (y - p.y) * S), S, S);
  }
  g.save(); g.translate(60, 60); g.rotate(p.a);
  g.fillStyle = '#ffe27a'; g.beginPath(); g.moveTo(5, 0); g.lineTo(-4, -3.5); g.lineTo(-4, 3.5); g.fill();
  g.restore();
}
function hud() {
  const p = G.p, L = G.L;
  const hp = $('h-hp');
  hp.textContent = Math.max(0, Math.ceil(p.hp));
  hp.classList.toggle('low', p.hp <= 25);
  $('h-ar').textContent = Math.ceil(p.armor);
  $('h-am').textContent = p.ammo;
  $('h-sc').textContent = p.score;
  $('h-wp').textContent = WEAPONS[p.cur].name;
  const keys = (p.keyR ? '<i style="background:#e03030"></i>' : '') + (p.keyB ? '<i style="background:#3060e8"></i>' : '');
  if (G.keysHtml !== keys) { G.keysHtml = keys; $('h-keys').innerHTML = keys; }
  const fl = $('flash');
  if (p.hurtT > 0) { fl.style.background = '#ff0000'; fl.style.opacity = Math.min(0.5, p.hurtT * 1.5); }
  else if (p.pickT > 0) { fl.style.background = '#ffe27a'; fl.style.opacity = p.pickT * 0.6; }
  else fl.style.opacity = 0;
  $('cross').classList.toggle('hit', G.hitT > 0);
  const dd = $('dmgdir');
  if (G.dmgT > 0) { dd.style.opacity = Math.min(1, G.dmgT * 2); dd.style.transform = 'rotate(' + (G.dmgAng + Math.PI / 2) + 'rad)'; }
  else dd.style.opacity = 0;
  const bb = $('bossbar'), b = L.boss;
  if (b && b.alert && b.state !== 'dead') { bb.classList.remove('hidden'); $('bossfill').style.width = Math.max(0, b.hp / b.max * 100) + '%'; }
  else bb.classList.add('hidden');
}

/* ---------- képernyők, játékfolyamat ---------- */
function showScreen(id, over) {
  const ui = $('ui');
  document.querySelectorAll('#ui .screen').forEach(s => s.classList.add('hidden'));
  if (!id) { ui.classList.add('hidden'); return; }
  ui.classList.remove('hidden');
  ui.classList.toggle('over', !!over);
  const sc = $(id);
  sc.classList.remove('hidden');
  if (!IN.touch) {
    const b = Array.from(sc.querySelectorAll('.menu button')).find(x => !x.disabled && x.offsetParent !== null);
    if (b) b.focus();
  }
}
function setPlayUI(on) {
  $('hud').classList.toggle('hidden', !on);
  $('cross').classList.toggle('hidden', !on);
  $('touch').classList.toggle('hidden', !(on && IN.touch));
  $('minimap').classList.toggle('hidden', !(on && Save.data.settings.map));
  if (!on) { $('bossbar').classList.add('hidden'); $('flash').style.opacity = 0; $('msg').textContent = ''; $('radio').classList.add('hidden'); $('dmgdir').style.opacity = 0; }
}
function lockPointer() {
  if (IN.touch) return;
  const a = $('app');
  if (a.requestPointerLock && document.pointerLockElement !== a) {
    try { const r = a.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { /* nincs egérzár: nyilakkal is játszható */ }
  }
}
function unlockPointer() { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); }
function resetInput() {
  IN.mfire = IN.tfire = false; IN.joyX = IN.joyY = 0; IN.mdx = 0; IN.joyId = IN.lookId = IN.fireId = -1;
  for (const k in IN.keys) delete IN.keys[k];
  $('joy-base').classList.add('hidden');
}
function mainMenu() {
  G.state = 'menu'; G.custom = null;
  setPlayUI(false); unlockPointer(); SFX.music(0);
  $('b-continue').classList.toggle('hidden', !Save.data.run);
  showScreen('s-main');
}
function gotoBrief(idx) {
  G.levelIdx = idx; G.custom = null; G.state = 'menu';
  setPlayUI(false);
  const def = LEVELS[idx];
  $('brief-num').textContent = (idx + 1) + '. SZINT · ' + G.diff.name.toUpperCase();
  $('brief-name').textContent = def.name;
  $('brief-text').textContent = def.brief;
  showScreen('s-brief');
}
function startLevel(useCp) {
  resetInput();
  const def = G.custom || LEVELS[G.levelIdx];
  let cp = useCp === true ? (G.cp || (!G.custom && Save.data.run && Save.data.run.level === G.levelIdx && Save.data.run.cp)) : null;
  beginLevel(def);
  if (cp && !restoreCheckpoint(cp)) { cp = null; beginLevel(def); }
  G.cp = cp || null; G.resumeCp = false;
  if (!G.custom) { Save.data.run = { level: G.levelIdx, diff: G.diffIdx, snap: G.snap, cp: G.cp }; Save.store(); }
  SFX.music([55, 49, 58.27, 46.25, 51.91, 43.65][G.custom ? 0 : G.levelIdx % 6]); SFX.intensity(0);
  if (!cp) radio('start');
  G.state = 'play'; G.keysHtml = null;
  showScreen(null); setPlayUI(true);
  G.slow = 0; scanSeen();
  resize(); lockPointer();
  msg(G.L.name);
}
function newCampaign(idx, diffIdx) {
  G.diffIdx = diffIdx; G.diff = DIFFS[diffIdx];
  G.snap = freshInv(idx); G.cp = null; G.resumeCp = false;
  if (idx === 0) { G.levelIdx = 0; $('intro-text').textContent = INTRO; showScreen('s-intro'); }
  else gotoBrief(idx);
}
function playCustom(def) {
  G.custom = def; G.diffIdx = 1; G.diff = DIFFS[1];
  G.snap = { hp: 100, armor: 0, ammo: 60, weapons: [true, true, false, false], cur: 1, score: 0 };
  G.cp = null;
  startLevel();
}
function quitLevel() {
  setPlayUI(false); unlockPointer(); SFX.music(0);
  if (G.custom) { G.state = 'menu'; G.custom = null; Editor.open(); }
  else mainMenu();
}
function pause() {
  if (G.state !== 'play') return;
  G.state = 'pause'; G.pausedAt = performance.now();
  resetInput(); unlockPointer(); SFX.intensity(0);
  showScreen('s-pause', true);
}
function resume() {
  if (G.state !== 'pause') return;
  G.state = 'play';
  showScreen(null); lockPointer();
}
function levelDone() {
  const L = G.L, p = G.p;
  G.state = 'stats';
  unlockPointer(); SFX.play('win'); SFX.intensity(0); G.cp = null;
  const bonus = Math.max(0, Math.round(G.par - G.time)) * 10;
  p.score += bonus;
  const mm = Math.floor(G.time / 60), ss = Math.floor(G.time % 60);
  const rows = [
    ['Idő', mm + ':' + (ss < 10 ? '0' : '') + ss],
    ['Ellenfelek', L.kills + ' / ' + L.enemies.length],
    ['Titkos kamrák', L.secrets + ' / ' + L.totalSecrets],
    ['Időbónusz', '+' + bonus],
    ['Pontszám', p.score]
  ];
  $('stats-table').innerHTML = rows.map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('');
  hud();
  if (!G.custom) {
    const d = Save.data, idx = G.levelIdx;
    d.best[idx] = Math.max(d.best[idx] || 0, p.score);
    d.times[idx] = Math.min(d.times[idx] || 1e9, Math.round(G.time));
    if (idx === 0) award('first');
    if (L.kills >= L.enemies.length) award('clean');
    if (L.totalSecrets > 0 && L.secrets >= L.totalSecrets) award('secrets');
    if (G.time <= G.par) award('fast');
    if (G.noDmg) award('nodmg');
    if (idx + 1 >= LEVELS.length && G.diffIdx === 2) award('veteran');
    G.snap = { hp: Math.ceil(p.hp), armor: Math.ceil(p.armor), ammo: p.ammo, weapons: p.weapons.slice(), cur: p.cur, score: p.score };
    if (idx + 1 < LEVELS.length) { d.unlocked = Math.max(d.unlocked, idx + 1); d.run = { level: idx + 1, diff: G.diffIdx, snap: G.snap }; }
    else d.run = null;
    Save.store();
  }
  showScreen('s-stats', true);
}
function afterStats() {
  if (G.custom) { quitLevel(); return; }
  if (G.levelIdx + 1 < LEVELS.length) gotoBrief(G.levelIdx + 1);
  else {
    G.state = 'menu'; setPlayUI(false);
    SFX.music(0); $('win-text').textContent = OUTRO;
    $('win-score').textContent = 'Végső pontszám: ' + G.p.score + ' · ' + G.diff.name;
    showScreen('s-win');
  }
}

/* ---------- bemenet ---------- */
function enableTouch() {
  if (IN.touch) return;
  IN.touch = true;
  unlockPointer();
  if (G.state === 'play' || G.state === 'pause') $('touch').classList.remove('hidden');
}
function setupInput() {
  const app = $('app');
  addEventListener('keydown', e => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    IN.keys[e.code] = true;
    if (G.state === 'play') {
      if (!e.repeat) switch (e.code) {
        case 'Space': case 'KeyE': case 'Enter': useAction(); break;
        case 'Digit1': selectWeapon(0); break;
        case 'Digit2': selectWeapon(1); break;
        case 'Digit3': selectWeapon(2); break;
        case 'Digit4': selectWeapon(3); break;
        case 'KeyQ': nextWeapon(1); break;
        case 'KeyM': toggleMap(); break;
        case 'Escape': case 'KeyP': pause(); break;
      }
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
    } else if (G.state === 'pause' && (e.code === 'Escape' || e.code === 'KeyP') && performance.now() - G.pausedAt > 400) resume();
  });
  addEventListener('keyup', e => { delete IN.keys[e.code]; });
  addEventListener('blur', () => { for (const k in IN.keys) delete IN.keys[k]; IN.mfire = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  app.addEventListener('pointerdown', e => {
    SFX.init();
    if (e.pointerType === 'touch') { enableTouch(); return; }
    if (e.pointerType === 'mouse' && G.state === 'play' && e.button === 0 && !e.target.closest('#ui')) { IN.mfire = true; lockPointer(); }
  });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse') IN.mfire = false; });
  addEventListener('mousemove', e => { if (document.pointerLockElement === app && G.state === 'play') IN.mdx += e.movementX; });
  app.addEventListener('wheel', e => { if (G.state === 'play') nextWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  app.addEventListener('contextmenu', e => { if (G.state === 'play') e.preventDefault(); });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === app;
    if (!locked && G.hadLock && G.state === 'play') pause();
    G.hadLock = locked;
  });

  // érintés: bal oldal mozgás, jobb oldal forgás
  const tl = $('t-left'), tr = $('t-right'), base = $('joy-base'), knob = $('joy-knob');
  tl.addEventListener('pointerdown', e => {
    if (IN.joyId !== -1) return;
    IN.joyId = e.pointerId; IN.jox = e.clientX; IN.joy0 = e.clientY;
    try { tl.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ }
    base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px';
    knob.style.transform = '';
    base.classList.remove('hidden');
  });
  tl.addEventListener('pointermove', e => {
    if (e.pointerId !== IN.joyId) return;
    let dx = (e.clientX - IN.jox) / 48, dy = (e.clientY - IN.joy0) / 48;
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    IN.joyX = Math.abs(dx) < 0.12 ? 0 : dx; IN.joyY = Math.abs(dy) < 0.12 ? 0 : dy;
    knob.style.transform = 'translate(' + dx * 40 + 'px,' + dy * 40 + 'px)';
  });
  const joyEnd = e => { if (e.pointerId !== IN.joyId) return; IN.joyId = -1; IN.joyX = IN.joyY = 0; base.classList.add('hidden'); };
  tl.addEventListener('pointerup', joyEnd); tl.addEventListener('pointercancel', joyEnd);

  tr.addEventListener('pointerdown', e => {
    if (IN.lookId !== -1) return;
    IN.lookId = e.pointerId; IN.lookX = e.clientX;
    try { tr.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ }
  });
  tr.addEventListener('pointermove', e => { if (e.pointerId !== IN.lookId) return; IN.mdx += (e.clientX - IN.lookX) * 2.6; IN.lookX = e.clientX; });
  const lookEnd = e => { if (e.pointerId === IN.lookId) IN.lookId = -1; };
  tr.addEventListener('pointerup', lookEnd); tr.addEventListener('pointercancel', lookEnd);

  const fb = $('t-fire');
  fb.addEventListener('pointerdown', e => {
    e.preventDefault(); IN.tfire = true; IN.fireId = e.pointerId; IN.fireX = e.clientX; fb.classList.add('on');
    try { fb.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ }
  });
  fb.addEventListener('pointermove', e => { if (e.pointerId !== IN.fireId) return; IN.mdx += (e.clientX - IN.fireX) * 2.6; IN.fireX = e.clientX; });
  const fireEnd = e => { if (e.pointerId !== IN.fireId) return; IN.tfire = false; IN.fireId = -1; fb.classList.remove('on'); };
  fb.addEventListener('pointerup', fireEnd); fb.addEventListener('pointercancel', fireEnd);

  const tap = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); SFX.init(); if (G.state === 'play') fn(); });
  tap('t-use', useAction);
  tap('t-wpn', () => nextWeapon(1));
  tap('t-map', toggleMap);
  tap('t-pause', pause);
}
function toggleMap() {
  const s = Save.data.settings;
  s.map = !s.map; Save.store();
  $('minimap').classList.toggle('hidden', !s.map);
}

/* ---------- menük bekötése ---------- */
function setupMenus() {
  const on = (id, fn) => $(id).addEventListener('click', () => { SFX.init(); fn(); });
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => showScreen(b.dataset.back)));

  on('b-continue', () => {
    const r = Save.data.run;
    if (!r || !LEVELS[r.level]) return mainMenu();
    G.diffIdx = r.diff in DIFFS ? r.diff : 1; G.diff = DIFFS[G.diffIdx];
    G.snap = r.snap; G.cp = null; gotoBrief(r.level);
    G.resumeCp = !!r.cp;
    if (r.cp) $('brief-text').textContent = LEVELS[r.level].brief + ' (Folytatás a mentett ellenőrzőponttól.)';
  });
  on('b-intro-go', () => gotoBrief(0));
  on('b-cp', () => startLevel(true));
  on('b-ach', () => {
    const a = Save.data.ach;
    $('ach-list').innerHTML = ACHS.map(x => '<li class="' + (a[x[0]] ? 'done' : '') + '"><b>' + (a[x[0]] ? '✔ ' : '○ ') + x[1] + '</b><span>' + x[2] + '</span></li>').join('');
    showScreen('s-ach');
  });
  on('b-new', () => { G.pendingLevel = 0; showDiff(); });
  on('b-levels', () => {
    const box = $('level-list');
    box.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      const b = document.createElement('button');
      const best = Save.data.best[i];
      const tm = Save.data.times[i], ts = tm ? ' · ' + Math.floor(tm / 60) + ':' + (tm % 60 < 10 ? '0' : '') + tm % 60 : '';
      b.innerHTML = (i + 1) + '. ' + lv.name + '<small>' + (i > Save.data.unlocked ? 'zárolva' : best ? 'legjobb: ' + best + ' pont' + ts : 'még nem teljesítve') + '</small>';
      b.disabled = i > Save.data.unlocked;
      b.addEventListener('click', () => { G.pendingLevel = i; showDiff(); });
      box.appendChild(b);
    });
    showScreen('s-levels');
  });
  on('b-editor', () => Editor.open());
  on('b-settings', () => { G.setBack = 's-main'; showSettings(false); });
  on('b-help', () => { G.helpBack = 's-main'; showScreen('s-help'); });
  on('b-help-back', () => showScreen(G.helpBack, G.helpBack === 's-pause'));
  on('b-set-back', () => showScreen(G.setBack, G.setBack === 's-pause'));
  on('b-reset', () => {
    const b = $('b-reset');
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Biztos? Minden törlődik'; return; }
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* nincs mit törölni */ }
    Save.load(); SFX.setVolume(Save.data.settings.vol); SFX.setMusicVolume(Save.data.settings.mus);
    mainMenu();
  });
  on('b-start', () => startLevel(G.resumeCp));
  on('b-brief-back', mainMenu);
  on('b-resume', resume);
  on('b-restart', () => { G.cp = null; startLevel(); });
  on('b-pause-set', () => { G.setBack = 's-pause'; showSettings(true); });
  on('b-pause-help', () => { G.helpBack = 's-pause'; showScreen('s-help', true); });
  on('b-quit', quitLevel);
  on('b-next', afterStats);
  on('b-retry', () => { G.cp = null; startLevel(); });
  on('b-dead-quit', quitLevel);
  on('b-win-menu', mainMenu);

  $('set-vol').addEventListener('input', e => { Save.data.settings.vol = e.target.value / 100; SFX.setVolume(Save.data.settings.vol); SFX.play('pick'); Save.store(); });
  $('set-sens').addEventListener('input', e => { Save.data.settings.sens = e.target.value / 100; Save.store(); });
  $('set-map').addEventListener('change', e => { Save.data.settings.map = e.target.checked; Save.store(); });
  $('set-gfx').addEventListener('change', e => setGfx(e.target.value));
  $('set-mus').addEventListener('input', e => { Save.data.settings.mus = e.target.value / 100; SFX.setMusicVolume(Save.data.settings.mus); Save.store(); });
  $('set-shake').addEventListener('change', e => { Save.data.settings.shake = e.target.checked; Save.store(); });
  $('set-sub').addEventListener('change', e => { Save.data.settings.bigsub = e.target.checked; $('app').classList.toggle('bigsub', e.target.checked); Save.store(); });
}
function showDiff() {
  const box = $('diff-list');
  box.innerHTML = '';
  DIFFS.forEach((d, i) => {
    const b = document.createElement('button');
    b.innerHTML = d.name + '<small>' + d.desc + '</small>';
    b.addEventListener('click', () => newCampaign(G.pendingLevel || 0, i));
    box.appendChild(b);
  });
  showScreen('s-diff');
  if (!IN.touch) box.children[1].focus();
}
function showSettings(over) {
  const s = Save.data.settings, r = $('b-reset');
  $('set-vol').value = Math.round(s.vol * 100);
  $('set-sens').value = Math.round(s.sens * 100);
  $('set-map').checked = !!s.map;
  $('set-mus').value = Math.round(s.mus * 100);
  $('set-shake').checked = !!s.shake;
  $('set-sub').checked = !!s.bigsub;
  $('set-gfx').value = Render.quality;
  r.dataset.sure = ''; r.textContent = 'Mentés törlése';
  r.classList.toggle('hidden', over);
  showScreen('s-settings', over);
}

/* ---------- indulás ---------- */
let lastT = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const raw = (t - lastT) / 1000, dt = Math.min(0.05, raw);
  lastT = t;
  if (G.state !== 'play' || dt <= 0) return;
  update(dt);
  Render.draw();
  if ((++G.frameN & 3) === 0 && G.state === 'play') {
    hud(); scanSeen();
    if (Save.data.settings.map) drawMinimap();
  }
  // tartósan lassú képfrissítésnél magától egyszerűbb grafikára vált
  if (Render.quality === 'high') {
    G.slow = raw > 0.045 && raw < 0.5 ? G.slow + 1 : Math.max(0, G.slow - 2);
    if (G.slow > 90) { setGfx('low'); msg('Lassú a megjelenítés: egyszerűbb grafikára váltottam.'); }
  }
}
function setGfx(q) {
  Save.data.settings.gfx = q; Save.store();
  Render.setQuality(q);
  G.slow = 0;
  if (G.L && G.state !== 'menu' && G.state !== 'play') Render.draw();
}
async function boot() {
  Save.load();
  SFX.setVolume(Save.data.settings.vol); SFX.setMusicVolume(Save.data.settings.mus);
  $('app').classList.toggle('bigsub', !!Save.data.settings.bigsub);
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) IN.touch = true;
  G.mctx = $('minimap').getContext('2d');
  setupInput(); setupMenus();
  showScreen('s-load');
  let ok = false;
  if (window.Render) {
    try { ok = await Render.init($('view'), IN.touch, v => { $('load-bar').style.width = Math.round(v * 100) + '%'; }); } catch (e) { console.error(e); ok = false; }
  } else $('nogl').textContent = 'A játék moduljai nem töltődtek be. Webszerverről (http/https címről) kell megnyitni, nem fájlként.';
  if (!ok) { $('nogl').classList.remove('hidden'); showScreen(null); return; }
  Render.setQuality(Save.data.settings.gfx);
  addEventListener('resize', resize);
  mainMenu();
  requestAnimationFrame(frame);
}
const Game = { playCustom, showScreen, mainMenu, Save };
addEventListener('DOMContentLoaded', boot);
