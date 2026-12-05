'use strict';
/* Néma Állomás – játékmenet, bemenet, menük (a megjelenítés a render.js dolga) */

const $ = id => document.getElementById(id);

/* ---------- mentés (verziózott, hibatűrő) ---------- */
const Save = {
  data: null,
  defaults() {
    return { v: SAVE_VERSION, unlocked: 0, run: null, best: {}, custom: [], times: {}, ach: {}, surv: [], ngp: null, settings: { keys: {}, vol: 0.6, mus: 0.5, sens: 1, map: true, gfx: 'high', shake: true, bigsub: false, auto: true, assist: true, tbs: 1, tsens: 1, tpos: {}, tut: false, gyro: false, dmgnum: true, tlay: 'simple' } };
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
    if (!Array.isArray(d.surv)) d.surv = [];
    if (!d.settings.keys || typeof d.settings.keys !== 'object') d.settings.keys = {};
    this.data = d;
  },
  store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* privát mód: mentés nélkül megy */ } }
};

const G = {
  state: 'menu', L: null, p: null, diffIdx: 1, diff: DIFFS[1], levelIdx: 0, custom: null, snap: null,
  time: 0, par: 200, msgT: 0, tracerT: 0, tracerDist: 0, tracerAng: 0, frameN: 0, slow: 0, hadLock: false, shake: 0, kick: 0, swapT: 0, hitT: 0, dmgT: 0, dmgAng: 0, radioT: 0, radioQ: [], said: {}, noDmg: true, cp: null, def: null, resumeCp: false, survival: null, ngp: false, pendingNgp: false, menuScene: false, rebind: null, introNext: 0, pausedAt: 0, setBack: 's-main', helpBack: 's-main'
};
const IN = { keys: Object.create(null), mdx: 0, mfire: false, tfire: false, joyX: 0, joyY: 0, malt: false, talt: false, padX: 0, padY: 0, padTurn: 0, padFire: false, padAlt: false, touch: false, joyId: -1, lookId: -1, lookX: 0, fireId: -1, fireX: 0, jox: 0, joy0: 0 };

/* ---------- pálya betöltése ---------- */
function mkEnemy(type, x, y) {
  const hp = ENEMIES[type].hp * G.diff.hp * (G.ngp ? 1.35 : 1) * (G.survival ? 1 + G.survival.wave * 0.05 : 1);
  return { type, x, y, hp, max: hp, state: 'idle', t: 0, cool: 0, alert: false, see: false, losT: Math.random() * 0.2, walkT: Math.random(), fired: false, seed: Math.random() * 100, moving: false, hang: type === 'spider' ? 1 : 0, drop: false, strafe: Math.random() < 0.5 ? -1 : 1, sideT: 0, hitT: 0, phase: 1, face: ((Math.random() * 4) | 0) * Math.PI / 2 };
}
function parseLevel(def) {
  const rows = def.rows, h = rows.length;
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  const n = w * h;
  const L = {
    name: def.name, w, h, map: new Uint8Array(n), door: new Float32Array(n), dstate: new Uint8Array(n), dtimer: new Float32Array(n),
    block: new Uint8Array(n), seen: new Uint8Array(n), flow: new Int16Array(n), q: new Int32Array(n), active: [],
    enemies: [], items: [], proj: [], fx: [], parts: [], decals: [], start: { x: 1.5, y: 1.5, a: 0 }, kills: 0, secrets: 0, totalSecrets: 0, boss: null, flowT: 0, turretsOff: false
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x] || '#', i = y * w + x;
    if (WALL_CH[ch]) { L.map[i] = WALL_CH[ch]; if (ch === 'S') L.totalSecrets++; }
    else if (ch in START_CH) L.start = { x: x + 0.5, y: y + 0.5, a: START_CH[ch] };
    else if (ENEMY_CH[ch]) { const e = mkEnemy(ENEMY_CH[ch], x + 0.5, y + 0.5); L.enemies.push(e); if (e.type === 'boss' || e.type === 'warden') L.boss = e; }
    else if (ITEM_CH[ch]) { const type = ITEM_CH[ch]; L.items.push({ type, x: x + 0.5, y: y + 0.5, gone: false, fuse: -1, small: false }); if (BLOCKING[type]) L.block[i] = 1; }
  }
  // magas mennyezetű csempék: ahol körben mind a 8 szomszéd nyitott padló (a megjelenítő és a magas ellenfél is ezt használja)
  L.hi = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    let ok = 1;
    for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (L.map[(y + dy) * w + x + dx] !== 0) { ok = 0; break; }
    L.hi[y * w + x] = ok;
  }
  // szikrázó vezetékek: a pályából számolt, mindig ugyanazokon a helyeken
  if (def.log) { // napló: a kezdőponttól távoli, szabad mezőn
    const c = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (L.map[i] === 0 && !L.block[i] && Math.hypot(x + 0.5 - L.start.x, y + 0.5 - L.start.y) > 7 && !L.items.some(it => (it.x | 0) === x && (it.y | 0) === y) && !L.enemies.some(e => (e.x | 0) === x && (e.y | 0) === y)) c.push(i); }
    if (c.length) { const i = c[(w * 7 + h * 13 + def.log.length) % c.length]; L.items.push({ type: 'log', x: i % w + 0.5, y: ((i / w) | 0) + 0.5, gone: false, fuse: -1, small: false }); }
  }
  // gőzölgő padlórácsok a folyosókon (a pályából számolva, mindig ugyanott)
  L.vents = [];
  for (let y = 1; y < h - 1 && L.vents.length < 6; y++) for (let x = 1; x < w - 1; x++) {
    if (L.map[y * w + x] !== 0 || L.hi[y * w + x] || L.block[y * w + x] || (x * 13 + y * 29) % 37 !== 0) continue;
    L.vents.push({ x: x + 0.5, y: y + 0.5, t: 0 });
  }
  L.sparks = [];
  for (let y = 1; y < h - 1 && L.sparks.length < 7; y++) for (let x = 1; x < w - 1; x++) {
    if (L.map[y * w + x] !== 0 || L.hi[y * w + x] || (x * 31 + y * 17) % 29 !== 0) continue;
    L.sparks.push({ x: x + 0.5, y: y + 0.5, t: 1 + ((x * 7 + y * 3) % 5) });
  }
  return L;
}
const upLv = id => (G.p.up && G.p.up[id]) || 0;
const maxHp = () => 100 + 20 * upLv('hp');
const maxGren = () => 3 + upLv('gren');
function bind(id) { const k = Save.data.settings.keys; return (k && k[id]) || BINDS.find(b => b[0] === id)[2]; }
function held(id) { return !!IN.keys[bind(id)]; }
function freshInv(idx) {
  return { hp: 100, armor: 0, ammo: idx > 0 ? 60 : 40, weapons: [true, true, idx >= 3, idx >= 5, idx >= 2, idx >= 10, idx >= 8], cur: 1, score: 0, chips: 0, up: {}, gren: 1 };
}
function beginLevel(def) {
  G.L = parseLevel(def);
  const s = G.snap, st = G.L.start;
  G.p = { x: st.x, y: st.y, a: st.a, hp: s.hp, armor: s.armor, ammo: s.ammo, weapons: [0, 1, 2, 3, 4, 5, 6].map(k => !!s.weapons[k]), cur: s.cur, score: s.score, chips: s.chips || 0, up: Object.assign({}, s.up), gren: s.gren === undefined ? 1 : s.gren, altCool: 0, altMax: 1, grenT: 0, keyR: false, keyB: false, cool: 0, fireT: 0, bob: 0, hurtT: 0, pickT: 0 };
  G.time = 0; G.par = def.par || 240; G.msgT = 0; G.tracerT = 0; G.def = def; G.menuScene = false; G.hudSig = null;
  G.shake = G.kick = G.swapT = G.hitT = G.dmgT = G.radioT = 0; G.radioQ = []; G.said = {}; G.noDmg = true; G.lowT = 0;
  $('msg').textContent = ''; $('radio').classList.add('hidden');
  if (G.daily && G.daily.mod === 1 && G.custom) for (const e of G.L.enemies) { e.hp *= 2; e.max *= 2; }
  if (G.rogue) for (const e of G.L.enemies) {
    let k = (1 + 0.07 * (G.rogue.depth - 1)) * (NET.conn ? 1.4 : 1); // két játékos ellen szívósabbak
    if (e === G.L.boss) k *= 0.75; // a kör közbeni főellenség gyengébb, mint a kampányban
    else if (e.type !== 'turret' && e.type !== 'kami' && (G.rogue.allElite === G.rogue.depth || (G.rogue.depth >= 3 && Math.random() < Math.min(0.35, 0.05 * G.rogue.depth)))) { e.elite = 1 + ((Math.random() * 3) | 0); if (e.elite === 2) k *= 2.2; }
    e.hp *= k; e.max *= k;
  }
  G.objT = 0; G.objSig = null; G.flickT = 0; G.flickNext = 10 + Math.random() * 15;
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
  if (NET.on && !NET.mate.down) { const s2 = (NET.mate.y | 0) * w + (NET.mate.x | 0); if (s2 >= 0 && s2 < n && f[s2] < 0) { f[s2] = 0; q[qt++] = s2; } } // a társ felé is vezet út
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
  if (NET.on && Math.abs(NET.mate.x - cx) < 0.8 && Math.abs(NET.mate.y - cy) < 0.8) return false;
  for (const e of L.enemies) if (e.state !== 'dead' && Math.abs(e.x - cx) < 0.8 && Math.abs(e.y - cy) < 0.8) return false;
  return true;
}
function openDoor(i, byPlayer, net) {
  const L = G.L, t = L.map[i], p = G.p;
  if (byPlayer && !net) {
    if (t === T_DOOR_R && !p.keyR) { msg('Piros kulcskártya kell!'); SFX.play('deny'); return; }
    if (t === T_DOOR_B && !p.keyB) { msg('Kék kulcskártya kell!'); SFX.play('deny'); return; }
    if (t === T_DOOR_T && L.dstate[i] === 0) { msg('Ez az ajtó kapcsolóval nyílik.'); SFX.play('deny'); return; }
    if (t === T_DOOR_G && L.dstate[i] === 0 && L.enemies.some(e => e.alert && e.state !== 'dead' && e.type !== 'turret' && Math.hypot(e.x - p.x, e.y - p.y) < 12)) { msg('Riadózár: amíg ellenfél van a közelben, nem nyílik.'); SFX.play('deny'); return; }
  }
  const st = L.dstate[i];
  const near = Math.abs(p.x - i % L.w) + Math.abs(p.y - (i / L.w | 0)) < 12;
  if (st === 0 || st === 3) {
    if (st === 0) L.active.push(i);
    L.dstate[i] = 1;
    if (NET.on && !net) NET.send({ t: 'door', i, bp: byPlayer ? 1 : 0 });
    if (near) SFX.play('door');
    if (t === T_SECRET && st === 0) { L.secrets++; p.score += 250; msg('Titkos kamra!'); SFX.play('secret'); radio('secret'); }
  } else if (byPlayer && st === 2 && t !== T_SECRET && tileFree(i)) {
    if (NET.on && !net) NET.send({ t: 'door', i, bp: 1 });
    L.dstate[i] = 3; L.active.indexOf(i) < 0 && L.active.push(i); SFX.play('door');
  }
}
function updateDoors(dt) {
  const L = G.L;
  for (let k = L.active.length - 1; k >= 0; k--) {
    const i = L.active[k], st = L.dstate[i];
    if (st === 1) {
      L.door[i] += dt * 1.7;
      if (L.door[i] >= 1) { L.door[i] = 1; L.dstate[i] = 2; L.dtimer[i] = L.map[i] === T_DOOR_T ? 12 : 4; }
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
  if (p.down || G.softPause) return;
  for (const d of [0.5, 0.9, 1.3]) {
    const x = (p.x + c * d) | 0, y = (p.y + s * d) | 0;
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) return;
    const i = y * L.w + x, t = L.map[i];
    if (t === 0) {
      const sw = L.items.find(it => it.type === 'switch' && (it.x | 0) === x && (it.y | 0) === y);
      if (sw) {
        if (sw.useT > G.time) return;
        sw.useT = G.time + 2; SFX.play('power'); msg('Időzített ajtó nyitva – 12 másodperced van!');
        for (let j = 0; j < L.map.length; j++) if (L.map[j] === T_DOOR_T) { if (L.dstate[j] === 2) L.dtimer[j] = 12; else openDoor(j, false); }
        return;
      }
      const term = L.items.find(it => it.type === 'terminal' && (it.x | 0) === x && (it.y | 0) === y);
      if (!term) continue;
      if (L.turretsOff) msg('A tornyok már ki vannak kapcsolva.');
      else {
        L.turretsOff = true; SFX.play('power'); msg('Tornyok kikapcsolva'); if (NET.on) NET.send({ t: 'term' });
        for (const e of L.enemies) if (e.type === 'turret' && e.state !== 'dead') { e.state = 'idle'; burst(e.x, 0.4, e.y, 6, 1.5, FX_COL.spark, 0.015, 2.5, 0.4); }
        award('hacker'); radio('term'); checkpoint();
      }
      return;
    }
    if (t === T_EXIT) {
      if (L.boss && L.boss.state !== 'dead') { msg('A lift zárolva, amíg ' + (L.boss.type === 'boss' ? 'a MAG' : 'az Őr') + ' aktív!'); SFX.play('deny'); }
      else if (NET.on) NET.exit();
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
  if (a[id] || G.cheated) return;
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
// egyszeri, helyzethez kötött tippek érintőképernyőn
function tip(id, text) {
  const st = Save.data.settings;
  if (!IN.touch || G.custom || G.state !== 'play' || (st.tips && st.tips[id])) return;
  (st.tips || (st.tips = {}))[id] = 1; Save.store(); setTimeout(() => { if (G.state === 'play') { msg(text); G.msgT = 4.5; } }, 2800);
}
function alertEnemy(e) {
  if (!e.alert) tip('dodge', 'Tipp: dupla koppintás a bal oldalon = kitérés');
  if (e.alert || e.state === 'dead') return;
  e.alert = true; e.cool = 0.4 + Math.random() * 0.6;
  sfxAt({ drone: 'aDrone', guard: 'aGuard', mech: 'aMech', spider: 'aSpider', turret: 'aTurret', boss: 'aBoss', warden: 'aBoss' }[e.type], e.x, e.y);
  if (e === G.L.boss) { msg((e.type === 'boss' ? 'A MAG' : 'Az Őr') + ' észrevett!'); radio('boss'); checkpoint(); }
}
function burst(x, y, z, n, speed, col, size, em, life) {
  const P = G.L.parts;
  for (let i = 0; i < n && P.length < 240; i++) {
    const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.6), m = life * (0.6 + Math.random() * 0.6);
    P.push({ x, y, z, vx: Math.cos(a) * s, vy: (Math.random() * 1.6 - 0.3) * s, vz: Math.sin(a) * s, life: m, max: m, size: size * (0.6 + Math.random() * 0.8), col, em, rot: Math.random() * 6 });
  }
}
function flash(x, y, small, col) { G.L.fx.push({ x, y, t: 0, small, dur: small ? 0.18 : 0.42, col }); }
function dmgNum(d, crit) {
  if (Save.data.settings.dmgnum === false || G.state !== 'play') return;
  const box = $('dmgnums');
  if (box.childElementCount > 10) box.firstChild.remove();
  const el = document.createElement('span');
  el.textContent = Math.round(d); if (crit) el.className = 'crit';
  el.style.left = (50 + (Math.random() - 0.5) * 9) + '%'; el.style.top = (44 + (Math.random() - 0.5) * 8) + '%';
  el.addEventListener('animationend', () => el.remove());
  box.appendChild(el);
}
function damageEnemy(e, d, src, rem) {
  if (e.state === 'dead') return;
  if (NET.on && !NET.host) { // vendég: a találatot a házigazda bírálja el, itt csak a visszajelzés látszik
    if (G.critNext) { G.critNext = false; d *= 1.6; }
    NET.send({ t: 'hit', i: G.L.enemies.indexOf(e), d: Math.round(d * 10) / 10, s: src });
    e.hitT = 0.12; G.hitT = 0.12; dmgNum(d, false); SFX.play('hit');
    burst(e.x, 0.5, e.y, 4, 2.2, FX_COL.spark, 0.02, 2.5, 0.3);
    return;
  }
  if (e.type === 'shield' && src !== 'blast' && e.state !== 'atk' && e.state !== 'pain') { // a pajzs csak tüzelés közben nyílik
    d *= 0.06; burst(e.x, 0.55, e.y, 3, 2, FX_COL.w0, 0.015, 2.5, 0.25);
    if (!(e.denyT > G.time)) { e.denyT = G.time + 0.4; sfxAt('deny', e.x, e.y); if (!G.said.shield) { G.said.shield = 1; msg('A pajzs felfogja! Akkor lőj, amikor ő tüzel – vagy dobj gránátot.'); } }
  }
  const L = G.L, def = ENEMIES[e.type];
  let crit = false;
  if (e.type === 'mech' && e.state === 'atk') { d *= 2; crit = true; }
  if (!rem && G.critNext) { G.critNext = false; d *= 1.6; crit = true; }
  if (G.daily && G.daily.mod === 0) d *= 2; // töltés közben nyitva a páncél
  e.hp -= d; e.hitT = 0.12;
  if (!rem) { G.hitT = crit ? 0.25 : 0.12; dmgNum(d, crit); }
  if (e.hang > 0) e.drop = true;
  alertEnemy(e);
  if (e === L.boss && e.hp > 0) {
    const ph = e.hp < e.max * 0.33 ? 3 : e.hp < e.max * 0.66 ? 2 : 1;
    if (ph > e.phase) {
      e.phase = ph; shake(0.8); SFX.play('aBoss');
      msg(e.type === 'warden' ? (ph === 2 ? 'Az Őr erősítést hív!' : 'Az Őr páncélja megrepedt!') : (ph === 2 ? 'A MAG erősítést hív!' : G.levelIdx >= 9 && !G.custom ? 'A MAG mesterlövészeket hív!' : 'A MAG magja szabadon!')); radio('phase' + ph);
      for (let k = 0; k < 2; k++) {
        const f = freeNear(e.x, e.y);
        if (!f) continue;
        const n = mkEnemy(e.type === 'warden' ? (ph === 2 ? 'guard' : 'drone') : G.levelIdx >= 9 && !G.custom ? (ph === 2 ? 'shield' : 'sniper') : (ph === 2 ? 'drone' : 'spider'), f[0], f[1]);
        n.hang = 0; n.alert = true; L.enemies.push(n);
        flash(f[0], f[1], true, FX_COL.B);
      }
    }
  }
  if (e.hp <= 0) {
    if (crit) award('crit');
    e.state = 'dead'; e.t = 0; L.kills++; G.p.score += def.score * (e.elite ? 2 : 1);
    if (e.elite === 3) { const ex = e.x, ey = e.y; e.elite = 0; explode(ex, ey, 2.2, 45, 0.7); }
    if (e.elite && Math.random() < 0.5) L.items.push({ type: Math.random() < 0.5 ? 'medkit' : 'ammo', x: e.x, y: e.y, gone: false, fuse: -1, small: true });
    if (G.rogue && e === L.boss) G.rogue.bosses = (G.rogue.bosses || 0) + 1;
    if (e.type !== 'spider' && e.type !== 'boss') burst(e.x, 0.55, e.y, e.type === 'mech' || e.type === 'warden' ? 12 : 7, 3.6, FX_COL.scrap, 0.085, 0.25, 1.3); // szétrepülő törmelék
    sfxAt(e.type === 'spider' ? 'squish' : e.type === 'drone' || e.type === 'guard' || e.type === 'healer' ? 'die' : 'boom', e.x, e.y);
    if (e.type === 'mech' || e === L.boss) shake(e === L.boss ? 1.2 : 0.5);
    if (e.type === 'guard' && Math.random() < 0.4) L.items.push({ type: 'ammo', x: e.x, y: e.y, gone: false, fuse: -1, small: true });
    burst(e.x, 0.5, e.y, e === L.boss ? 40 : 16, 3.2, FX_COL[e.type], 0.045, 0.3, 0.9);
    burst(e.x, 0.5, e.y, 8, 2.4, FX_COL.fire, 0.03, 2.5, 0.5);
    flash(e.x, e.y, e.type !== 'mech' && e !== L.boss, FX_COL.orange);
    if (e === L.boss) {
      msg((e.type === 'boss' ? 'A MAG megsemmisült!' : 'Az Őr elesett!') + ' Irány a lift!'); radio('bossdead'); award(e.type === 'boss' ? 'mag' : 'warden');
      if (e.type === 'warden' && !G.custom) { // Vera előjön a lift mellé
        for (let i = 0; i < L.map.length && !L.vera; i++) if (L.map[i] === T_EXIT) for (const o of [-L.w, L.w, -1, 1]) if (L.map[i + o] === 0) { L.vera = { x: (i + o) % L.w + 0.5 + (o === -L.w || o === L.w ? 1.2 : 0), y: ((i + o) / L.w | 0) + 0.5 }; break; }
      }
    }
  } else {
    SFX.play(crit ? 'crit' : 'hit');
    if (crit && G.msgT <= 0) msg('Gyenge pont!');
    burst(e.x, 0.5, e.y, crit ? 9 : 4, 2.2, FX_COL.spark, 0.02, 2.5, 0.3);
    if (Math.random() < def.pain) { e.state = 'pain'; e.t = 0.18; }
  }
}
function damagePlayer(d, sx, sy) {
  if (G.daily && G.daily.mod === 0) d *= 2;
  const p = G.p;
  if (G.state !== 'play' || G.god || p.down) return;
  d *= G.diff.dmg * (G.ngp ? 1.25 : 1);
  G.noDmg = false; shake(Math.min(0.9, 0.25 + d * 0.03));
  if (sx !== undefined) { G.dmgT = 0.9; G.dmgAng = Math.atan2(sy - p.y, sx - p.x) - p.a; }
  if (p.armor > 0) { const ab = Math.min(p.armor, d * 0.5); p.armor -= ab; d -= ab; }
  p.hp -= d; p.hurtT = 0.35;
  SFX.play('hurt'); buzz(40);
  if (p.hp <= 0) {
    if (NET.on && !NET.over) { NET.downed(); return; }
    p.hp = 0; G.state = 'dead';
    unlockPointer(); hud(); Render.draw(); SFX.intensity(0);
    $('b-cp').classList.toggle('hidden', !G.cp || !!G.survival || !!G.rogue);
    let txt = 'Az állomás téged is elnyelt.';
    if (G.rogue) { rogueRecord(); txt = 'Behatolás vége: a(z) ' + G.rogue.depth + '. szintig jutottál, ' + p.score + ' ponttal. Legjobb: ' + rogueBest() + ' · Szerzett adatmag: ' + (G.rogue.paid || 0); }
    if (G.survival) {
      const sv = Save.data.surv;
      if (!G.cheated) sv.push({ w: G.survival.wave, s: p.score });
      sv.sort((a, b) => b.w - a.w || b.s - a.s); sv.length = Math.min(sv.length, 5); Save.store();
      txt = 'Elestél a(z) ' + G.survival.wave + '. hullámban. Legjobbak: ' + sv.map((r, i) => (i + 1) + '. ' + r.w + '. hullám (' + r.s + ' pont)').join(' · ');
    }
    $('dead-text').textContent = txt;
    showScreen('s-dead', true);
  }
}
function explode(x, y, rad, dmg, playerMul, net) {
  const L = G.L, p = G.p;
  if (NET.on && !net) NET.send({ t: 'ex', x, y, r: rad, d: dmg, pm: playerMul });
  flash(x, y, false, FX_COL.orange);
  burst(x, 0.45, y, 22, 4.2, FX_COL.fire, 0.04, 2.8, 0.6);
  sfxAt('boom', x, y);
  const k0 = L.kills;
  shake(Math.max(0, 0.9 - Math.hypot(p.x - x, p.y - y) * 0.12));
  if (net) { // a társ gépén történt robbanás: itt csak a látvány és a saját sebződés számít
    for (const it of L.items) if (!it.gone && it.type === 'canister' && Math.hypot(it.x - x, it.y - y) < 0.3) { it.gone = true; L.block[(it.y | 0) * L.w + (it.x | 0)] = 0; }
  } else {
    for (const e of L.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < rad && los(x, y, e.x, e.y)) damageEnemy(e, dmg * (1 - d / rad * 0.7), 'blast');
    }
    for (const it of L.items) {
      if (it.gone || it.type !== 'canister' || it.fuse >= 0) continue;
      if (Math.hypot(it.x - x, it.y - y) < rad) it.fuse = 0.12;
    }
  }
  if (L.kills - k0 >= 3) award('boom');
  const pd = Math.hypot(p.x - x, p.y - y);
  if (pd < rad && los(x, y, p.x, p.y)) damagePlayer(dmg * (1 - pd / rad * 0.7) * playerMul, x, y);
}
// függőleges célzás: a lövés a szemmagasságból (EYE) indul és a nézés dőlését követi
const EYE = 0.56, VTOL = 0.12;
const SPAN = { kami: [0.3, 0.75], healer: [0, 0.9], drone: [0.25, 0.85], guard: [0, 1.0], mech: [0, 1.3], spider: [0, 0.35], turret: [0, 0.7], warden: [0, 1.7], boss: [0.1, 1.7] };
function enemySpan(e) { return e.type === 'spider' && e.hang > 0.5 ? [0.6, 1.02] : SPAN[e.type] || [0, 1]; }
// egér, érintés és kontroller mellett számít a magasság; csak billentyűzettel a lövés magától igazodik
function aimSlope() {
  if (!(document.pointerLockElement || IN.touch || IN.pad)) return null;
  return Math.tan(G.p.pitch || 0);
}
function inSpan(span, t, slope) {
  if (slope === null) return true;
  const hy = EYE + slope * t;
  return hy > span[0] - VTOL && hy < span[1] + VTOL;
}
function planeDist(slope) {
  if (slope === null || slope === undefined || Math.abs(slope) < 0.01) return 1e9;
  const p = G.p, L = G.L, top = L.hi && L.hi[(p.y | 0) * L.w + (p.x | 0)] ? ((G.def && G.def.theme && G.def.theme.high) || 1.7) : 1;
  return slope < 0 ? EYE / -slope : (top - EYE) / slope;
}
function hitscan(ang, range, rad, slope) {
  const p = G.p, L = G.L, c = Math.cos(ang), s = Math.sin(ang);
  if (slope === undefined) slope = null;
  let bt = rayWall(p.x, p.y, c, s, range), enemy = null, can = null, plane = false;
  const tp = planeDist(slope); // padló vagy mennyezet állja meg
  if (tp < bt) { bt = tp; plane = true; }
  for (const e of L.enemies) {
    if (e.state === 'dead') continue;
    const dx = e.x - p.x, dy = e.y - p.y, t = dx * c + dy * s;
    if (t <= 0 || t >= bt + (plane ? 0.6 : 0)) continue;
    if (Math.abs(dx * s - dy * c) < ENEMIES[e.type].r + rad && inSpan(enemySpan(e), t, slope)) { enemy = e; can = null; bt = t; plane = false; }
  }
  for (const it of L.items) {
    if (it.gone || it.type !== 'canister') continue;
    const dx = it.x - p.x, dy = it.y - p.y, t = dx * c + dy * s;
    if (t <= 0 || t >= bt) continue;
    if (Math.abs(dx * s - dy * c) < 0.3 + rad && inSpan([0, 0.8], t, slope)) { can = it; enemy = null; bt = t; plane = false; }
  }
  return { enemy, can, dist: bt, plane, y: slope === null ? 0.5 : Math.max(0.03, Math.min(1.6, EYE + slope * bt)) };
}
function spawnProj(x, y, a, speed, dmg, fp, kind) {
  const c = Math.cos(a), s = Math.sin(a);
  const pr = { x: x + c * 0.4, y: y + s * 0.4, vx: c * speed, vy: s * speed, dmg, fp, kind, life: 5, max: 5, big: false, gren: false };
  G.L.proj.push(pr);
  if (NET.on && (fp || NET.host)) NET.send({ t: 'pj', x: pr.x, y: pr.y, vx: pr.vx, vy: pr.vy, d: dmg, fp: fp ? 1 : 0, k: kind });
  return pr;
}
function selectWeapon(n) {
  const p = G.p;
  if (p.weapons[n] && p.cur !== n) { G.slotT = 3; $('app').classList.remove('slotsoff'); p.cur = n; p.cool = Math.max(p.cool, 0.22); G.swapT = 0.2; SFX.play('swap'); }
}
const WORDER = [0, 1, 4, 2, 6, 3, 5]; // váltási sorrend és számgombok: a szórólövő a pisztoly után jön
function nextWeapon(dir) {
  const p = G.p, at = WORDER.indexOf(p.cur);
  for (let k = 1; k <= 7; k++) { const n = WORDER[(at + dir * k + 14) % 7]; if (p.weapons[n]) { selectWeapon(n); return; } }
}
// egy sugárlövés; pierce: a vonalban álló összes ellenfelet eltalálja
// lövésnyom a falon: a megjelenítő rajzolja ki, a legrégebbiek eltűnnek
function wallMark(c, s, dist, big) {
  const p = G.p, L = G.L;
  const bx = Math.floor(p.x + c * (dist - 0.07)), by = Math.floor(p.y + s * (dist - 0.07)), hx = p.x + c * (dist + 0.07), hy = p.y + s * (dist + 0.07);
  const wx = Math.floor(hx), wy = Math.floor(hy);
  if (wx < 0 || wy < 0 || wx >= L.w || wy >= L.h || (wx === bx) === (wy === by)) return;
  const t = L.map[wy * L.w + wx];
  if (!(t >= 1 && t <= T_EXIT) && t !== T_SECRET) return;
  const nx = bx - wx, nz = by - wy;
  const d = { x: nx ? (nx > 0 ? wx + 1 : wx) + nx * 0.006 : hx - c * 0.07, z: nz ? (nz > 0 ? wy + 1 : wy) + nz * 0.006 : hy - s * 0.07, y: Math.max(0.06, Math.min(0.94, 0.56 + Math.tan(p.pitch || 0) * dist + (Math.random() - 0.5) * 0.07)), nx, nz, size: (big ? 0.2 : 0.1) * (0.8 + Math.random() * 0.4), rot: Math.random() * 6.28 };
  L.decals.push(d);
  if (L.decals.length > 80) L.decals.shift();
}
// gyenge pont: a felső ötödbe célzott találat többet sebez (csak ha a magasság számít)
function headshot(e, t, slope) {
  G.critNext = false;
  if (slope === null || e.type === 'spider' || e.type === 'turret') return;
  const sp = enemySpan(e), hy = EYE + slope * t;
  if (hy > sp[1] - (sp[1] - sp[0]) * 0.22 && hy < sp[1] + VTOL) G.critNext = true;
}
function shootRay(ang, dmg, pierce) {
  const p = G.p, c = Math.cos(ang), s = Math.sin(ang), slope = aimSlope();
  if (pierce) {
    const wall = rayWall(p.x, p.y, c, s, 40), tp = planeDist(slope), wd = Math.min(wall, tp);
    for (const e of G.L.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - p.x, dy = e.y - p.y, t = dx * c + dy * s;
      if (t > 0 && t < wd && Math.abs(dx * s - dy * c) < ENEMIES[e.type].r + 0.1 && inSpan(enemySpan(e), t, slope)) { headshot(e, t, slope); damageEnemy(e, dmg); }
    }
    burst(p.x + c * (wd - 0.08), slope === null ? 0.5 : Math.max(0.03, Math.min(1.6, EYE + slope * wd)), p.y + s * (wd - 0.08), 6, 2, FX_COL.w1, 0.02, 2.5, 0.3);
    if (tp >= wall) wallMark(c, s, wd, true);
    return wd;
  }
  const h = hitscan(ang, 40, 0.05, slope);
  if (h.enemy) { headshot(h.enemy, h.dist, slope); damageEnemy(h.enemy, dmg); }
  else if (h.can) h.can.fuse = 0.05;
  else { burst(p.x + c * (h.dist - 0.08), h.y, p.y + s * (h.dist - 0.08), 2, 1.6, FX_COL.spark, 0.015, 2.5, 0.25); if (!h.plane) wallMark(c, s, h.dist, false); }
  return h.dist;
}
// a lövés zaja felriasztja a közeli ellenfeleket
function noiseAlert(range) {
  const L = G.L;
  for (const e of L.enemies) {
    if (e.alert || e.state === 'dead') continue;
    const f = L.flow[(e.y | 0) * L.w + (e.x | 0)];
    if (f >= 0 && f < range) alertEnemy(e);
  }
}
function fire(alt) {
  const p = G.p, L = G.L, w = WEAPONS[p.cur], a = alt ? w.alt : null, md = upLv('m' + p.cur);
  let cost = alt ? a.ammo : w.ammo;
  if (!alt && p.cur === 5 && md === 2) cost = 4;
  if (!alt && p.cur === 2 && md === 2 && p.freeN) cost = 0;
  if (alt && p.altCool > 0) return;
  if (cost > p.ammo) {
    if (alt) { msg('Kevés az energia a másodlagos tüzeléshez!'); p.altCool = p.altMax = 0.6; return; }
    msg('Elfogyott az energia!');
    let n = 0;
    for (const k of [3, 5, 2, 6, 4, 1]) if (p.weapons[k] && WEAPONS[k].ammo <= p.ammo) { n = k; break; }
    p.cur = n; p.cool = 0.3; G.swapT = 0.2;
    return;
  }
  p.ammo -= cost; p.fireT = 0.1; p.freeN = !p.freeN;
  if (alt) { p.altCool = p.altMax = a.cool * (1 - 0.2 * upLv('alt')); p.cool = Math.max(p.cool, 0.3); }
  else p.cool = w.rate * (1 - 0.08 * upLv('rate')) * (md === 1 && p.cur === 1 ? 0.7 : md === 1 && p.cur === 5 ? 0.65 : md === 1 && p.cur === 3 ? 0.8 : 1);
  G.kick = KICK[p.cur] * (alt ? 1.7 : 1);
  if (p.cur >= 3 || alt) shake(alt ? 0.45 : 0.3);
  SFX.play(alt ? a.sfx : w.sfx); if (NET.on) NET.shot(alt ? a.sfx : w.sfx);
  const mul = (1 + 0.12 * upLv('dmg')) * (md === 2 && p.cur === 1 ? 1.35 : md === 2 && p.cur === 3 ? 1.3 : 1), roll = () => (w.dmg[0] + Math.random() * (w.dmg[1] - w.dmg[0])) * mul;
  if (w.kind === 'melee') {
    if (alt) { // lökéshullám: körben sebez, hátralök és megbénít
      flash(p.x, p.y, false, FX_COL.w0); burst(p.x, 0.4, p.y, 18, 4, FX_COL.w0, 0.02, 2.5, 0.35);
      for (const e of L.enemies) {
        if (e.state === 'dead') continue;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
        if (d > 2.6 || !los(p.x, p.y, e.x, e.y)) continue;
        damageEnemy(e, 16 * mul);
        if (e.state === 'dead' || ENEMIES[e.type].fixed || e === L.boss) continue;
        e.state = 'pain'; e.t = 1.2;
        const k = 0.7 / Math.max(d, 0.3);
        if (canStand(e.x + dx * k, e.y + dy * k, ENEMIES[e.type].r)) { e.x += dx * k; e.y += dy * k; }
      }
    } else {
      const h = hitscan(p.a, 1.4, 0.35);
      if (h.enemy) damageEnemy(h.enemy, roll()); else if (h.can) h.can.fuse = 0.05;
    }
    return;
  }
  if (w.kind === 'flame') {
    if (alt) { const pr = spawnProj(p.x, p.y, p.a, 8, 75 * mul, true, 'P'); pr.big = true; noiseAlert(11); return; }
    const c = Math.cos(p.a), s = Math.sin(p.a);
    for (const d of [0.8, 1.6, 2.4, 3.1]) burst(p.x + c * d, 0.45 + Math.tan(p.pitch || 0) * d, p.y + s * d, 2, 1.2 + d * 0.4, FX_COL.fire, 0.03 + d * 0.012, 2.6, 0.28);
    for (const e of L.enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > 3.5) continue;
      let da = Math.atan2(dy, dx) - p.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) < 0.36 + 0.25 / Math.max(d, 0.5) && los(p.x, p.y, e.x, e.y)) damageEnemy(e, roll(), e.type === 'shield' ? 'blast' : undefined);
    }
    for (const it of L.items) {
      if (it.type !== 'canister' || it.gone || it.fuse >= 0 || Math.hypot(it.x - p.x, it.y - p.y) > 3) continue;
      let da = Math.atan2(it.y - p.y, it.x - p.x) - p.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) < 0.3) it.fuse = 0.4;
    }
    noiseAlert(7);
    return;
  }
  if (w.kind === 'hit') {
    let n = w.pellets || 1, spread = w.spread, pierce = !!w.pierce, k = 1;
    if (alt) { if (p.cur === 5) k = 2.2; else if (p.cur === 1) { pierce = true; k = 3; spread = 0; } else if (p.cur === 2) { n = 5; spread = 0.02; } else { n *= 2; spread = 0.34; } }
    if (md === 1 && p.cur === 2) spread *= 0.3;
    if (p.cur === 4) { if (md === 1) spread *= 0.5; else if (md === 2) n += alt ? 6 : 3; }
    let d = 0, ang = p.a;
    for (let i = 0; i < n; i++) { ang = p.a + (Math.random() - 0.5) * spread; d = shootRay(ang, roll() * k, pierce); }
    G.tracerT = p.cur === 5 ? 0.16 : alt ? 0.09 : 0.05; G.tracerDist = d; G.tracerAng = n > 1 ? p.a : ang;
  } else { const pr = spawnProj(p.x, p.y, p.a, (alt ? 8 : 11) * (md === 1 ? 1.6 : 1), roll() * (alt ? 2.2 : 1), true, 'P'); pr.big = !!alt; }
  noiseAlert(11);
}
function grenRange() { return 7.2 * Math.max(0.35, Math.min(1.5, 1 + (G.p.pitch || 0) * 1.1)); }
function throwGrenade() {
  const p = G.p;
  if (p.down || G.softPause) { G.grenAim = false; return; }
  G.grenAim = false;
  if (p.grenT > 0) return;
  if (p.gren <= 0) { msg('Nincs gránát!'); p.grenT = 0.5; return; }
  p.gren--; p.grenT = 0.6; SFX.play('throw');
  const pr = spawnProj(p.x, p.y, p.a, 8.5, 120, true, 'G');
  pr.life = pr.max = grenRange() / 8.5; pr.big = true; pr.gren = true;
}
// a megjelenítő ebből rajzolja a dobás ívét, amíg a gránátgomb le van nyomva
function grenPath() {
  if (!G.grenAim || G.state !== 'play' || G.p.gren <= 0) return null;
  const p = G.p, c = Math.cos(p.a), s = Math.sin(p.a);
  return { x: p.x, y: p.y, c, s, dist: Math.min(grenRange() + 0.4, rayWall(p.x, p.y, c, s, 12)) };
}

/* ---------- ellenfelek ---------- */
// kétjátékos módban a sebzés a megcélzott játékos gépén érvényesül
function hurt(p, d, sx, sy) { if (p === G.p) damagePlayer(d, sx, sy); else NET.send({ t: 'dmg', d, sx, sy }); }
function enemyAttack(e, def, dist) {
  const p = NET.on ? NET.target(e) : G.p, dm = def.dmg * (0.7 + Math.random() * 0.6);
  if (def.kind === 'warden') {
    if (e.stomp) { // földbe csapás: lökéshullám a közelben
      sfxAt('boom', e.x, e.y); shake(1); flash(e.x, e.y, false, FX_COL.orange); burst(e.x, 0.1, e.y, 26, 5, FX_COL.fire, 0.03, 2.5, 0.5);
      if (dist < 3.3 && los(e.x, e.y, p.x, p.y)) hurt(p, dm * 1.8, e.x, e.y);
    } else {
      const a = Math.atan2(p.y - e.y, p.x - e.x), n = e.phase >= 2 ? 5 : 3;
      sfxAt('eproj', e.x, e.y);
      for (let k = 0; k < n; k++) spawnProj(e.x, e.y, a + (k - (n - 1) / 2) * 0.16, e.phase === 3 ? 9 : 7.5, dm, false, 'E');
    }
    return;
  }
  if (def.kind === 'kami') { // önrobbantó: a közeledben felrobban
    const x = e.x, y = e.y; damageEnemy(e, 9999, 'blast'); explode(x, y, 1.7, def.dmg, 1); return;
  }
  if (def.kind === 'heal') { // a legsérültebb közeli társát javítja; ha nincs kit, gyengén lő
    let best = null;
    for (const o of G.L.enemies) if (o !== e && o.state !== 'dead' && o.hp < o.max * 0.95 && Math.hypot(o.x - e.x, o.y - e.y) < 7 && (!best || o.hp / o.max < best.hp / best.max)) best = o;
    if (best) { best.hp = Math.min(best.max, best.hp + 35); sfxAt('power', best.x, best.y); burst(best.x, 0.6, best.y, 10, 1.6, FX_COL.healer, 0.03, 2.4, 0.6); burst(e.x, 0.7, e.y, 4, 1, FX_COL.healer, 0.02, 2.4, 0.4); }
    else { sfxAt('eshot', e.x, e.y); if (e.see && Math.random() < 0.5) hurt(p, dm, e.x, e.y); }
    return;
  }
  if (def.kind === 'melee') {
    sfxAt('zap', e.x, e.y);
    if (dist < def.range + 0.3) hurt(p, dm, e.x, e.y);
  } else if (def.kind === 'hit') {
    sfxAt(e.type === 'turret' ? 'tshot' : 'eshot', e.x, e.y);
    if (!e.see) return;
    const ch = e.type === 'sniper' ? (p.dashT > 0 ? 0 : 0.92) : Math.max(0.15, Math.min(0.85, 0.9 - dist * 0.06));
    if (Math.random() < ch) hurt(p, dm, e.x, e.y);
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
  const L = G.L, p = NET.on ? NET.target(e) : G.p, def = ENEMIES[e.type];
  if (e.state === 'dead') { e.t += dt; if (e.t < 7 && e.type !== 'spider' && e.type !== 'kami' && Math.random() < dt * 4) burst(e.x + (Math.random() - 0.5) * 0.3, 0.25, e.y + (Math.random() - 0.5) * 0.3, 1, 0.5, FX_COL.smoke, 0.05, 0.2, 1.1); return; }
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
    if (e.state === 'dead') return;
    if (e.t <= 0) { e.state = 'walk'; if (e.type === 'guard') { e.sideT = 0.5; e.strafe = Math.random() < 0.5 ? -1 : 1; } }
    return;
  }
  e.state = 'walk';
  if (e.see && dist < def.range && e.cool <= 0) {
    e.state = 'atk'; e.t = def.atk; e.fired = false; e.stomp = dist < 3;
    e.cool = def.cool * (0.7 + Math.random() * 0.6) * (e.phase === 3 ? 0.6 : e.phase === 2 ? 0.8 : 1);
    if (e.type === 'mech' || e.type === 'warden') sfxAt('charge', e.x, e.y);
    return;
  }
  if (def.fixed) return;
  const px = -dy / Math.max(dist, 0.01), py = dx / Math.max(dist, 0.01); // oldalirány a játékoshoz képest
  if (e.sideT > 0) { // az őrrobot lövés után oldalra lép
    e.sideT -= dt;
    const sp = def.speed * 1.5 * dt * e.strafe * (e.elite === 1 ? 1.5 : 1);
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
  const sp = def.speed * (e.phase === 3 ? 1.5 : 1) * (e.elite === 1 ? 1.5 : 1) * dt, vx = mx * sp, vy = my * sp;
  // a magas ellenfél csak magas mennyezet alatt jár
  if (canStand(e.x + vx, e.y, def.r) && (!def.tall || L.hi[(e.y | 0) * L.w + ((e.x + vx) | 0)])) { e.x += vx; e.moving = true; }
  if (canStand(e.x, e.y + vy, def.r) && (!def.tall || L.hi[((e.y + vy) | 0) * L.w + (e.x | 0)])) { e.y += vy; e.moving = true; }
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
      if (pr.fp && !pr.net) explode(pr.x, pr.y, pr.big ? 2.6 : 1.5, pr.dmg, pr.gren ? 0.5 : 0.3);
      else if (pr.net) { /* a társ lövedéke: a robbanást az ő gépe küldi */ }
      else { flash(pr.x, pr.y, true, FX_COL[pr.kind]); burst(pr.x, 0.5, pr.y, 5, 1.8, FX_COL[pr.kind], 0.02, 2.5, 0.3); }
    }
  }
}
function pickup(it) {
  const p = G.p;
  if (p.down) return;
  switch (it.type) {
    case 'medkit': if (p.hp >= maxHp()) return; p.hp = Math.min(maxHp(), p.hp + 25); msg('Elsősegély +25'); SFX.play('pick'); break;
    case 'ammo': {
      if (p.ammo >= MAX_AMMO) return;
      const n = Math.round((it.small ? 6 : 20) * G.diff.ammo * (1 + 0.25 * upLv('ammo')));
      p.ammo = Math.min(MAX_AMMO, p.ammo + n); msg('Energiacella +' + n); SFX.play('pick'); break;
    }
    case 'armor': if (p.armor >= 100) return; p.armor = Math.min(100, p.armor + 50); msg('Pajzs +50'); SFX.play('pick'); break;
    case 'keyR': p.keyR = true; msg('Piros kulcskártya'); SFX.play('key'); radio('keyR'); it.gone = true; checkpoint(); break;
    case 'keyB': p.keyB = true; msg('Kék kulcskártya'); SFX.play('key'); radio('keyB'); it.gone = true; checkpoint(); break;
    case 'rifle': tip('slots', 'Tipp: fegyvert a lenti számsávon válthatsz – koppints vagy húzd'); p.weapons[2] = true; p.cur = 2; p.ammo = Math.min(MAX_AMMO, p.ammo + 20); msg('Impulzuskarabély!'); SFX.play('weapon'); break;
    case 'plasma': p.weapons[3] = true; p.cur = 3; p.ammo = Math.min(MAX_AMMO, p.ammo + 20); msg('Plazmaágyú!'); SFX.play('weapon'); break;
    case 'chip': p.score += 500; p.chips += 3; msg('Adatchip +3'); SFX.play('pick'); break;
    case 'log': { const lg = Save.data.logs || (Save.data.logs = {}); if (!G.custom) lg[G.levelIdx] = 1; Save.store(); p.score += 200; G.radioQ.push('Napló – ' + G.def.log); msg('Vera naplója (' + Object.keys(lg).length + ' / ' + LEVELS.length + ')'); SFX.play('secret'); break; }
    case 'flame': p.weapons[6] = true; p.cur = 6; p.ammo = Math.min(MAX_AMMO, p.ammo + 40); msg('Lángszóró! Közelről mindent felperzsel, ami előtted van.'); SFX.play('weapon'); break;
    case 'rail': p.weapons[5] = true; p.cur = 5; p.ammo = Math.min(MAX_AMMO, p.ammo + 24); msg('Sínágyú! Átüt mindenen, fejre célozva többet sebez.'); SFX.play('weapon'); break;
    case 'scatter': p.weapons[4] = true; p.cur = 4; p.ammo = Math.min(MAX_AMMO, p.ammo + 20); msg('Szórólövő!'); SFX.play('weapon'); break;
    case 'grenade': tip('gren', 'Tipp: tartsd nyomva a gránát gombot a célzáshoz, engedd el a dobáshoz'); if (p.gren >= maxGren()) return; p.gren++; msg('Gránát +1'); SFX.play('pick'); break;
    default: return;
  }
  it.gone = true; p.pickT = 0.25;
  if (NET.on) NET.send({ t: 'pick', id: it.id, ty: it.type });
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
// érintőképernyős segítség: magától lő, ha ellenfél van a célkeresztben (kontrollerrel kikapcsol)
function autoTarget() {
  if (!IN.touch || IN.pad || Save.data.settings.auto === false) return false;
  const p = G.p, w = WEAPONS[p.cur];
  if (p.ammo < (w.ammo || 0)) return false;
  const range = p.cur === 0 ? 1.6 : 14;
  for (const e of G.L.enemies) {
    if (e.state === 'dead' || (e.hang > 0.5 && !e.alert)) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (d > range) continue;
    let da = Math.atan2(dy, dx) - p.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < Math.atan2(0.32, d) && inSpan(enemySpan(e), d, aimSlope()) && los(p.x, p.y, e.x, e.y)) return true;
  }
  return false;
}
// célzássegítés érintéssel és kontrollerrel: a célkereszt finoman ráhúz a közeli, látható ellenfélre
function aimAssist(dt) {
  if (!(IN.touch || IN.pad) || Save.data.settings.assist === false) return;
  const p = G.p;
  let best = 0.2, turn = 0, tgt = null, td = 1;
  for (const e of G.L.enemies) {
    if (e.state === 'dead' || e.hang > 0.5) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (d > 12 || d < 0.3) continue;
    let da = Math.atan2(dy, dx) - p.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < best && los(p.x, p.y, e.x, e.y)) { best = Math.abs(da); turn = da; tgt = e; td = d; }
  }
  p.a += turn * Math.min(1, 4 * dt);
  if (tgt) { const sp = enemySpan(tgt), want = Math.atan2((sp[0] + sp[1]) / 2 - EYE, td); p.pitch = (p.pitch || 0) + (want - (p.pitch || 0)) * Math.min(1, 7 * dt); p.pitchT = 0.4; }
}
// kitérés: gyors oldallépés a mozgás irányába (álló helyzetből hátra)
function dodge() {
  const p = G.p;
  if (G.state !== 'play' || p.dashCool > 0 || p.down || G.softPause) return;
  let f = -(IN.joyY + IN.padY), s = IN.joyX + IN.padX;
  if (held('fwd')) f += 1; if (held('back')) f -= 1; if (held('left')) s -= 1; if (held('right')) s += 1;
  const l = Math.hypot(f, s);
  if (l < 0.2) { f = -1; s = 0; } else { f /= l; s /= l; }
  p.dashF = f; p.dashS = s; p.dashT = 0.16; p.dashCool = 1.1;
  SFX.play('throw'); buzz(15);
}
// érintésnél az ajtó, a terminál és a lift magától működik; a NYIT gomb csak sima falpanel előtt jelenik meg (titkos fal lehet)
function autoUse(dt) {
  if (!IN.touch || IN.pad) return;
  const L = G.L, p = G.p;
  G.useT = (G.useT || 0) - dt;
  if (G.useT > 0) return;
  G.useT = 0.12;
  const c = Math.cos(p.a), sn = Math.sin(p.a);
  let show = false;
  for (const d of [0.45, 0.8]) {
    const x = (p.x + c * d) | 0, y = (p.y + sn * d) | 0;
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) break;
    const i = y * L.w + x, t = L.map[i];
    if (t === 0) {
      if (L.items.some(it => (it.type === 'switch' ? !(it.useT > G.time) : it.type === 'terminal' && !L.turretsOff) && (it.x | 0) === x && (it.y | 0) === y)) { useAction(); G.useT = 1; }
      else continue;
    } else if (t === T_DOOR || (t === T_DOOR_R && p.keyR) || (t === T_DOOR_B && p.keyB)) { if (!L.dstate[i]) useAction(); }
    else if (t === T_DOOR_G) { if (!L.dstate[i] && !(G.denyT > G.time)) { useAction(); G.denyT = G.time + 3; } }
    else if (t === T_DOOR_R || t === T_DOOR_B || t === T_DOOR_T) { if (!L.dstate[i] && !(G.denyT > G.time)) { useAction(); G.denyT = G.time + 3; } }
    else if (t === T_EXIT) { useAction(); G.useT = 1.5; }
    else if (t === 1 || t === T_SECRET) show = true;
    break;
  }
  if (show !== G.useShown) { G.useShown = show; $('t-use').classList.toggle('ctx', show); }
}
function buzz(ms) { try { if (IN.touch && Save.data.settings.shake && navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* nincs rezgés */ } }
function updatePlayer(dt) {
  const p = G.p, K = IN.keys, sens = Save.data.settings.sens;
  let f = 0, s = 0;
  if (held('fwd') || K.ArrowUp) f += 1;
  if (held('back') || K.ArrowDown) f -= 1;
  if (held('left')) s -= 1;
  if (held('right')) s += 1;
  if (K.ArrowLeft) p.a -= 2.6 * dt;
  if (K.ArrowRight) p.a += 2.6 * dt;
  f -= IN.joyY + IN.padY; s += IN.joyX + IN.padX;
  p.a += IN.padTurn * 2.8 * dt * sens;
  p.a += IN.mdx * 0.0028 * sens; IN.mdx = 0;
  p.a += (IN.tdx || 0) * 0.0073 * (Save.data.settings.tsens || 1); IN.tdx = 0;
  // fel-le nézés: egér, érintés, kontroller, giroszkóp; ha egy ideig nem nyúlsz hozzá, visszaáll vízszintesbe
  const dv = (IN.mdy || 0) * 0.0022 * sens + (IN.tdy || 0) * 0.0045 * (Save.data.settings.tsens || 1) + (IN.padPitch || 0) * 1.8 * dt * sens + (IN.gdy || 0);
  p.a += IN.gdx || 0;
  IN.mdy = IN.tdy = IN.gdx = IN.gdy = 0;
  if (Math.abs(dv) > 0.0005) { p.pitch = Math.max(-0.75, Math.min(0.75, (p.pitch || 0) - dv)); p.pitchT = 1.6; }
  else if (document.pointerLockElement === null && (p.pitchT = (p.pitchT || 0) - dt) < 0) p.pitch = (p.pitch || 0) * Math.max(0, 1 - 3 * dt);
  aimAssist(dt);
  if (p.dashCool > 0) p.dashCool -= dt;
  let boost = 1;
  if (p.dashT > 0) { p.dashT -= dt; f = p.dashF; s = p.dashS; boost = 3.4; }
  else if (IN.joyId !== -1 && Math.hypot(IN.joyX, IN.joyY) > 0.93) boost = 1.3; // teljesen kitolt kar: futás
  const len = Math.hypot(f, s);
  if (len > 1) { f /= len; s /= len; }
  if (len > 0.05) {
    const c = Math.cos(p.a), sn = Math.sin(p.a), sp = 3.6 * dt * boost;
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
    const b0 = p.bob;
    p.bob += dt * 9 * Math.min(1, len);
    if (Math.floor(b0 / Math.PI) !== Math.floor(p.bob / Math.PI)) SFX.play('step');
  }
  autoUse(dt);
  for (const it of G.L.items) { // lézerkapu: ütemre kapcsol, a terminál ezt is leállítja
    if (it.type !== 'gate') continue;
    it.on = !G.L.turretsOff && (G.time + it.x * 0.7 + it.y * 0.3) % 3 < 1.7;
    if (it.on && !(p.gateT > G.time) && Math.abs(p.x - it.x) < 0.45 && Math.abs(p.y - it.y) < 0.45) { p.gateT = G.time + 0.6; damagePlayer(22, it.x, it.y); sfxAt('zap', it.x, it.y); if (!G.said.gate) { G.said.gate = 1; msg('Lézerkapu! Akkor menj át, amikor kialszik.'); } }
  }
  if (p.cool > 0) p.cool -= dt;
  if (p.fireT > 0) p.fireT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.pickT > 0) p.pickT -= dt;
  if (p.altCool > 0) p.altCool -= dt;
  if (p.grenT > 0) p.grenT -= dt;
  if ((IN.mfire || IN.tfire || IN.padFire || held('fire') || K.KeyF || autoTarget()) && p.cool <= 0) fire(false);
  if ((IN.malt || IN.talt || IN.padAlt || held('alt')) && p.cool <= 0 && G.state === 'play') fire(true);
}
function update(dt) {
  const L = G.L;
  G.time += dt;
  if (!G.p.down && !G.softPause) updatePlayer(dt);
  updateDoors(dt);
  if (NET.on && !NET.host) NET.lerp(dt); // vendégként az ellenfeleket a házigazda számolja
  else {
    L.flowT -= dt;
    if (L.flowT <= 0) { L.flowT = 0.3; computeFlow(); }
    for (const e of L.enemies) { updateEnemy(e, dt); if (G.state !== 'play') return; }
    separateEnemies();
  }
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
  for (const v of L.vents) {
    v.t -= dt;
    if (v.t > 0) continue;
    v.t = 0.14;
    if (Math.abs(v.x - G.p.x) + Math.abs(v.y - G.p.y) < 9) burst(v.x + (Math.random() - 0.5) * 0.3, 0.03, v.y + (Math.random() - 0.5) * 0.3, 1, 0.45, FX_COL.steam, 0.07, 0.25, 1.5);
  }
  // áramingadozás: időnként egy pillanatra megvillan-elsötétül a világítás
  if (G.flickT > 0) G.flickT -= dt;
  else if ((G.flickNext -= dt) <= 0) { G.flickNext = 14 + Math.random() * 22; if (Save.data.settings.shake !== false && !G.survival) { G.flickT = 0.3 + Math.random() * 0.25; SFX.play('spark', 0, 0.35); } }
  for (const sp of L.sparks) {
    sp.t -= dt;
    if (sp.t > 0) continue;
    sp.t = 2.5 + Math.random() * 5;
    if (Math.abs(sp.x - G.p.x) + Math.abs(sp.y - G.p.y) > 11) continue;
    burst(sp.x, 0.93, sp.y, 7, 1.6, FX_COL.spark, 0.012, 3, 0.5); flash(sp.x, sp.y, true, FX_COL.w0); sfxAt('spark', sp.x, sp.y);
  }
  if (G.survival) updateSurvival(dt);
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
    if ((n > 0) !== G.combat) { G.combat = n > 0; $('app').classList.toggle('combat', G.combat); }
  }
}
/* ---------- túlélő mód: egyre erősebb hullámok egy arénában ---------- */
function freeTile(minFlow) {
  const L = G.L;
  for (let k = 0; k < 80; k++) {
    const x = 1 + (Math.random() * (L.w - 2) | 0), y = 1 + (Math.random() * (L.h - 2) | 0), i = y * L.w + x;
    if (L.map[i] === 0 && !L.block[i] && L.flow[i] >= minFlow) return [x + 0.5, y + 0.5];
  }
  return null;
}
function startSurvival() {
  G.cheated = G.god = false;
  G.custom = ARENA; G.survival = { wave: 0, t: 3 }; G.diffIdx = 1; G.diff = DIFFS[1]; G.ngp = false; G.cp = null;
  G.snap = { hp: 100, armor: 0, ammo: 80, weapons: [true, true, false, false, true], cur: 4, score: 0, chips: 0, up: {}, gren: 2 };
  startLevel();
  msg('Túlélő mód: készülj!');
}
function updateSurvival(dt) {
  const S = G.survival, L = G.L, p = G.p;
  if (S.t > 0) {
    S.t -= dt;
    if (S.t > 0) return;
    S.wave++; msg(S.wave + '. hullám'); SFX.play('aBoss');
    if (S.wave >= 10) award('wave10');
    L.enemies = L.enemies.filter(e => e.state !== 'dead');
    L.items = L.items.filter(it => !it.gone);
    const pool = ['drone', 'drone'];
    if (S.wave >= 2) pool.push('guard');
    if (S.wave >= 3) pool.push('spider');
    if (S.wave >= 4) pool.push('guard');
    if (S.wave >= 6) pool.push('mech');
    if (S.wave >= 9) pool.push('mech', 'spider');
    const n = Math.min(16, 3 + Math.floor(S.wave * 1.4));
    for (let k = 0; k < n; k++) {
      const f = freeTile(6);
      if (!f) continue;
      const e = mkEnemy(pool[(Math.random() * pool.length) | 0], f[0], f[1]);
      e.hang = 0; e.alert = true; e.cool = 1 + Math.random(); L.enemies.push(e);
      flash(f[0], f[1], true, FX_COL.B);
    }
    const drops = ['medkit', 'ammo', 'ammo'];
    if (S.wave % 2 === 0) drops.push('grenade');
    if (S.wave % 3 === 0) drops.push('armor');
    if (S.wave === 3) drops.push('rifle');
    if (S.wave === 6) drops.push('plasma');
    for (const type of drops) { const f = freeTile(2); if (f) L.items.push({ type, x: f[0], y: f[1], gone: false, fuse: -1, small: false }); }
  } else if (!L.enemies.some(e => e.state !== 'dead')) {
    S.t = 4; p.score += S.wave * 200; msg('Hullám vége! +' + S.wave * 200 + ' pont');
  }
}
/* ---------- ellenőrzőpont: a pálya állapota kulcsfontosságú pillanatokban mentődik ---------- */
function checkpoint() {
  const L = G.L, p = G.p;
  if (G.state !== 'play' || p.hp <= 0 || G.survival) return;
  const open = [];
  for (let i = 0; i < L.map.length; i++) if (L.map[i] === T_SECRET && L.dstate[i] !== 0) open.push(i);
  G.cp = {
    t: G.time, noDmg: G.noDmg, said: Object.assign({}, G.said), kills: L.kills, secrets: L.secrets, off: L.turretsOff, open,
    p: { x: p.x, y: p.y, a: p.a, hp: Math.ceil(p.hp), armor: Math.ceil(p.armor), ammo: p.ammo, weapons: p.weapons.slice(), cur: p.cur, score: p.score, keyR: p.keyR, keyB: p.keyB, chips: p.chips, gren: p.gren, up: Object.assign({}, p.up) },
    en: L.enemies.map(e => [e.type, +e.x.toFixed(2), +e.y.toFixed(2), Math.ceil(e.hp), e.state === 'dead' ? 1 : 0, e.alert ? 1 : 0, e.hang > 0 ? 1 : 0, e.phase]),
    it: L.items.map(it => [it.type, it.x, it.y, it.gone ? 1 : 0, it.small ? 1 : 0])
  };
  if (!G.custom && Save.data.run) { Save.data.run.cp = G.cp; Save.store(); }
  if (G.msgT <= 0) msg('Ellenőrzőpont mentve');
}
function restoreCheckpoint(c) {
  const L = G.L, p = G.p;
  try {
    Object.assign(p, c.p); p.weapons = [0, 1, 2, 3, 4, 5, 6].map(k => !!c.p.weapons[k]); p.up = Object.assign({}, c.p.up);
    if (p.chips === undefined) p.chips = 0;
    if (p.gren === undefined) p.gren = 1;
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
    g.fillStyle = t === 0 ? '#1d2a33' : t === T_EXIT ? '#39ff6a' : t === T_DOOR ? '#2bd66a' : t === T_DOOR_R ? '#ff3030' : t === T_DOOR_B ? '#3a7bff' : t === T_DOOR_T ? '#ffd23a' : t === T_DOOR_G ? '#ff7ad9' : (t === T_SECRET && L.door[i] > 0) ? '#b07aff' : '#6b7884';
    g.fillRect(Math.round(60 + (x - p.x) * S), Math.round(60 + (y - p.y) * S), S, S);
  }
  if (NET.on) { g.fillStyle = NET.mate.down ? '#ff5050' : '#2ee6c8'; g.fillRect(Math.round(60 + (NET.mate.x - p.x) * S) - 2, Math.round(60 + (NET.mate.y - p.y) * S) - 2, 5, 5); }
  g.save(); g.translate(60, 60); g.rotate(p.a);
  g.fillStyle = '#ffe27a'; g.beginPath(); g.moveTo(5, 0); g.lineTo(-4, -3.5); g.lineTo(-4, 3.5); g.fill();
  g.restore();
}
// ha sokáig nem történik semmi (nincs ölés, felvétel), nyíl mutatja a kulcsot vagy a kijáratot
function objArrow() {
  const p = G.p, L = G.L, el = $('objarrow');
  const sig = L.kills * 1000 + L.items.reduce((n, it) => n + (it.gone ? 1 : 0), 0) + (p.keyR ? 7e5 : 0) + (p.keyB ? 9e5 : 0);
  if (sig !== G.objSig) { G.objSig = sig; G.objT = G.time; }
  if (G.state !== 'play' || G.survival || G.time - (G.objT || 0) < 40 || (L.boss && L.boss.state !== 'dead')) { el.classList.add('hidden'); return; }
  let tx, ty, txt = 'KIJÁRAT';
  const key = L.items.find(it => !it.gone && ((it.type === 'keyR' && !p.keyR) || (it.type === 'keyB' && !p.keyB)));
  if (key) { tx = key.x; ty = key.y; txt = 'KULCSKÁRTYA'; }
  else { if (L.exitI === undefined) L.exitI = L.map.indexOf(T_EXIT); if (L.exitI < 0) { el.classList.add('hidden'); return; } tx = L.exitI % L.w + 0.5; ty = ((L.exitI / L.w) | 0) + 0.5; }
  let a = Math.atan2(ty - p.y, tx - p.x) - p.a; a = Math.atan2(Math.sin(a), Math.cos(a));
  el.style.setProperty('--rot', (a * 180 / Math.PI).toFixed(0) + 'deg');
  $('objtxt').textContent = txt + ' · ' + Math.round(Math.hypot(tx - p.x, ty - p.y)) + ' m';
  el.classList.remove('hidden');
}
function hud() {
  const p = G.p, L = G.L;
  objArrow(); tutTick();
  $('h-hp').textContent = Math.max(0, Math.ceil(p.hp));
  $('hud').classList.toggle('low', p.hp <= 25);
  $('hb-hp').style.width = Math.max(0, Math.min(100, p.hp / maxHp() * 100)) + '%';
  $('h-ar').textContent = Math.ceil(p.armor);
  $('hb-ar').style.width = Math.min(100, p.armor) + '%';
  $('h-am').textContent = p.ammo;
  $('h-sc').textContent = p.score;
  $('h-ch').textContent = p.chips;
  const w = WEAPONS[p.cur], sig = p.weapons.join() + p.cur + '|' + p.gren + p.keyR + p.keyB + maxGren();
  if (G.hudSig !== sig) {
    G.hudSig = sig;
    $('h-wp').textContent = w.name;
    $('h-alt').textContent = w.alt.name;
    $('h-slots').innerHTML = WORDER.map((n, i) => '<i class="' + (p.weapons[n] ? 'has' : '') + (n === p.cur ? ' cur' : '') + '">' + (i + 1) + '</i>').join('');
    $('t-gren').classList.toggle('none', p.gren <= 0);
    $('h-gr').textContent = '◆'.repeat(p.gren) + '◇'.repeat(Math.max(0, maxGren() - p.gren));
    $('h-keys').innerHTML = (p.keyR ? '<i style="background:#e03030"></i>' : '') + (p.keyB ? '<i style="background:#3060e8"></i>' : '');
  }
  $('hb-alt').style.width = (p.altCool > 0 ? Math.max(0, 1 - p.altCool / (p.altMax || 1)) * 100 : 100) + '%';
  $('alt-box').classList.toggle('ready', p.altCool <= 0);
  if (IN.touch) {
    const ta = $('t-alt'), pct = Math.round(p.altCool > 0 ? Math.max(0, 1 - p.altCool / (p.altMax || 1)) * 100 : 100);
    if (ta._p !== pct) { ta._p = pct; ta.style.setProperty('--alt', pct); ta.classList.toggle('ready', pct >= 100); }
    if (G.slotT > 0 && (G.slotT -= 1 / 30) <= 0) $('app').classList.add('slotsoff');
  }
  $('vig').style.opacity = p.hp <= 30 && G.state === 'play' ? 0.3 + (30 - p.hp) / 60 : 0;
  $('h-wave').textContent = G.survival ? 'HULLÁM ' + G.survival.wave : '';
  const fl = $('flash');
  if (p.hurtT > 0) { fl.style.background = '#ff0000'; fl.style.opacity = Math.min(0.5, p.hurtT * 1.5); }
  else if (p.pickT > 0) { fl.style.background = '#ffe27a'; fl.style.opacity = p.pickT * 0.6; }
  else fl.style.opacity = 0;
  $('cross').classList.toggle('hit', G.hitT > 0);
  const dd = $('dmgdir');
  if (G.dmgT > 0) { dd.style.opacity = Math.min(1, G.dmgT * 2); dd.style.transform = 'rotate(' + (G.dmgAng + Math.PI / 2) + 'rad)'; }
  else dd.style.opacity = 0;
  const bb = $('bossbar'), b = L.boss;
  if (b && b.alert && b.state !== 'dead') { bb.classList.remove('hidden'); $('bossname').textContent = ENEMIES[b.type].name; $('bossfill').style.width = Math.max(0, b.hp / b.max * 100) + '%'; }
  else bb.classList.add('hidden');
}

/* ---------- képernyők, játékfolyamat ---------- */
function showScreen(id, over) {
  const ui = $('ui');
  document.querySelectorAll('#ui .screen').forEach(s => s.classList.add('hidden'));
  if (!id) { ui.classList.add('hidden'); return; }
  ui.classList.remove('hidden');
  ui.classList.toggle('over', !!over);
  ui.classList.toggle('live', !over && G.menuScene && id !== 's-editor' && id !== 's-load');
  const sc = $(id);
  sc.classList.remove('hidden');
  if (!IN.touch) {
    const b = Array.from(sc.querySelectorAll('.menu button')).find(x => !x.disabled && x.offsetParent !== null);
    if (b) b.focus();
  }
}
function setPlayUI(on) {
  if ($('app').classList.contains('playing') !== !!on) { $('app').classList.toggle('playing', !!on); resize(); }
  $('hud').classList.toggle('hidden', !on);
  if (!on) { $('objarrow').classList.add('hidden'); $('tutbar').classList.add('hidden'); } else if (G.tut) $('tutbar').classList.remove('hidden');
  $('fps').classList.toggle('hidden', !Save.data.settings.fps);
  $('hud-top').classList.toggle('hidden', !on);
  if (!on) $('vig').style.opacity = 0;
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
  IN.mfire = IN.tfire = IN.malt = IN.talt = false; IN.joyX = IN.joyY = 0; IN.mdx = 0; IN.joyId = IN.lookId = IN.fireId = -1;
  for (const k in IN.keys) delete IN.keys[k];
  $('joy-base').classList.add('hidden');
}
function mainMenu() {
  G.state = 'menu'; G.custom = null; G.survival = null; G.daily = null; G.rogue = null;
  setPlayUI(false); unlockPointer(); SFX.music(0);
  if (!G.menuScene) loadMenuScene();
  dailyLabel(); $('b-rogue').querySelector('small').textContent = 'véletlen pályák, egy élet · legjobb: ' + rogueBest();
  $('b-ngp').classList.toggle('hidden', !Save.data.ngp);
  $('b-continue').classList.toggle('hidden', !Save.data.run);
  showScreen('s-main');
}
// a főmenü mögött élő 3D háttér forog: a MAG csarnoka
function loadMenuScene() {
  try {
    const d0 = G.diff; G.diff = DIFFS[1];
    G.L = parseLevel(LEVELS[5]); G.diff = d0;
    G.p = { x: 8.5, y: 6.5, a: 0, bob: 0, cur: 1, cool: 0, fireT: 0, hp: 100, weapons: [], up: {} };
    G.time = 0; G.shake = G.kick = G.swapT = G.tracerT = 0;
    Render.buildLevel(G.L, LEVELS[5].theme);
    G.menuScene = true;
  } catch (e) { G.menuScene = false; }
}
function menuFrame(dt) {
  if (!G.menuScene || !$('ui').classList.contains('live')) return;
  G.menuAcc = (G.menuAcc || 0) + dt;
  if (G.menuAcc < (G.menuGap || 1 / 31)) return;
  G.time += G.menuAcc; G.menuAcc = 0;
  const p = G.p, t = G.time * 0.11 + 1.3;
  p.x = 13 - Math.cos(t) * 5.2; p.y = 6.5 - Math.sin(t) * 3.6; p.a = Math.atan2(6.5 - p.y, 13 - p.x) + 0.25;
  for (const e of G.L.enemies) e.face = Math.atan2(p.y - e.y, p.x - e.x);
  const t0 = performance.now();
  Render.draw();
  // lassú gépen ritkábban rajzol, hogy a menü ne akadjon és ne merítse az akkut
  const cost = (performance.now() - t0) / 1000;
  G.menuGap = cost > 0.02 ? Math.min(0.6, cost * 4) : 1 / 31;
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
  if (!G.custom) { Save.data.run = { level: G.levelIdx, diff: G.diffIdx, snap: G.snap, cp: G.cp, ngp: G.ngp, cheat: G.cheated }; Save.store(); }
  SFX.music([55, 49, 58.27, 46.25, 51.91, 43.65, 61.74, 41.2, 48.99][G.custom ? 3 : G.levelIdx % 9]); SFX.intensity(0);
  if (!cp) radio('start');
  G.tut = null; if (!G.custom && G.levelIdx === 0 && !cp && !Save.data.settings.tutDone) tutStart();
  G.state = 'play'; G.hudSig = null;
  showScreen(null); setPlayUI(true);
  G.slow = 0; scanSeen();
  resize(); lockPointer();
  msg(G.L.name); G.slotT = 4; G.combat = false; $('app').classList.remove('slotsoff', 'combat');
  if (IN.touch && !Save.data.settings.tut && !G.custom) { G.state = 'pause'; G.pausedAt = performance.now(); showScreen('s-tut', true); }
}
function newCampaign(idx, diffIdx) {
  G.diffIdx = diffIdx; G.diff = DIFFS[diffIdx];
  G.cheated = G.god = false;
  G.snap = freshInv(idx); G.cp = null; G.resumeCp = false; G.survival = null;
  G.ngp = !!G.pendingNgp && !!Save.data.ngp;
  if (G.ngp) { const n = Save.data.ngp; G.snap.weapons = [0, 1, 2, 3, 4, 5, 6].map(k => !!n.weapons[k]); G.snap.up = Object.assign({}, n.up); G.snap.chips = n.chips || 0; G.snap.gren = 3; G.snap.ammo = 120; }
  G.pendingNgp = false; G.introNext = 0;
  if (idx === 0) { G.levelIdx = 0; $('intro-text').textContent = INTRO; showScreen('s-intro'); }
  else gotoBrief(idx);
}
function playCustom(def) {
  G.cheated = G.god = false;
  G.custom = def; G.diffIdx = 1; G.diff = DIFFS[1]; G.survival = null; G.ngp = false;
  G.snap = { hp: 100, armor: 0, ammo: 60, weapons: [true, true, false, false, false], cur: 1, score: 0, chips: 0, up: {}, gren: 2 };
  G.cp = null;
  startLevel();
}
/* ---------- napi kihívás: mindenkinek ugyanaz a pálya és módosító ---------- */
const DAILY_MODS = [
  ['Üvegágyú', 'kétszeres sebzést osztasz és kapsz'],
  ['Teljes arzenál', 'minden fegyver nálad van, de az ellenfelek kétszer szívósabbak'],
  ['Szűkös készlet', 'kevés lőszer, nincs gránát, fél páncél sincs'],
  ['Villámkör', 'a szintidő a fele, az időbónusz háromszoros']
];
function dailyInfo() {
  const d = new Date(), date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  let h = 2166136261; for (const c of date) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const pool = [0, 1, 2, 3, 4, 6, 7, 9, 10]; // főellenség nélküli pályák
  return { date, idx: pool[h % pool.length], mod: (h >>> 8) % DAILY_MODS.length };
}
function playDaily() {
  const di = dailyInfo(), base = LEVELS[di.idx];
  G.cheated = G.god = false;
  G.custom = Object.assign({}, base, { par: di.mod === 3 ? Math.round(base.par / 2) : base.par });
  G.daily = di; G.diffIdx = 1; G.diff = DIFFS[1]; G.survival = null; G.ngp = false;
  G.snap = freshInv(di.idx); G.snap.gren = 2;
  if (di.mod === 1) G.snap.weapons = [true, true, true, true, true, true, true];
  if (di.mod === 2) { G.snap.ammo = 25; G.snap.gren = 0; G.snap.armor = 0; }
  G.cp = null;
  startLevel();
  msg('Napi kihívás · ' + DAILY_MODS[di.mod][0]);
}
function dailyLabel() {
  const di = dailyInfo(), sv = Save.data.daily, b = $('b-daily');
  if (b) b.querySelector('small').textContent = LEVELS[di.idx].name + ' · ' + DAILY_MODS[di.mod][0] + (sv && sv.date === di.date ? ' · legjobb: ' + sv.best : '');
}
// ranglista: csak akkor él, ha a data.js-ben be van állítva a szerver címe (LB_URL)
function lbSend(di, score) {
  if (typeof LB_URL !== 'string' || !LB_URL) return;
  const st = Save.data.settings;
  if (!st.nick) { const n = (window.prompt('Név a ranglistára (max. 12 betű):', '') || '').trim().slice(0, 12); if (!n) return; st.nick = n; Save.store(); }
  fetch(LB_URL + '/pont', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nap: di.date, nev: st.nick, pont: score }) })
    .then(r => r.json()).then(list => {
      if (!Array.isArray(list) || G.state !== 'stats') return;
      $('stats-table').insertAdjacentHTML('beforeend', '<tr><td colspan="2">— Mai ranglista —</td></tr>' + list.slice(0, 10).map((r, i) => '<tr><td>' + (i + 1) + '. ' + String(r.nev).replace(/[<>&]/g, '') + '</td><td>' + (r.pont | 0) + '</td></tr>').join(''));
    }).catch(() => {});
}
/* ---------- Behatolás: véletlen pályák, egy élet ---------- */
function rng32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const ROGUE_NAMES = ['Raktársor', 'Szervizszint', 'Gépház', 'Laborfolyosó', 'Rakodó', 'Elosztó', 'Tárolók', 'Legénységi szárny'];
function genLevel(depth, seed) {
  for (let tryN = 0; tryN < 60; tryN++) {
    const R = rng32(seed + tryN * 7919), ri = n => (R() * n) | 0;
    const cols = depth > 4 ? 4 : 3, rws = depth > 1 ? 3 : 2, CW = 8, CH = 7, W = cols * CW + 1, H = rws * CH + 1;
    const g = []; for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x % CW === 0 || y % CH === 0) g[y][x] = (x === 0 || y === 0 || x === W - 1 || y === H - 1) ? (R() < 0.12 && (x % CW !== 0 || y % CH !== 0) ? '=' : '#') : (R() < 0.75 ? '#' : '%');
    // feszítőfa a szobák között
    const n = cols * rws, par = new Array(n).fill(-1), dep = new Array(n).fill(0), seen = new Array(n).fill(false), edges = [];
    const start = ri(n), st = [start]; seen[start] = true;
    const nb = c => { const x = c % cols, y = (c / cols) | 0, o = []; if (x > 0) o.push(c - 1); if (x < cols - 1) o.push(c + 1); if (y > 0) o.push(c - cols); if (y < rws - 1) o.push(c + cols); return o; };
    while (st.length) { const c = st[st.length - 1], o = nb(c).filter(k => !seen[k]); if (!o.length) { st.pop(); continue; } const k = o[ri(o.length)]; seen[k] = true; par[k] = c; dep[k] = dep[c] + 1; edges.push([c, k]); st.push(k); }
    let exit = start; for (let c = 0; c < n; c++) if (dep[c] > dep[exit]) exit = c;
    const halls = [];
    for (let k = 0; k < 3; k++) { const c = ri(n), o = nb(c).filter(q => q !== exit && c !== exit && par[q] !== c && par[c] !== q); if (o.length) { const q = o[ri(o.length)]; if (R() < 0.5) halls.push([c, q]); else edges.push([c, q]); } }
    // összenyitott csarnok: a két szoba közti fal nagy része eltűnik
    for (const [a, b] of halls) { const ax = a % cols, ay = (a / cols) | 0, bx = b % cols, by = (b / cols) | 0;
      if (ay === by) { for (let f = 1; f < CH - 2; f++) g[ay * CH + 1 + f][Math.max(ax, bx) * CW] = '.'; } else for (let f = 1; f < CW - 2; f++) g[Math.max(ay, by) * CH][ax * CW + 1 + f] = '.'; }
    const keyed = depth >= 2;
    for (const [a, b] of edges) {
      const ax = a % cols, ay = (a / cols) | 0, bx = b % cols, by = (b / cols) | 0;
      let ch = 'D'; if (keyed && (a === exit || b === exit)) ch = 'R'; else if (depth >= 3 && R() < 0.2) ch = 'N';
      if (ay === by) g[ay * CH + 2 + ri(CH - 3)][Math.max(ax, bx) * CW] = ch; else g[Math.max(ay, by) * CH][ax * CW + 2 + ri(CW - 3)] = ch;
    }
    const cell = (c, fx, fy) => [(c % cols) * CW + 1 + fx, ((c / cols) | 0) * CH + 1 + fy]; // szobán belül 7×6 mező
    const free = (c, inner) => { for (let k = 0; k < 40; k++) { const [x, y] = inner ? cell(c, 1 + ri(5), 1 + ri(4)) : cell(c, ri(7), ri(6)); if (g[y][x] === '.') return [x, y]; } return null; };
    const put = (c, ch, inner) => { const q = free(c, inner); if (q) g[q[1]][q[0]] = ch; return q; };
    // szobaformák: oszlopok, térelválasztó fal, levágott sarkok
    for (let c = 0; c < n; c++) {
      const v = c === start ? 0 : ri(6), w = (fx, fy) => { const [x, y] = cell(c, fx, fy); g[y][x] = '%'; };
      if (v === 1) { w(1, 1); w(5, 1); w(1, 4); w(5, 4); }
      else if (v === 2) { const top = R() < 0.5; for (let f = 0; f < 3; f++) w(3, top ? 1 + f : 4 - f); }
      else if (v === 3) { for (let f = 0; f < 3; f++) w(2 + f, c === exit ? 4 : 1 + ri(4)); }
      else if (v === 4 && c !== exit) { w(2, 2); w(3, 2); w(4, 2); w(2, 3); w(4, 3); }
    }
    { const [x, y] = cell(start, 3, 3); g[y][x] = '>'; }
    { const [x, y] = cell(exit, 3, 2); g[y][x] = 'X'; }
    const bossLv = depth % 5 === 0;
    if (bossLv) { const [x, y] = cell(exit, 3, 4); g[y][x] = depth % 10 === 0 ? 'Z' : 'W'; }
    const others = []; for (let c = 0; c < n; c++) if (c !== start && c !== exit) others.push(c);
    if (keyed) put(others[ri(others.length)], 'r');
    // díszlet és akadályok (csak a szobák belsejében, hogy ajtót ne zárjanak el)
    for (let c = 0; c < n; c++) { const k = ri(4); for (let i = 0; i < k; i++) put(c, 'tlotCL'[ri(6)], true); }
    if (depth >= 3) for (let i = 0; i < 1 + ri(2); i++) put(others[ri(others.length)], 'J', true);
    if (depth >= 2 && R() < 0.5) put(others[ri(others.length)], 'T', true);
    const pool = ['a', 'b']; if (depth >= 2) pool.push('d', 'a'); if (depth >= 3) pool.push('c', 'e'); if (depth >= 4) pool.push('f', 'b'); if (depth >= 5) pool.push('n', 'f'); if (depth >= 3) pool.push('i', 'i'); if (depth >= 4) pool.push('j');
    const foes = Math.min(26, 4 + depth * 2 + ri(3)) - (bossLv ? 5 : 0);
    for (let i = 0; i < foes; i++) put(i < 2 ? exit : (R() < 0.15 ? exit : others[ri(others.length)]), pool[ri(pool.length)]);
    for (let c = 0; c < n; c++) { if (R() < 0.55) put(c, 'm'); if (R() < 0.3) put(c, 'h'); if (R() < 0.25) put(c, '$'); if (R() < 0.12) put(c, 'g'); if (R() < 0.1) put(c, 's'); }
    const rows = g.map(r => r.join(''));
    // ellenőrzés: a kulcs kulcsos ajtó nélkül, a kijárat kulccsal elérhető; különben új próbálkozás
    const reach = (useKey) => { const sn = new Set(), q = [cell(start, 3, 3)]; sn.add(q[0].join()); let key = false, ex = false;
      while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, ch = rows[ny][nx], id = nx + ',' + ny; if (sn.has(id)) continue;
        if (ch === 'X') { ex = true; continue; } if (ch === '#' || ch === '%' || ch === '=') continue; if (ch === 'R' && !useKey) continue; if ('tloTCL'.includes(ch)) continue;
        if (ch === 'r') key = true; sn.add(id); q.push([nx, ny]); } } return { key, ex, sn }; };
    const a = reach(false), b = reach(true);
    if ((keyed && !a.key) || !b.ex) continue;
    let ok = true; for (let y = 0; y < H && ok; y++) for (let x = 0; x < W; x++) if ('abcdefnijmh$gsrJZW'.includes(rows[y][x]) && !b.sn.has(x + ',' + y)) { ok = false; break; }
    if (!ok) continue;
    const th = LEVELS[ri(LEVELS.length)].theme;
    return { name: ROGUE_NAMES[ri(ROGUE_NAMES.length)] + ' · ' + depth + '. szint', theme: { amb: th.amb, lamp: th.lamp, fog: th.fog }, par: 50 + n * 18, rows,
      radio: { start: depth === 1 ? 'Behatolás: nincs visszaút és nincs mentés. Minden szint után választhatsz egy jutalmat.' : bossLv ? 'Erős jelet fogok a kijáratnál. Valami nagy vár ott.' : '', boss: 'Észrevett! Amíg él, a lift zárva marad.', bossdead: 'Szép munka. A lift szabad.', low: 'Kevés az életerőd – itt nincs második esély.' } };
  }
  return LEVELS[0];
}
function metaLv(id) { const m = Save.data.rogueMeta; return (m && m.up && m.up[id]) || 0; }
function roguePrep() {
  const m = Save.data.rogueMeta || (Save.data.rogueMeta = { cores: 0, up: {} });
  if (!m.cores && !Object.keys(m.up).length) { startRogue(); return; }
  $('shop-title').textContent = 'Behatolás – felkészülés'; $('shop-chips').textContent = 'Adatmag: ' + m.cores + ' · legjobb: ' + rogueBest();
  $('b-shop-go').classList.remove('hidden'); $('b-shop-go').textContent = 'Indulás'; G.shopGo = startRogue;
  const box = $('shop-list'); box.innerHTML = '';
  for (const [id, name, desc, cost] of META) {
    const lv = m.up[id] || 0, max = cost.length, b = document.createElement('button');
    b.innerHTML = name + ' <em>' + '■'.repeat(lv) + '□'.repeat(max - lv) + '</em><small>' + desc + (lv < max ? ' · ára: ' + cost[lv] + ' adatmag' : ' · kész') + '</small>';
    b.disabled = lv >= max || m.cores < cost[lv];
    b.addEventListener('click', () => { m.cores -= cost[lv]; m.up[id] = lv + 1; SFX.play('weapon'); Save.store(); roguePrep(); });
    box.appendChild(b);
  }
  showScreen('s-shop', true);
}
function startRogue() { rogueInit((Date.now() ^ (Math.random() * 1e9)) >>> 0); rogueLevel(); }
function rogueInit(seed) {
  G.cheated = G.god = false; G.daily = null; G.survival = null; G.ngp = false; G.diffIdx = 1; G.diff = DIFFS[1];
  G.rogue = { depth: 1, seed };
  G.snap = { hp: 100 + 15 * metaLv('hp'), armor: 0, ammo: 60 + 30 * metaLv('ammo'), weapons: [true, true, !!metaLv('rifle'), false, false, false], cur: 1, score: 0, chips: 0, up: {}, gren: 2 };
}
function rogueLevel() { G.custom = genLevel(G.rogue.depth, G.rogue.seed + G.rogue.depth * 104729); G.cp = null; startLevel(); }
function rogueBest() { const r = Save.data.rogue; return r ? r.depth + '. szint (' + r.score + ' pont)' : '–'; }
function rogueRecord() {
  if (G.cheated) return; const r = Save.data.rogue, d = G.rogue.depth, s = G.p.score;
  // adatmag: teljesített szintenként egy, főellenségenként három – csak az új részt írja jóvá
  const m = Save.data.rogueMeta || (Save.data.rogueMeta = { cores: 0, up: {} }), earn = (d - 1) + 3 * (G.rogue.bosses || 0);
  if (earn > (G.rogue.paid || 0)) { m.cores += earn - (G.rogue.paid || 0); G.rogue.paid = earn; Save.store(); }
  if (!r || d > r.depth || (d === r.depth && s > r.score)) { Save.data.rogue = { depth: d, score: s }; Save.store(); }
}
// szint után három véletlen jutalom közül egy
function roguePerks() {
  const sn = G.snap, pool = [];
  pool.push(['Elsősegély', '+45 életerő', () => { sn.hp = Math.max(sn.hp, Math.min(100 + 20 * (sn.up.hp || 0), sn.hp + 45)); }]);
  pool.push(['Energiacellák', '+70 energia', () => { sn.ammo = Math.min(MAX_AMMO, sn.ammo + 70); }]);
  pool.push(['Pajzs', '+50 pajzs', () => { sn.armor = Math.min(100, sn.armor + 50); }]);
  pool.push(['Gránátok', '+2 gránát', () => { sn.gren = Math.min(3 + (sn.up.gren || 0), sn.gren + 2); }]);
  const nw = [4, 2, 6, 3, 5].find(k => !sn.weapons[k]);
  if ((sn.up.dmg || 0) <= 1) pool.push(['Túlhajtás (kockázatos)', '+2 sebzésszint, de azonnal −30 életerő', () => { sn.up.dmg = (sn.up.dmg || 0) + 2; sn.hp = Math.max(10, sn.hp - 30); }]);
  pool.push(['Zsoldos alku (kockázatos)', '+4 adatmag most, de a következő szinten minden ellenfél elit', () => { const m = Save.data.rogueMeta || (Save.data.rogueMeta = { cores: 0, up: {} }); m.cores += 4; G.rogue.allElite = G.rogue.depth + 1; Save.store(); }]);
  if (nw) { const f = () => { sn.weapons[nw] = true; sn.cur = nw; }; pool.push(['Új fegyver: ' + WEAPONS[nw].name, 'azonnal a kezedbe kerül', f], ['Új fegyver: ' + WEAPONS[nw].name + ' ', 'azonnal a kezedbe kerül', f]); }
  for (const [id, name, desc, cost] of UPGRADES) if ((sn.up[id] || 0) < cost.length) pool.push([name, desc, () => { sn.up[id] = (sn.up[id] || 0) + 1; if (id === 'hp') sn.hp += 20; }]);
  for (const k in MODS) if (sn.weapons[k] && !sn.up['m' + k]) MODS[k].forEach((m, j) => pool.push([WEAPONS[k].name + ': ' + m[0], m[1], () => { sn.up['m' + k] = j + 1; }]));
  const pick = [];
  const station = G.rogue.depth % 3 === 0; let left = station ? 2 : 1;
  while (pick.length < 3 + metaLv('pick') + (station ? 2 : 0) && pool.length) { const c = pool.splice((Math.random() * pool.length) | 0, 1)[0]; if (!pick.some(q => q[0].trim() === c[0].trim())) pick.push(c); }
  $('shop-title').textContent = station ? 'Ellátóállomás – válassz kettőt' : 'Válassz jutalmat'; $('shop-chips').textContent = 'Behatolás · ' + G.rogue.depth + '. szint teljesítve';
  $('b-shop-go').classList.add('hidden');
  const box = $('shop-list'); box.innerHTML = '';
  for (const [name, desc, fn] of pick) {
    const b = document.createElement('button'); b.innerHTML = name + '<small>' + desc + '</small>';
    b.addEventListener('click', () => { fn(); SFX.play('weapon'); b.disabled = true; if (--left > 0) return; if (NET.conn) { NET.ready(); return; } G.rogue.depth++; rogueLevel(); });
    box.appendChild(b);
  }
  showScreen('s-shop', true);
}
function quitLevel() {
  NET.leave(); G.softPause = false;
  setPlayUI(false); unlockPointer(); SFX.music(0);
  if (G.rogue) { rogueRecord(); G.rogue = null; mainMenu(); }
  else if (G.daily) { G.daily = null; mainMenu(); }
  else if (G.custom && !G.survival) { G.state = 'menu'; G.custom = null; Editor.open(); }
  else mainMenu();
}
function pause() {
  if (G.state !== 'play') return;
  $('b-restart').classList.toggle('hidden', NET.on); $('b-cheat').classList.toggle('hidden', NET.on);
  if (NET.on) { // kétjátékos módban a világ nem áll meg, csak a saját irányítás
    if (G.softPause) { if (performance.now() - G.pausedAt > 400) resume(); return; }
    G.softPause = true; G.pausedAt = performance.now(); NET.send({ t: 'pz', on: 1 });
    resetInput(); unlockPointer(); showScreen('s-pause', true);
    return;
  }
  G.state = 'pause'; G.pausedAt = performance.now();
  resetInput(); unlockPointer(); SFX.intensity(0);
  showScreen('s-pause', true);
}
function resume() {
  if (G.softPause) { G.softPause = false; NET.send({ t: 'pz', on: 0 }); showScreen(null); lockPointer(); return; }
  if (G.state !== 'pause') return;
  G.state = 'play';
  showScreen(null); lockPointer();
}
/* ---------- csalókódok: a műfaj klasszikusai. Használatuk után az adott menetben nincs rekord és teljesítmény ---------- */
const CHEATS = {
  MLI: 'mli', ISTEN: 'god', GOD: 'god', CUCC: 'items', ITEMS: 'items', KULCS: 'keys', KEYS: 'keys',
  TERKEP: 'map', MAP: 'map', VEGE: 'end', END: 'end', UGRAS: 'warp', WARP: 'warp', CHIP: 'chips'
};
function cheat(id, arg) {
  const p = G.p, L = G.L;
  if (!p || !L || (G.state !== 'play' && G.state !== 'pause')) return 'Csak játék közben használható.';
  let text;
  switch (id) {
    case 'mli': // teljes feltöltés, cserébe a pontszám nullázódik
      p.hp = maxHp(); p.armor = 100; p.ammo = 999; p.gren = maxGren(); p.keyR = p.keyB = true; p.score = 0;
      text = 'Élet, pajzs, energia, kulcsok feltöltve. A pontszámod lenullázva!'; break;
    case 'god': G.god = !G.god; text = 'Sérthetetlenség: ' + (G.god ? 'BE' : 'KI'); break;
    case 'items': // minden hívásra a következő fegyver is megjön
      p.ammo = 999; p.gren = maxGren(); p.armor = 100;
      { const k = WORDER.find(w => !p.weapons[w]); if (k !== undefined) p.weapons[k] = true; }
      text = 'Energia, gránát, pajzs és egy újabb fegyver.'; break;
    case 'keys': p.keyR = p.keyB = true; text = 'Mindkét kulcskártya megvan.'; break;
    case 'map': L.seen.fill(1); text = 'A teljes térkép felfedve.'; break;
    case 'chips': p.chips += 10; text = '+10 adatchip.'; break;
    case 'end':
      if (G.survival) return 'Túlélő módban nincs kijárat.';
      G.cheated = true; G.state = 'play'; showScreen(null); levelDone(); return 'Pálya lezárva.';
    case 'warp': {
      if (G.custom) return 'Csak a kampányban lehet szintet ugrani.';
      let n = parseInt(arg, 10);
      n = n >= 1 && n <= LEVELS.length ? n - 1 : (G.levelIdx + 1) % LEVELS.length;
      G.cheated = true;
      G.snap = { hp: Math.ceil(p.hp), armor: Math.ceil(p.armor), ammo: p.ammo, weapons: p.weapons.slice(), cur: p.cur, score: p.score, chips: p.chips, up: Object.assign({}, p.up), gren: p.gren };
      G.levelIdx = n; G.cp = null; startLevel();
      return 'Ugrás: ' + (n + 1) + '. szint.';
    }
    default: return 'Ismeretlen kód.';
  }
  G.cheated = true; G.hudSig = null; SFX.play('secret'); msg('CSALÁS: ' + text); hud();
  return text;
}
// billentyűkombinációk: M+L+I együtt, illetve Tab + betű
function comboCheat(c) {
  const K = IN.keys;
  if (K.KeyM && K.KeyL && K.KeyI) { cheat('mli'); return true; }
  if (!K.Tab) return false;
  const id = { KeyG: 'god', KeyI: 'items', KeyK: 'keys', KeyM: 'map', KeyE: 'end', KeyW: 'warp', KeyC: 'chips' }[c];
  if (!id) return false;
  cheat(id); return true;
}
function submitCheat() {
  const raw = $('cheat-in').value.trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/);
  const id = CHEATS[raw[0]];
  const res = id ? cheat(id, raw[1]) : 'Ismeretlen kód.';
  $('cheat-out').textContent = res;
  $('cheat-in').value = '';
}
function levelDone() {
  const L = G.L, p = G.p;
  G.state = 'stats';
  $('objarrow').classList.add('hidden');
  unlockPointer(); SFX.play('win'); SFX.intensity(0); G.cp = null;
  const bonus = Math.max(0, Math.round(G.par - G.time)) * (G.daily && G.daily.mod === 3 ? 30 : 10);
  p.score += bonus;
  const mm = Math.floor(G.time / 60), ss = Math.floor(G.time % 60);
  const rows = [
    ['Idő', mm + ':' + (ss < 10 ? '0' : '') + ss],
    ['Ellenfelek', L.kills + ' / ' + L.enemies.length],
    ['Titkos kamrák', L.secrets + ' / ' + L.totalSecrets],
    ['Időbónusz', '+' + bonus],
    ['Pontszám', p.score]
  ];
  // mellékcélok: mindegyik két adatchipet ér
  const goals = [['Minden ellenfél megsemmisítve', L.kills >= L.enemies.length], ['Szintidőn belül', G.time <= G.par]];
  if (L.totalSecrets > 0) goals.push(['Minden titkos kamra megtalálva', L.secrets >= L.totalSecrets]);
  let earn = 2;
  for (const g of goals) { if (g[1]) earn += 2; rows.push([(g[1] ? '✔ ' : '✘ ') + g[0], G.custom ? '' : g[1] ? '+2 chip' : '–']); }
  if (!G.custom) { p.chips += earn; rows.push(['Adatchip', p.chips + ' (+' + earn + ')']); }
  { const st = 1 + Math.floor(2 * goals.filter(g => g[1]).length / goals.length); $('stats-stars').innerHTML = [1, 2, 3].map(k => '<i class="' + (k <= st ? 'on' : '') + '">★</i>').join(''); }
  $('stats-table').innerHTML = rows.map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('');
  hud();
  if (G.daily) {
    const d = Save.data, di = G.daily, old = d.daily && d.daily.date === di.date ? d.daily.best : 0;
    if (!G.cheated) { d.daily = { date: di.date, best: Math.max(old, p.score) }; Save.store(); lbSend(di, p.score); }
    $('stats-table').insertAdjacentHTML('beforeend', '<tr><td>Napi kihívás · ' + DAILY_MODS[di.mod][0] + '</td><td>legjobb: ' + Math.max(old, p.score) + '</td></tr>');
  }
  if (!G.custom) {
    const d = Save.data, idx = G.levelIdx;
    if (!G.cheated) { d.best[idx] = Math.max(d.best[idx] || 0, p.score); d.times[idx] = Math.min(d.times[idx] || 1e9, Math.round(G.time)); }
    if (idx === 0) award('first');
    if (L.kills >= L.enemies.length) award('clean');
    if (L.totalSecrets > 0 && L.secrets >= L.totalSecrets) award('secrets');
    if (G.time <= G.par) award('fast');
    if (G.noDmg) award('nodmg');
    if (idx + 1 >= LEVELS.length && G.diffIdx === 2) award('veteran');
    G.snap = { hp: Math.ceil(p.hp), armor: Math.ceil(p.armor), ammo: p.ammo, weapons: p.weapons.slice(), cur: p.cur, score: p.score, chips: p.chips, up: Object.assign({}, p.up), gren: p.gren };
    if (idx + 1 >= LEVELS.length && !G.cheated) { d.ngp = { weapons: p.weapons.slice(), up: Object.assign({}, p.up), chips: p.chips }; if (G.ngp) award('ngp'); }
    if (idx + 1 < LEVELS.length) { d.unlocked = Math.max(d.unlocked, idx + 1); d.run = { level: idx + 1, diff: G.diffIdx, snap: G.snap, ngp: G.ngp, cheat: G.cheated }; }
    else d.run = null;
    Save.store();
  }
  showScreen('s-stats', true);
}
function afterStats() {
  if (G.rogue) { const p = G.p; G.snap = { hp: Math.ceil(p.hp), armor: Math.ceil(p.armor), ammo: p.ammo, weapons: p.weapons.slice(), cur: p.cur, score: p.score, chips: 0, up: Object.assign({}, p.up), gren: p.gren }; rogueRecord(); roguePerks(); return; }
  if (G.custom) { quitLevel(); return; }
  if (G.levelIdx + 1 >= LEVELS.length) afterShop(); else openShop();
}
// fejlesztések vásárlása a pályák között, adatchipekből
function openShop() {
  const sn = G.snap;
  sn.up = sn.up || {}; sn.chips = sn.chips || 0;
  $('shop-title').textContent = 'Fejlesztések'; $('b-shop-go').classList.remove('hidden'); $('b-shop-go').textContent = 'Tovább'; G.shopGo = null;
  $('shop-chips').textContent = 'Adatchip: ' + sn.chips;
  const box = $('shop-list');
  box.innerHTML = '';
  for (const [id, name, desc, cost] of UPGRADES) {
    const lv = sn.up[id] || 0, max = cost.length, b = document.createElement('button');
    b.innerHTML = name + ' <em>' + '■'.repeat(lv) + '□'.repeat(max - lv) + '</em><small>' + desc + (lv < max ? ' · ára: ' + cost[lv] + ' chip' : ' · kész') + '</small>';
    b.disabled = lv >= max || sn.chips < cost[lv];
    b.addEventListener('click', () => {
      sn.chips -= cost[lv]; sn.up[id] = lv + 1;
      if (id === 'hp') sn.hp += 20;
      if (lv + 1 >= max) award('maxed');
      SFX.play('weapon'); Save.store(); openShop();
    });
    box.appendChild(b);
  }
  // fegyvermódosítás: fegyverenként a kettő közül csak az egyik vehető meg
  for (const k in MODS) {
    if (!sn.weapons[k]) continue;
    MODS[k].forEach((m, j) => {
      const have = sn.up['m' + k] || 0, b = document.createElement('button');
      b.innerHTML = WEAPONS[k].name + ': ' + m[0] + '<small>' + m[1] + (have === j + 1 ? ' · beszerelve' : have ? ' · a másikat választottad' : ' · ára: ' + MOD_COST + ' chip') + '</small>';
      b.disabled = !!have || sn.chips < MOD_COST;
      b.addEventListener('click', () => { sn.chips -= MOD_COST; sn.up['m' + k] = j + 1; SFX.play('weapon'); Save.store(); openShop(); });
      box.appendChild(b);
    });
  }
  showScreen('s-shop', true);
}
function afterShop() {
  const idx = G.levelIdx;
  if (idx + 1 >= LEVELS.length) {
    G.state = 'menu'; setPlayUI(false);
    SFX.music(0); $('win-text').textContent = OUTRO;
    $('win-score').textContent = 'Végső pontszám: ' + G.p.score + ' · ' + G.diff.name + (G.ngp ? ' · Új játék+' : '');
    showScreen('s-win');
  } else if (idx === 8) { // az Őr után: harmadik felvonás
    G.state = 'menu'; setPlayUI(false); G.introNext = 9;
    $('intro-text').textContent = MIDTRO2; showScreen('s-intro');
  } else if (idx === 5) { // a MAG után: második felvonás
    G.state = 'menu'; setPlayUI(false); G.introNext = 6;
    $('intro-text').textContent = MIDTRO; showScreen('s-intro');
  } else gotoBrief(idx + 1);
}

/* ---------- bemenet ---------- */
function enableTouch() {
  if (IN.touch) return;
  IN.touch = true;
  $('app').classList.add('touchon');
  unlockPointer();
  if (G.state === 'play' || G.state === 'pause') $('touch').classList.remove('hidden');
}
function setupInput() {
  const app = $('app');
  addEventListener('keydown', e => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (G.rebind) { // billentyű-újrakiosztás: a következő lenyomott gomb lesz az új
      e.preventDefault();
      if (e.code !== 'Escape') { Save.data.settings.keys[G.rebind] = e.code; Save.store(); }
      G.rebind = null; showKeys();
      return;
    }
    IN.keys[e.code] = true;
    if (G.state === 'play') {
      if (!e.repeat) {
        const c = e.code;
        if (comboCheat(c)) { /* csalókód futott le */ }
        else if (c === 'Space' || c === 'Enter' || c === bind('use')) useAction();
        else if (c === bind('next')) nextWeapon(1);
        else if (c === bind('gren')) G.grenAim = true;
        else if (c === bind('map')) toggleMap();
        else if (c === 'Escape' || c === 'KeyP') pause();
        else if (/^Digit[1-7]$/.test(c)) selectWeapon(WORDER[+c[5] - 1]);
      }
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
    } else if (G.state === 'pause' && (e.code === 'Escape' || e.code === 'KeyP') && performance.now() - G.pausedAt > 400) resume();
  });
  addEventListener('keyup', e => { delete IN.keys[e.code]; if (e.code === bind('gren') && G.grenAim && G.state === 'play') throwGrenade(); });
  addEventListener('blur', () => { for (const k in IN.keys) delete IN.keys[k]; IN.mfire = IN.malt = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  app.addEventListener('pointerdown', e => {
    SFX.init();
    if (e.pointerType === 'touch') { enableTouch(); return; }
    if (e.pointerType === 'mouse' && G.state === 'play' && !e.target.closest('#ui')) { if (e.button === 0) IN.mfire = true; else if (e.button === 2) IN.malt = true; lockPointer(); }
  });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse') { if (e.button === 2) IN.malt = false; else IN.mfire = false; } });
  addEventListener('mousemove', e => { if (document.pointerLockElement === app && G.state === 'play') { IN.mdx += e.movementX; IN.mdy = (IN.mdy || 0) + e.movementY; } });
  app.addEventListener('wheel', e => { if (G.state === 'play') nextWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  app.addEventListener('contextmenu', e => { if (G.state === 'play') e.preventDefault(); });
  // véletlen nagyítás tiltása: csippentés, dupla koppintás (iOS-en a viewport tiltása önmagában nem elég)
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  document.addEventListener('touchstart', e => { if (e.touches.length > 1 || G.state === 'play') e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || G.state === 'play' || e.scale && e.scale !== 1) e.preventDefault(); }, { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTouchEnd < 350 && G.state === 'play') e.preventDefault(); lastTouchEnd = n; }, { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  window.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === app;
    if (!locked && G.hadLock && G.state === 'play') pause();
    G.hadLock = locked;
  });

  // érintés: bal oldal mozgás, jobb oldal forgás
  const tl = $('t-left'), tr = $('t-right'), base = $('joy-base'), knob = $('joy-knob');
  tl.addEventListener('pointerdown', e => {
    if (IN.joyId !== -1) return;
    const now = performance.now();
    if (now - (IN.lastL || 0) < 300 && G.state === 'play') dodge();
    IN.lastL = now;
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
    const now = performance.now();
    if (now - (IN.lastR || 0) < 320) { IN.tfire = true; IN.lookFire = true; }
    IN.lastR = now;
    IN.lookId = e.pointerId; IN.lookX = e.clientX; IN.lookY = e.clientY; IN.lookT = now;
    try { tr.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ }
  });
  // gyorsuló forgás: lassú húzás pontos, gyors húzás nagyot fordít
  const lookMove = (dx, now, last) => { const v = Math.abs(dx) / Math.max(4, now - last); IN.tdx = (IN.tdx || 0) + dx * (0.55 + Math.min(1.5, v * 1.1)); };
  tr.addEventListener('pointermove', e => { if (e.pointerId !== IN.lookId) return; const now = performance.now(); lookMove(e.clientX - IN.lookX, now, IN.lookT); IN.tdy = (IN.tdy || 0) + (e.clientY - IN.lookY); IN.lookX = e.clientX; IN.lookY = e.clientY; IN.lookT = now; });
  const lookEnd = e => { if (e.pointerId !== IN.lookId) return; IN.lookId = -1; if (IN.lookFire) { IN.lookFire = false; IN.tfire = false; } };
  tr.addEventListener('pointerup', lookEnd); tr.addEventListener('pointercancel', lookEnd);

  // két tűzgomb, mint a mobilos lövöldékben: a jobb oldali húzva céloz is, a bal oldalival a jobb hüvelykujj szabadon forgathat
  for (const fid of ['t-fire', 't-fire2']) {
    const fb = $(fid); let id = -1, fx = 0, fy = 0, ft = 0;
    fb.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); IN.tfire = true; id = e.pointerId; fx = e.clientX; fy = e.clientY; ft = performance.now(); fb.classList.add('on');
      try { fb.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ }
    });
    fb.addEventListener('pointermove', e => { if (e.pointerId !== id || fid === 't-fire2') return; const now = performance.now(); lookMove(e.clientX - fx, now, ft); IN.tdy = (IN.tdy || 0) + (e.clientY - fy); fx = e.clientX; fy = e.clientY; ft = now; });
    const end = e => { if (e.pointerId !== id) return; IN.tfire = false; id = -1; fb.classList.remove('on'); };
    fb.addEventListener('pointerup', end); fb.addEventListener('pointercancel', end);
  }

  const tap = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); SFX.init(); if (G.state === 'play') fn(); });
  tap('t-use', useAction);
  const gb = $('t-gren');
  gb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); SFX.init(); if (G.state === 'play') { G.grenAim = true; gb.classList.add('on'); try { gb.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ } } });
  gb.addEventListener('pointerup', () => { gb.classList.remove('on'); if (G.grenAim && G.state === 'play') throwGrenade(); G.grenAim = false; });
  gb.addEventListener('pointercancel', () => { gb.classList.remove('on'); G.grenAim = false; });
  const ab = $('t-alt');
  ab.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); IN.talt = true; ab.classList.add('on'); try { ab.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ } });
  const altEnd = () => { IN.talt = false; ab.classList.remove('on'); };
  ab.addEventListener('pointerup', altEnd); ab.addEventListener('pointercancel', altEnd);
  tap('t-dodge', dodge);
  // fegyverváltás: koppintás a számra, vagy húzás a fegyversávon
  const slots = $('h-slots'); let swX = null;
  slots.addEventListener('pointerdown', e => { if (G.state !== 'play') return; G.slotT = 3; $('app').classList.remove('slotsoff'); e.preventDefault(); e.stopPropagation(); swX = e.clientX; try { slots.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ } });
  slots.addEventListener('pointerup', e => {
    if (swX === null || G.state !== 'play') return;
    const dx = e.clientX - swX; swX = null;
    if (Math.abs(dx) > 24) nextWeapon(dx > 0 ? 1 : -1);
    else { const el = document.elementFromPoint(e.clientX, e.clientY), k = el && el.parentNode === slots ? Array.prototype.indexOf.call(slots.children, el) : -1; if (k >= 0) selectWeapon(WORDER[k]); else nextWeapon(1); }
  });
  $('minimap').addEventListener('pointerdown', e => { if (G.state === 'play' && IN.touch) { e.preventDefault(); $('minimap').classList.toggle('bigmap'); } });
  // gombok áthúzása: Beállítások → Gombok elrendezése
  const tw = $('touch');
  let drag = null;
  tw.addEventListener('pointerdown', e => {
    if (!G.layoutEdit) return;
    e.stopPropagation(); e.preventDefault();
    const b = e.target.closest('.tb'); if (!b || b.classList.contains('small')) return;
    const tp = Save.data.settings.tpos, o = tp[b.id] || [0, 0];
    drag = { b, id: e.pointerId, x: e.clientX, y: e.clientY, ox: o[0], oy: o[1] };
  }, true);
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    Save.data.settings.tpos[drag.b.id] = [Math.round(drag.ox + e.clientX - drag.x), Math.round(drag.oy + e.clientY - drag.y)];
    applyLayout();
  });
  addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) { drag = null; Save.store(); } });
  tap('t-pause', pause);
}
function applyLayout() {
  const s = Save.data.settings, k = s.tbs || 1;
  $('app').classList.toggle('lay-simple', s.tlay !== 'full');
  for (const b of document.querySelectorAll('#touch .tb:not(.small)')) { const o = (s.tpos || {})[b.id] || [0, 0]; b.style.transform = 'translate(' + o[0] + 'px,' + o[1] + 'px) scale(' + k + ')'; }
}
function layoutEdit(on) {
  G.layoutEdit = on;
  $('app').classList.toggle('layout', on);
  $('touch').classList.toggle('hidden', !on && !(IN.touch && (G.state === 'play' || G.state === 'pause')));
  $('layout-bar').classList.toggle('hidden', !on);
  $('ui').classList.toggle('hidden', on);
}
// giroszkópos célzás (kísérleti): a telefon forgatása finoman mozgatja a nézést
function setGyro(on) {
  Save.data.settings.gyro = on; Save.store();
  if (!on || G.gyroOn) return;
  const start = () => {
    G.gyroOn = true;
    addEventListener('devicemotion', e => {
      const r = e.rotationRate;
      if (!r || !Save.data.settings.gyro || G.state !== 'play' || !IN.touch) return;
      const dt = Math.min(0.05, (e.interval || 16) / 1000), ang = (screen.orientation && screen.orientation.angle) || 0, sg = ang === 270 || ang === -90 ? -1 : 1, k = Math.PI / 180 * dt;
      const yaw = Math.abs(ang) === 90 || ang === 270 ? (r.alpha || 0) * sg : (r.beta || 0), pit = Math.abs(ang) === 90 || ang === 270 ? (r.beta || 0) * -sg : (r.alpha || 0);
      if (Math.abs(yaw) > 1.5) IN.gdx = (IN.gdx || 0) - yaw * k;
      if (Math.abs(pit) > 1.5) IN.gdy = (IN.gdy || 0) - pit * k;
    });
  };
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().then(r => { if (r === 'granted') start(); }).catch(() => { /* nem engedélyezte */ });
    else start();
  } catch (e) { /* nincs giroszkóp */ }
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
    G.snap = r.snap; G.cp = null; G.ngp = !!r.ngp; G.survival = null; G.cheated = !!r.cheat; G.god = false; gotoBrief(r.level);
    G.resumeCp = !!r.cp;
    if (r.cp) $('brief-text').textContent = LEVELS[r.level].brief + ' (Folytatás a mentett ellenőrzőponttól.)';
  });
  on('b-intro-go', () => gotoBrief(G.introNext || 0));
  on('b-cp', () => startLevel(true));
  on('b-ach', () => {
    const a = Save.data.ach;
    $('ach-list').innerHTML = ACHS.map(x => '<li class="' + (a[x[0]] ? 'done' : '') + '"><b>' + (a[x[0]] ? '✔ ' : '○ ') + x[1] + '</b><span>' + x[2] + '</span></li>').join('');
    showScreen('s-ach');
  });
  on('b-new', () => { G.pendingLevel = 0; G.pendingNgp = false; showDiff(); });
  on('b-ngp', () => { G.pendingLevel = 0; G.pendingNgp = true; showDiff(); });
  on('b-surv', startSurvival);
  on('b-daily', playDaily);
  on('b-rogue', roguePrep);
  on('b-coop', NET.open); on('b-coop-host', NET.hostRoom); on('b-coop-join', NET.join); on('b-coop-start', NET.start);
  on('b-coop-back', () => { const mid = !!G.rogue; NET.leave(); if (mid) quitLevel(); else showScreen('s-main'); });
  on('b-shop-go', () => { const f = G.shopGo; G.shopGo = null; (f || afterShop)(); });
  on('b-keys', showKeys);
  on('b-keys-reset', () => { Save.data.settings.keys = {}; Save.store(); showKeys(); });
  on('b-keys-back', () => { G.rebind = null; showSettings(G.setBack === 's-pause'); });
  on('b-levels', () => {
    const box = $('level-list');
    box.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      if (i % 3 === 0 || i === 0) { if ([0, 6, 9].includes(i)) { const hd = document.createElement('p'); hd.className = 'act'; hd.textContent = i === 0 ? 'Első felvonás – a MAG' : i === 6 ? 'Második felvonás – Vera' : 'Harmadik felvonás – a híd'; box.appendChild(hd); } }
      const b = document.createElement('button');
      const best = Save.data.best[i];
      const tm = Save.data.times[i], ts = tm ? ' · ' + Math.floor(tm / 60) + ':' + (tm % 60 < 10 ? '0' : '') + tm % 60 : '';
      b.innerHTML = (i + 1) + '. ' + lv.name + (Save.data.logs && Save.data.logs[i] ? '<span class="st" title="napló megvan">✎</span>' : '') + '<small>' + (i > Save.data.unlocked ? 'zárolva' : best ? 'legjobb: ' + best + ' pont' + ts : 'még nem teljesítve') + '</small>';
      b.disabled = i > Save.data.unlocked;
      b.addEventListener('click', () => { G.pendingLevel = i; G.pendingNgp = false; showDiff(); });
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
  on('b-restart', () => { G.cp = null; if (G.survival) startSurvival(); else if (G.rogue) startRogue(); else startLevel(); });
  on('b-pause-set', () => { G.setBack = 's-pause'; showSettings(true); });
  on('b-pause-help', () => { G.helpBack = 's-pause'; showScreen('s-help', true); });
  on('b-quit', quitLevel);
  on('b-cheat', () => { $('cheat-in').value = ''; $('cheat-out').textContent = ''; showScreen('s-cheat', true); $('cheat-in').focus(); });
  on('b-cheat-go', submitCheat);
  on('b-cheat-back', () => showScreen('s-pause', true));
  $('cheat-in').addEventListener('keydown', e => { if (e.key === 'Enter') submitCheat(); });
  on('b-next', afterStats);
  on('b-retry', () => { G.cp = null; if (NET.conn) { NET.start(); return; } if (G.survival) startSurvival(); else if (G.rogue) startRogue(); else startLevel(); });
  on('b-dead-quit', quitLevel);
  on('b-win-menu', mainMenu);

  $('set-vol').addEventListener('input', e => { Save.data.settings.vol = e.target.value / 100; SFX.setVolume(Save.data.settings.vol); SFX.play('pick'); Save.store(); });
  $('set-sens').addEventListener('input', e => { Save.data.settings.sens = e.target.value / 100; Save.store(); });
  $('set-map').addEventListener('change', e => { Save.data.settings.map = e.target.checked; Save.store(); });
  $('set-gfx').addEventListener('change', e => setGfx(e.target.value));
  $('set-mus').addEventListener('input', e => { Save.data.settings.mus = e.target.value / 100; SFX.setMusicVolume(Save.data.settings.mus); Save.store(); });
  $('set-assist').addEventListener('change', e => { Save.data.settings.assist = e.target.checked; Save.store(); });
  $('set-tbs').addEventListener('input', e => { Save.data.settings.tbs = e.target.value / 100; applyLayout(); Save.store(); });
  $('set-fov').addEventListener('input', e => { Save.data.settings.fov = +e.target.value; Save.store(); Render.setFov(+e.target.value); $('set-fov-v').textContent = e.target.value + '°'; if (G.L && G.state !== 'play') Render.draw(); });
  for (const tb of document.querySelectorAll('.tabs button')) tb.addEventListener('click', () => { for (const o of document.querySelectorAll('.tabs button')) o.classList.toggle('sel', o === tb); document.querySelector('#s-settings .form').dataset.show = tb.dataset.tab; });
  $('set-fps').addEventListener('change', e => { Save.data.settings.fps = e.target.checked; Save.store(); $('fps').classList.toggle('hidden', !e.target.checked); });
  on('b-bench', () => {
    if (G.state !== 'menu') { $('bench-out').textContent = 'A teszt a főmenüből indítható (játék közben a képkocka-számlálót kapcsold be).'; return; }
    $('bench-out').textContent = 'Mérés folyamatban, kb. 6 másodperc…'; Render.setScale(1); Render.setQuality('high'); G.bench = { t: -0.5, n: 0, res: [], gap: G.menuGap }; G.menuGap = 0.001;
  });
  $('set-tsens').addEventListener('input', e => { Save.data.settings.tsens = e.target.value / 100; Save.store(); });
  $('set-tlay').addEventListener('change', e => { Save.data.settings.tlay = e.target.value; Save.store(); applyLayout(); });
  $('set-gyro').addEventListener('change', e => setGyro(e.target.checked));
  $('set-dmgnum').addEventListener('change', e => { Save.data.settings.dmgnum = e.target.checked; Save.store(); });
  on('b-layout', () => layoutEdit(true));
  on('b-layout-done', () => layoutEdit(false));
  on('b-layout-reset', () => { Save.data.settings.tpos = {}; Save.store(); applyLayout(); });
  on('b-tut-ok', () => { Save.data.settings.tut = true; Save.store(); G.state = 'pause'; resume(); });
  $('set-auto').addEventListener('change', e => { Save.data.settings.auto = e.target.checked; Save.store(); });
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
function keyName(c) {
  return c.replace(/^Key|^Digit/, '').replace(/^Arrow/, 'Nyíl ').replace('ControlLeft', 'Bal Ctrl').replace('ControlRight', 'Jobb Ctrl').replace('ShiftLeft', 'Bal Shift').replace('ShiftRight', 'Jobb Shift').replace('AltLeft', 'Bal Alt').replace('Space', 'Szóköz');
}
function showKeys() {
  const box = $('keys-list');
  box.innerHTML = '';
  for (const [id, label] of BINDS) {
    const b = document.createElement('button');
    b.textContent = label + ': ' + (G.rebind === id ? '… nyomj meg egy gombot' : keyName(bind(id)));
    b.addEventListener('click', () => { G.rebind = id; showKeys(); });
    box.appendChild(b);
  }
  showScreen('s-keys', G.setBack === 's-pause');
}
/* ---------- kontroller (gamepad) ---------- */
const PAD = { prev: [], t: 0 };
function pollPad(dt) {
  IN.padX = IN.padY = IN.padTurn = IN.padPitch = 0; IN.padFire = IN.padAlt = false;
  let gp = null;
  try { gp = navigator.getGamepads ? Array.from(navigator.getGamepads()).find(g => g && g.connected) : null; } catch (e) { gp = null; }
  if (!!gp !== !!IN.pad) { IN.pad = !!gp; $('app').classList.toggle('padon', IN.pad); if (G.state === 'play') msg(gp ? 'Kontroller csatlakoztatva' : 'Kontroller leválasztva'); }
  if (!gp) return;
  const dz = v => Math.abs(v) < 0.18 ? 0 : v, b = i => !!(gp.buttons[i] && gp.buttons[i].pressed), hit = i => b(i) && !PAD.prev[i];
  if (G.state === 'play') {
    IN.padX = dz(gp.axes[0] || 0); IN.padY = dz(gp.axes[1] || 0); IN.padTurn = dz(gp.axes[2] || 0); IN.padPitch = dz(gp.axes[3] || 0);
    if (hit(2)) dodge();
    IN.padFire = b(7); IN.padAlt = b(6);
    if (hit(0)) useAction();
    if (hit(1)) throwGrenade();
    if (hit(4)) nextWeapon(-1);
    if (hit(5)) nextWeapon(1);
    if (hit(3)) toggleMap();
    if (hit(9)) pause();
  } else {
    const ay = gp.axes[1] || 0, dir = b(13) || ay > 0.6 ? 1 : b(12) || ay < -0.6 ? -1 : 0;
    PAD.t -= dt;
    if (!dir) PAD.t = 0;
    else if (PAD.t <= 0) {
      PAD.t = 0.25;
      const list = Array.from(document.querySelectorAll('#ui .screen:not(.hidden) button')).filter(x => !x.disabled && x.offsetParent !== null);
      if (list.length) list[(list.indexOf(document.activeElement) + dir + list.length) % list.length].focus();
    }
    if (hit(0) && document.activeElement && document.activeElement.tagName === 'BUTTON') { SFX.init(); document.activeElement.click(); }
    else if ((hit(9) || hit(1)) && G.state === 'pause' && !$('s-pause').classList.contains('hidden')) resume();
  }
  for (let i = 0; i < gp.buttons.length; i++) PAD.prev[i] = b(i);
}
function showSettings(over) {
  const s = Save.data.settings, r = $('b-reset');
  $('set-vol').value = Math.round(s.vol * 100);
  $('set-sens').value = Math.round(s.sens * 100);
  $('set-map').checked = !!s.map;
  $('set-mus').value = Math.round(s.mus * 100);
  $('set-shake').checked = !!s.shake;
  $('set-auto').checked = s.auto !== false;
  $('set-assist').checked = s.assist !== false;
  $('set-tbs').value = Math.round((s.tbs || 1) * 100);
  $('set-tsens').value = Math.round((s.tsens || 1) * 100);
  $('set-fps').checked = !!s.fps; $('bench-out').textContent = '';
  $('set-fov').value = s.fov || 68; $('set-fov-v').textContent = (s.fov || 68) + '°';
  $('set-gyro').checked = !!s.gyro;
  $('set-tlay').value = s.tlay === 'full' ? 'full' : 'simple';
  $('set-dmgnum').checked = s.dmgnum !== false;
  $('set-sub').checked = !!s.bigsub;
  $('set-gfx').value = Render.quality;
  r.dataset.sure = ''; r.textContent = 'Mentés törlése';
  r.classList.toggle('hidden', over);
  showScreen('s-settings', over);
}

/* ---------- indulás ---------- */
let lastT = 0;
// képkocka-számláló és teljesítményteszt
const FPS = { n: 0, t: 0, worst: 0 };
function fpsTick(raw) {
  const B = G.bench;
  if (B && raw < 0.5) {
    B.t += raw; if (B.t > 0) B.n++;
    if (B.t >= 3) {
      B.res.push(Math.round(B.n / B.t)); B.t = -0.5; B.n = 0;
      if (B.res.length === 1) Render.setQuality('low');
      else {
        G.bench = null; G.menuGap = B.gap; Render.setQuality(Save.data.settings.gfx);
        const [hi, lo] = B.res;
        $('bench-out').textContent = 'Magas: ' + hi + ' kép/mp · Alacsony: ' + lo + ' kép/mp. Javaslat: ' + (hi >= 45 ? 'Magas grafika – bírja a készülék.' : lo >= 30 ? 'Alacsony grafika.' : 'Alacsony grafika; a játék magától csökkenti a felbontást, ha kell.');
      }
    }
  }
  if (!Save.data.settings.fps) return;
  FPS.n++; FPS.t += raw; if (raw > FPS.worst) FPS.worst = raw;
  if (FPS.t >= 0.5) { $('fps').textContent = Math.round(FPS.n / FPS.t) + ' kép/mp · leglassabb ' + Math.round(FPS.worst * 1000) + ' ms' + (Render.scale < 1 ? ' · felbontás ' + Math.round(Render.scale * 100) + '%' : ''); FPS.n = 0; FPS.t = 0; FPS.worst = 0; }
}
// kiképzés az első pályán: öt lépés, magától pipálódik
function tutStart() {
  const p = G.p;
  G.tut = { x: p.x, y: p.y, a: p.a, turn: 0, ammo: p.ammo, done: [0, 0, 0, 0, 0] };
  const t = IN.touch;
  $('tutbar').innerHTML = '<b>KIKÉPZÉS</b>' + [t ? 'Mozogj: bal hüvelykujj' : 'Mozogj: W A S D', t ? 'Nézz körül: húzd a jobb oldalt' : 'Nézz körül: egér', t ? 'Lőj: célkeresztes gomb' : 'Lőj: bal egérgomb', t ? 'Nyiss ajtót: sétálj neki' : 'Nyiss ajtót: E', 'Semmisíts meg egy ellenfelet'].map(x => '<li>' + x + '</li>').join('');
  $('tutbar').classList.remove('hidden');
}
function tutTick() {
  const T = G.tut, p = G.p, L = G.L; if (!T) return;
  let d = p.a - T.a; d = Math.atan2(Math.sin(d), Math.cos(d)); T.turn += Math.abs(d); T.a = p.a;
  const now = [Math.hypot(p.x - T.x, p.y - T.y) > 2.5, T.turn > 1.5, p.ammo < T.ammo || p.fireT > 0, L.active.length > 0 || T.done[3], L.kills > 0];
  const li = $('tutbar').querySelectorAll('li');
  now.forEach((v, i) => { if (v && !T.done[i]) { T.done[i] = 1; li[i].classList.add('ok'); SFX.play('pick'); } });
  if (T.done.every(Boolean)) { G.tut = null; Save.data.settings.tutDone = true; Save.store(); msg('Kiképzés kész – sok sikert!'); setTimeout(() => $('tutbar').classList.add('hidden'), 1500); }
}
function frame(t) {
  requestAnimationFrame(frame);
  const raw = (t - lastT) / 1000, dt = Math.min(0.05, raw);
  lastT = t;
  if (dt <= 0) return;
  pollPad(dt);
  fpsTick(raw);
  if (NET.conn) NET.tick(dt);
  if (G.state === 'menu') { menuFrame(dt); return; }
  if (G.state !== 'play') return;
  update(dt);
  Render.draw();
  if ((++G.frameN & 3) === 0 && G.state === 'play') {
    hud(); scanSeen();
    if (Save.data.settings.map) drawMinimap();
  }
  // tartósan lassú képfrissítésnél magától egyszerűbb grafikára vált
  // először a felbontást veszi lejjebb lépcsőkben, csak utána a minőséget
  G.slow = raw > 0.045 && raw < 0.5 ? G.slow + 1 : Math.max(0, G.slow - 2);
  if (G.slow > 90) {
    G.slow = 0;
    if (Render.scale > 0.6) Render.setScale(Render.scale - 0.15);
    else if (Render.quality === 'high') { setGfx('low'); msg('Lassú a megjelenítés: egyszerűbb grafikára váltottam.'); }
  }
}
function setGfx(q) {
  Save.data.settings.gfx = q; Save.store();
  Render.setScale(1); Render.setQuality(q);
  G.slow = 0;
  if (G.L && G.state !== 'menu' && G.state !== 'play') Render.draw();
}
async function boot() {
  Save.load();
  SFX.setVolume(Save.data.settings.vol); SFX.setMusicVolume(Save.data.settings.mus);
  $('app').classList.toggle('bigsub', !!Save.data.settings.bigsub);
  if (!Save.data.settings.tpos) Save.data.settings.tpos = {};
  if (Save.data.settings.gyro) addEventListener('pointerdown', () => setGyro(true), { once: true });
  applyLayout();
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) { IN.touch = true; $('app').classList.add('touchon'); }
  G.mctx = $('minimap').getContext('2d');
  setupInput(); setupMenus();
  showScreen('s-load');
  let ok = false;
  if (window.Render) {
    try { ok = await Render.init($('view'), IN.touch, v => { $('load-bar').style.width = Math.round(v * 100) + '%'; }); } catch (e) { console.error(e); ok = false; }
  } else $('nogl').textContent = 'A játék moduljai nem töltődtek be. Webszerverről (http/https címről) kell megnyitni, nem fájlként.';
  if (!ok) { $('nogl').classList.remove('hidden'); showScreen(null); return; }
  Render.setQuality(Save.data.settings.gfx); Render.setFov(Save.data.settings.fov || 68);
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 250));
  mainMenu();
  requestAnimationFrame(frame);
  // telepíthető változat: a fájlok gyorsítótárból is betöltődnek (offline is fut)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { /* enélkül is megy */ });
}
const Game = { playCustom, showScreen, mainMenu, Save };
addEventListener('DOMContentLoaded', boot);
