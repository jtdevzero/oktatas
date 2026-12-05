// Istenek Ostroma – szimuláció: pálya, útkeresés, egységek, harc, építés
import { MW, MH, UNITS, BLDS, AGES, PANTH, POWERS, RES_OF, DIFF, UPS } from './data.js';
import { setupAI, tickAI } from './ai.js';

const W = MW, H = MH, N = W * H;

function rng32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------- játék létrehozása ----------
export function newGame(opts) {
  const g = {
    W, H, time: 0, nextId: 1, units: [], blds: [], byId: new Map(), proj: [], fx: [], events: [], over: null,
    water: new Uint8Array(N), resT: new Uint8Array(N), resA: new Uint16Array(N), occ: new Int32Array(N), tvar: new Uint8Array(N),
    rng: rng32(opts.seed || (Math.random() * 1e9) | 0), diff: DIFF[opts.diff] || DIFF.normal, players: [], resDirty: true, pathBudget: 0,
    map: opts.map || 'mixed', theme: opts.theme || 'grass',
    bases: [[12, H - 13], [W - 13, 12]], aiT: 0, lastAlert: null, alertT: -99,
  };
  const pk = Object.keys(PANTH);
  const p0 = PANTH[opts.pantheon] ? opts.pantheon : 'greek';
  const others = pk.filter(k => k !== p0);
  const p1 = others[(g.rng() * others.length) | 0];
  g.players.push(mkPlayer(0, p0, false), mkPlayer(1, p1, true));
  genMap(g);
  // játékos kezdés
  const [bx, by] = g.bases[0];
  const keep = addBld(g, 'keep', 0, bx - 1, by - 1, true);
  g.players[0].keep = keep.id;
  for (let i = 0; i < 5; i++) addUnit(g, 'villager', 0, bx - 2 + i + 0.5, by - 2.5);
  spawnHero(g, g.players[0]);
  setupAI(g);
  g.players.push(Object.assign(mkPlayer(2, 'greek', false), { wild: true }));
  for (let k = 0; k < 4; k++) herd(g, 'deer', 3); for (let k = 0; k < 2; k++) herd(g, 'mammoth', 2); for (let k = 0; k < 2; k++) herd(g, 'boar', 1); for (let k = 0; k < 2; k++) herd(g, 'wolf', 2);
  return g;
}

// ---------- mentés ----------
export function saveGame(g) {
  return JSON.stringify({ ...g, proj: [], fx: [], events: [] }, (k, v) => v instanceof Map ? undefined : ArrayBuffer.isView(v) ? { __ta: v.constructor.name, d: Array.from(v) } : v);
}
export function loadGame(s) {
  const TA = { Uint8Array, Uint16Array, Int32Array };
  const g = JSON.parse(s, (k, v) => v && v.__ta ? new TA[v.__ta](v.d) : v);
  g.byId = new Map(); for (const e of g.units) g.byId.set(e.id, e); for (const e of g.blds) g.byId.set(e.id, e);
  g.rng = rng32((Math.random() * 1e9) | 0); g.resDirty = true; g.proj = []; g.fx = []; g.events = [];
  return g;
}

// ---------- vadon élő állatok ----------
function herd(g, type, n) {
  const R = g.rng, ok = (x, y) => x > 2 && y > 2 && x < W - 3 && y < H - 3 && !g.water[y * W + x] && !g.resT[y * W + x] && !g.occ[y * W + x] && g.bases.every(b => Math.hypot(x - b[0], y - b[1]) > 13);
  for (let t = 0; t < 30; t++) {
    const x = 4 + (R() * (W - 8)) | 0, y = 4 + (R() * (H - 8)) | 0; if (!ok(x, y)) continue;
    for (const [cx, cy] of [[x, y], [W - 1 - x, H - 1 - y]]) for (let i = 0; i < n; i++) { const px = cx + (i % 2), py = cy + (i >> 1); if (ok(px, py)) addUnit(g, type, 2, px + 0.5, py + 0.5); }
    return;
  }
}
const tame = u => { const w = UNITS[u.type].wild; return !!w && w !== 'pred' && u.order.t !== 'attack'; };
function wildReact(g, t, src) {
  const w = UNITS[t.type].wild;
  if (w === 'prey') { if (t.order.t !== 'move') { const dx = t.x - src.x, dy = t.y - src.y, l = Math.hypot(dx, dy) || 1, n = nearestFree(g, Math.max(2, Math.min(W - 3, (t.x + dx / l * 5) | 0)), Math.max(2, Math.min(H - 3, (t.y + dy / l * 5) | 0)), 2); if (n) { t.order = { t: 'move', dx: n[0], dy: n[1] }; t.path = null; } } }
  else if (w === 'giant' && !t.tgt) cmdAttack(g, [t.id], src.id);
}
function carcass(g, e, meat) {
  const cx = e.x | 0, cy = e.y | 0;
  for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = cx + dx, y = cy + dy; if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
    const i = y * W + x; if (g.water[i] || g.resT[i] || g.occ[i]) continue;
    g.resT[i] = 5; g.resA[i] = meat; g.resDirty = true;
    for (const u of g.units) if (u.type === 'villager' && u.tgt === e.id) cmdGather(g, [u.id], x, y);
    return;
  }
}

function mkPlayer(id, pantheon, ai) {
  return {
    id, pantheon, ai, age: -1, aging: null, pop: 0, cap: 10, keep: 0, heroT: 0, hero: 0,
    res: { food: 300, wood: 300, stone: 150, gold: 100, favor: 0 }, pcd: {}, up: { atk: 0, arm: 0, wall: 0 },
  };
}

function genMap(g) {
  const R = g.rng, bases = g.bases;
  for (let i = 0; i < N; i++) g.tvar[i] = (R() * 255) | 0;
  const inb = (x, y) => x >= 1 && y >= 1 && x < W - 1 && y < H - 1;
  const far = (x, y, d) => bases.every(b => Math.max(Math.abs(x - b[0]), Math.abs(y - b[1])) > d);
  const set = (x, y, t, a) => { if (!inb(x, y)) return; const i = y * W + x; if (g.water[i] || g.resT[i]) return; g.resT[i] = t; g.resA[i] = a; };
  const both = (x, y, fn) => { fn(x, y); fn(W - 1 - x, H - 1 - y); };
  const blob = (x, y, r, fn) => {
    const ir = Math.ceil(r);
    for (let dy = -ir; dy <= ir; dy++) for (let dx = -ir; dx <= ir; dx++) {
      if (Math.hypot(dx, dy) <= r * (0.7 + R() * 0.4)) fn(x + dx, y + dy);
    }
  };
  const rnd = () => [4 + (R() * (W - 8)) | 0, 4 + (R() * (H - 8)) | 0];
  const MT = { mixed: [5, 20], forest: [3, 40], open: [0, 8], river: [0, 18] }[g.map] || [5, 20];
  for (let k = 0; k < MT[0]; k++) { const [x, y] = rnd(); if (!far(x, y, 20)) continue; blob(x, y, 2 + R() * 2.2, (a, b) => both(a, b, (p, q) => { if (inb(p, q)) g.water[q * W + p] = 1; })); }
  // folyó a két vár között, három gázlóval
  if (g.map === 'river') for (let i = 3; i < W - 3; i++) { if ([16, 36, 55].some(f => Math.abs(i - f) <= 2)) continue; for (let w = -1; w <= 1; w++) { const x = i + w, y = i; if (inb(x, y)) g.water[y * W + x] = 1; } }
  for (let k = 0; k < MT[1]; k++) { const [x, y] = rnd(); if (!far(x, y, 13)) continue; blob(x, y, 2 + R() * 2.5, (a, b) => both(a, b, (p, q) => set(p, q, 1, 80))); }
  for (let k = 0; k < 4; k++) { const [x, y] = rnd(); if (!far(x, y, 16)) continue; blob(x, y, 1.3, (a, b) => both(a, b, (p, q) => set(p, q, 2, 350))); }
  for (let k = 0; k < 4; k++) { const [x, y] = rnd(); if (!far(x, y, 16)) continue; blob(x, y, 1.3, (a, b) => both(a, b, (p, q) => set(p, q, 3, 350))); }
  // közép: nagy aranyér – érdemes érte harcolni
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = ((H / 2 | 0) + dy) * W + (W / 2 | 0) + dx; g.water[i] = 0; g.resT[i] = 3; g.resA[i] = 500; }
  // bázisok környéke tiszta, garantált nyersanyagokkal
  bases.forEach((b, k) => {
    const sx = k ? -1 : 1, sy = k ? 1 : -1;
    for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) { const x = b[0] + dx, y = b[1] + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = y * W + x; g.water[i] = 0; g.resT[i] = 0; g.resA[i] = 0; }
    const P = (f, gg) => [b[0] + sx * f, b[1] + sy * gg];
    const clr = (x, y) => { if (inb(x, y)) { const i = y * W + x; g.water[i] = 0; g.resT[i] = 0; } };
    for (let f = -5; f <= -4; f++) for (let gg = 2; gg <= 4; gg++) { const [x, y] = P(f, gg); set(x, y, 4, 150); }
    const cheb = (x, y) => Math.max(Math.abs(x - b[0]), Math.abs(y - b[1]));
    [[13, -3], [-3, 13]].forEach(c => { const [x, y] = P(c[0], c[1]); blob(x, y, 3, (p, q) => { if (cheb(p, q) > 9) { clr(p, q); set(p, q, 1, 80); } }); });
    for (let f = 11; f <= 12; f++) for (let gg = 4; gg <= 5; gg++) { const [x, y] = P(f, gg); clr(x, y); set(x, y, 2, 350); }
    for (let f = 4; f <= 5; f++) for (let gg = 11; gg <= 12; gg++) { const [x, y] = P(f, gg); clr(x, y); set(x, y, 3, 350); }
  });
}

// ---------- entitások ----------
export function addUnit(g, type, owner, x, y) {
  const d = UNITS[type];
  const u = {
    id: g.nextId++, kind: 'u', type, owner, x, y, px: x, py: y, hp: d.hp, maxHp: d.hp, order: { t: 'idle' }, path: null, pi: 0, pbreach: false,
    tgt: 0, auto: false, cd: 0, scan: g.rng() * 0.4, rep: 0, carry: 0, ct: null, gt: 0, gs: 'go', face: owner ? -1 : 1, anim: 0, atkAnim: 0,
    froz: 0, buff: 0, slow: 0, breach: 0, ign: 0, ignT: 0, ht: 0, hitT: 0, goalT: -1, role: null,
  };
  g.units.push(u); g.byId.set(u.id, u);
  return u;
}

export function addBld(g, type, owner, tx, ty, built) {
  const d = BLDS[type];
  let hp = d.hp; if (g.players[owner].pantheon === 'egypt') hp = Math.round(hp * 1.2);
  const b = {
    id: g.nextId++, kind: 'b', type, owner, tx, ty, w: d.w, h: d.h, x: tx + d.w / 2, y: ty + d.h / 2, hp: built ? hp : Math.max(1, hp * 0.1), maxHp: hp,
    built: !!built, prog: built ? 1 : 0, queue: [], qt: 0, rally: null, cd: 0, worker: 0, hitT: 0,
  };
  for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) g.occ[y * W + x] = b.id;
  g.blds.push(b); g.byId.set(b.id, b);
  return b;
}

function spawnHero(g, p) {
  const k = g.byId.get(p.keep); if (!k) return;
  const s = freeAround(g, k, p.id);
  const u = addUnit(g, PANTH[p.pantheon].hero, p.id, s[0] + 0.5, s[1] + 0.5);
  p.hero = u.id;
  return u;
}

export function kill(g, e) {
  if (e.dead) return;
  if (e.kind === 'b' && e.gar && e.gar.length) ungarrison(g, e);
  e.dead = true; g.byId.delete(e.id);
  if (e.kind === 'u') {
    const i = g.units.indexOf(e); if (i >= 0) g.units.splice(i, 1);
    g.fx.push({ k: 'puff', x: e.x, y: e.y, t: 0, life: 0.6 });
    g.events.push({ s: 'death', x: e.x, y: e.y });
    if (UNITS[e.type].meat) carcass(g, e, UNITS[e.type].meat);
    const p = g.players[e.owner];
    if (p.hero === e.id) { p.hero = 0; p.heroT = 45; if (!p.ai) g.events.push({ msg: 'A hősöd elesett! 45 másodperc múlva visszatér a Citadellába.' }); }
  } else {
    const i = g.blds.indexOf(e); if (i >= 0) g.blds.splice(i, 1);
    for (let y = e.ty; y < e.ty + e.h; y++) for (let x = e.tx; x < e.tx + e.w; x++) if (g.occ[y * W + x] === e.id) g.occ[y * W + x] = 0;
    if (!BLDS[e.type].trap) { g.fx.push({ k: 'rubble', x: e.x, y: e.y, t: 0, life: 1.1, r: e.w }); g.events.push({ s: 'crash', x: e.x, y: e.y }); }
    if (e.type === 'keep') g.over = { winner: 1 - e.owner, time: g.time };
  }
}

// ---------- segédek ----------
export const afford = (p, c) => !c || Object.keys(c).every(k => p.res[k] >= c[k]);
const pay = (p, c) => { if (c) for (const k in c) p.res[k] -= c[k]; };
const refund = (p, c) => { if (c) for (const k in c) p.res[k] += c[k]; };

export function pass(g, i, o) {
  if (g.water[i] || g.resT[i]) return false;
  const b = g.occ[i]; if (!b) return true;
  const e = g.byId.get(b); if (!e) return true;
  const d = BLDS[e.type];
  return !!d.trap || (!!d.gate && e.owner === o);
}
function cost(g, i, o, br) {
  if (g.water[i] || g.resT[i]) return 0;
  const b = g.occ[i]; if (!b) return 1;
  const e = g.byId.get(b); if (!e) return 1;
  const d = BLDS[e.type];
  if (d.trap) return 1;
  if (e.owner === o) return d.gate ? 1 : 0;
  return br ? 6 + e.hp / 50 : 0;
}
function rectDist(x, y, b) {
  const dx = x < b.tx ? b.tx - x : x > b.tx + b.w ? x - b.tx - b.w : 0;
  const dy = y < b.ty ? b.ty - y : y > b.ty + b.h ? y - b.ty - b.h : 0;
  return Math.hypot(dx, dy);
}
export const entDist = (x, y, e) => e.kind === 'b' ? rectDist(x, y, e) : Math.hypot(e.x - x, e.y - y);

export function nearestFree(g, x, y, o) {
  x = Math.max(0, Math.min(W - 1, x | 0)); y = Math.max(0, Math.min(H - 1, y | 0));
  if (pass(g, y * W + x, o)) return [x, y];
  for (let r = 1; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    if (pass(g, ny * W + nx, o)) return [nx, ny];
  }
  return null;
}
function freeAround(g, b, o) {
  for (let r = 1; r < 6; r++) for (let y = b.ty - r; y < b.ty + b.h + r; y++) for (let x = b.tx - r; x < b.tx + b.w + r; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    if (x >= b.tx && x < b.tx + b.w && y >= b.ty && y < b.ty + b.h) continue;
    if (pass(g, y * W + x, o) && !g.occ[y * W + x]) return [x, y];
  }
  return [b.tx, b.ty + b.h];
}
function spread(g, x, y, n, o) {
  const s = nearestFree(g, x, y, o); if (!s) return [];
  const out = [], seen = new Set([s[1] * W + s[0]]), q = [s];
  while (q.length && out.length < n) {
    const [cx, cy] = q.shift(); out.push([cx, cy]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const i = ny * W + nx; if (seen.has(i) || !pass(g, i, o)) continue; seen.add(i); q.push([nx, ny]);
    }
  }
  return out;
}
export function nearestRes(g, x, y, t, maxR) {
  let best = null, bd = 1e9;
  const x0 = Math.max(0, x - maxR), x1 = Math.min(W - 1, x + maxR), y0 = Math.max(0, y - maxR), y1 = Math.min(H - 1, y + maxR);
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
    if (g.resT[yy * W + xx] !== t) continue;
    const d = (xx - x) * (xx - x) + (yy - y) * (yy - y); if (d < bd) { bd = d; best = [xx, yy]; }
  }
  return best;
}

// ---------- A* ----------
const gS = new Float32Array(N), from = new Int32Array(N), seen = new Uint32Array(N), done = new Uint32Array(N);
const hI = new Int32Array(N * 8), hF = new Float32Array(N * 8); let hn = 0, stampV = 0;
function hpush(i, f) { let n = hn++; while (n > 0) { const p = (n - 1) >> 1; if (hF[p] <= f) break; hI[n] = hI[p]; hF[n] = hF[p]; n = p; } hI[n] = i; hF[n] = f; }
function hpop() {
  const top = hI[0]; const li = hI[--hn], lf = hF[hn]; let n = 0;
  for (;;) { let c = 2 * n + 1; if (c >= hn) break; if (c + 1 < hn && hF[c + 1] < hF[c]) c++; if (hF[c] >= lf) break; hI[n] = hI[c]; hF[n] = hF[c]; n = c; }
  hI[n] = li; hF[n] = lf; return top;
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
function astar(g, sx, sy, r, adj, o, br) {
  const s = sy * W + sx; stampV++; hn = 0; gS[s] = 0; from[s] = -1; seen[s] = stampV; hpush(s, 0);
  let goal = -1;
  while (hn) {
    const c = hpop(); if (done[c] === stampV) continue; done[c] = stampV;
    const cx = c % W, cy = (c - cx) / W;
    const dx = cx < r[0] ? r[0] - cx : cx > r[2] ? cx - r[2] : 0, dy = cy < r[1] ? r[1] - cy : cy > r[3] ? cy - r[3] : 0, dd = dx > dy ? dx : dy;
    if ((adj ? dd === 1 : dd === 0) && (c === s || cost(g, c, o, false) === 1)) { goal = c; break; }
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX[k], ny = cy + DY[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx; if (done[ni] === stampV) continue;
      const cc = cost(g, ni, o, br); if (!cc) continue;
      if (k >= 4 && (cost(g, cy * W + nx, o, false) !== 1 || cost(g, ny * W + cx, o, false) !== 1)) continue;
      const ng = gS[c] + (k >= 4 ? 1.4142 : 1) + cc - 1;
      if (seen[ni] !== stampV || ng < gS[ni]) {
        seen[ni] = stampV; gS[ni] = ng; from[ni] = c;
        const hx = nx < r[0] ? r[0] - nx : nx > r[2] ? nx - r[2] : 0, hy = ny < r[1] ? r[1] - ny : ny > r[3] ? ny - r[3] : 0;
        hpush(ni, ng + (hx > hy ? hx + 0.4142 * hy : hy + 0.4142 * hx));
      }
    }
  }
  if (goal < 0) return null;
  const path = []; for (let c = goal; c !== s; c = from[c]) path.push(c);
  return path.reverse();
}
// 1 = van út, 0 = nincs, -1 = később (keret elfogyott)
function reqPath(g, u, r, adj, allowBr) {
  if (g.pathBudget <= 0) return -1;
  g.pathBudget--;
  const sx = Math.max(0, Math.min(W - 1, u.x | 0)), sy = Math.max(0, Math.min(H - 1, u.y | 0));
  let p = astar(g, sx, sy, r, adj, u.owner, false); u.pbreach = false;
  if (!p && allowBr) { g.pathBudget--; p = astar(g, sx, sy, r, adj, u.owner, true); u.pbreach = !!p; }
  u.path = p; u.pi = 0; u.rep = 0.5 + g.rng() * 0.3;
  return p ? 1 : 0;
}

// ---------- parancsok ----------
function resetUnit(u) { u.tgt = 0; u.auto = false; u.breach = 0; u.path = null; u.gs = 'go'; }
export function cmdMove(g, ids, x, y, amove) {
  const us = ids.map(i => g.byId.get(i)).filter(u => u && u.kind === 'u'); if (!us.length) return;
  const sp = spread(g, x, y, us.length, us[0].owner);
  us.forEach((u, i) => { const t = sp[i] || sp[0]; if (!t) return; resetUnit(u); u.order = { t: amove ? 'amove' : 'move', dx: t[0], dy: t[1] }; });
}
export function cmdAttack(g, ids, tid) {
  const t = g.byId.get(tid); if (!t) return;
  for (const i of ids) {
    const u = g.byId.get(i); if (!u || u.kind !== 'u') continue;
    const d = UNITS[u.type];
    if (d.onlyBld && t.kind !== 'b') { resetUnit(u); u.order = { t: 'move', dx: t.x | 0, dy: t.y | 0 }; continue; }
    resetUnit(u); u.order = { t: 'attack' }; u.tgt = tid;
  }
}
export function cmdGather(g, ids, tx, ty) {
  const rt = g.resT[ty * W + tx]; if (!rt) return;
  for (const i of ids) { const u = g.byId.get(i); if (!u || u.type !== 'villager') continue; resetUnit(u); u.order = { t: 'gather', rt, gx: tx, gy: ty }; }
}
export function cmdFarm(g, ids, fid) {
  const f = g.byId.get(fid); if (!f || f.type !== 'farm') return false;
  const w = g.byId.get(f.worker);
  if (w && w.order.t === 'farm' && w.order.id === f.id && !ids.includes(w.id)) return false;
  const u = ids.map(i => g.byId.get(i)).find(u => u && u.type === 'villager'); if (!u) return false;
  resetUnit(u); u.order = { t: 'farm', id: fid }; f.worker = u.id; return true;
}
export function cmdRepair(g, ids, bid) {
  const b = g.byId.get(bid); if (!b || b.kind !== 'b' || b.hp >= b.maxHp) return false; let n = 0;
  for (const i of ids) { const u = g.byId.get(i); if (u && u.type === 'villager') { resetUnit(u); u.order = { t: 'repair', id: bid }; n++; } }
  return n > 0;
}
// lövészek a toronyba vagy a citadellába: többet és messzebbre lő
export const GAR_MAX = { tower: 4, keep: 8 };
export function cmdGarrison(g, ids, bid) {
  const b = g.byId.get(bid); if (!b || !GAR_MAX[b.type] || !b.built) return false; let n = 0;
  for (const i of ids) { const u = g.byId.get(i); if (u && u.kind === 'u' && u.owner === b.owner && UNITS[u.type].rng && UNITS[u.type].cls === 'arch') { resetUnit(u); u.order = { t: 'garrison', id: bid }; n++; } }
  return n > 0;
}
export function ungarrison(g, b) {
  if (!b.gar || !b.gar.length) return;
  for (const t of b.gar) { const s = freeAround(g, b, b.owner); const u = addUnit(g, t.type, b.owner, s[0] + 0.5, s[1] + 0.5); u.hp = Math.min(u.maxHp, t.hp); }
  b.gar = [];
}
// hősképesség
export const HERO_AB = {
  herakles: { name: 'Földrengető csapás', desc: 'Héraklész a földbe csap: nagy sebzés körülötte egységekre és épületekre.', cd: 45 },
  sigurd: { name: 'Sárkányölő düh', desc: 'Sigurd begyógyul, megerősödik, és megbénítja a közeli ellenséget.', cd: 50 },
  pharaoh: { name: 'Ré fénye', desc: 'A fáraó meggyógyítja és megerősíti a közeli csapatokat.', cd: 50 },
};
export function heroAbility(g, owner) {
  const p = g.players[owner], u = g.byId.get(p.hero); if (!u) return 'A hősöd elesett.';
  if ((p.hcd || 0) > g.time) return 'A hős képessége még töltődik.';
  const ab = HERO_AB[u.type]; if (!ab) return 'Ennek a hősnek nincs képessége.';
  p.hcd = g.time + ab.cd; const src = { owner, x: u.x, y: u.y };
  const foes = g.units.filter(e => e.owner !== owner && Math.hypot(e.x - u.x, e.y - u.y) <= 3);
  if (u.type === 'herakles') {
    for (const e of foes) hurt(g, e, UNITS[e.type].cls === 'hero' ? 70 : 140, src);
    for (const b of g.blds.slice()) if (b.owner !== owner && rectDist(u.x, u.y, b) <= 2.2) hurt(g, b, 320, src);
    g.fx.push({ k: 'quake', x: u.x, y: u.y, t: 0, life: 1.2, r: 3 }); g.events.push({ s: 'quake', x: u.x, y: u.y, big: true });
  } else if (u.type === 'sigurd') {
    u.hp = Math.min(u.maxHp, u.hp + 220); u.buff = 14; for (const e of foes) { e.froz = UNITS[e.type].cls === 'hero' ? 1.5 : 3.5; hurt(g, e, 40, src); }
    g.fx.push({ k: 'freeze', x: u.x, y: u.y, t: 0, life: 1.2, r: 3 }); g.events.push({ s: 'freeze', x: u.x, y: u.y, big: true });
  } else {
    for (const e of g.units) if (e.owner === owner && Math.hypot(e.x - u.x, e.y - u.y) <= 4.5) { e.hp = Math.min(e.maxHp, e.hp + 150); e.buff = 12; }
    g.fx.push({ k: 'bless', x: u.x, y: u.y, t: 0, life: 1.4, r: 4.5 }); g.events.push({ s: 'bless', x: u.x, y: u.y, big: true });
  }
  return null;
}
export function cmdStop(g, ids) { for (const i of ids) { const u = g.byId.get(i); if (u && u.kind === 'u') { resetUnit(u); u.order = { t: 'idle' }; } } }

export function canPlace(g, type, tx, ty, owner) {
  const d = BLDS[type];
  if (tx < 1 || ty < 1 || tx + d.w > W - 1 || ty + d.h > H - 1) return false;
  for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) { const i = y * W + x; if (g.water[i] || g.resT[i] || g.occ[i]) return false; }
  return true;
}
// visszaad: null ha sikerült, különben hibaüzenet
export function place(g, owner, type, tx, ty, free) {
  const d = BLDS[type], p = g.players[owner];
  if (p.age < d.age) return 'Ehhez előbb korszakot kell lépned.';
  if (d.max && g.blds.filter(b => b.owner === owner && b.type === type).length >= d.max) return `Legfeljebb ${d.max} ${d.name} építhető.`;
  if (!canPlace(g, type, tx, ty, owner)) return 'Ide nem lehet építeni.';
  if (!free) { if (!afford(p, d.cost)) return 'Nincs elég nyersanyag.'; pay(p, d.cost); }
  const b = addBld(g, type, owner, tx, ty, !!free || d.trap);
  if (d.trap) b.hp = b.maxHp = 1;
  g.events.push({ s: 'build', x: b.x, y: b.y });
  return null;
}
export function demolish(g, id) {
  const e = g.byId.get(id); if (!e || e.kind !== 'b' || e.type === 'keep') return;
  const c = BLDS[e.type].cost, p = g.players[e.owner]; if (c && !BLDS[e.type].trap) for (const k in c) p.res[k] += Math.floor(c[k] * 0.5 * e.hp / e.maxHp);
  kill(g, e);
}
// minden paliszád kőfalra cserélése, amennyire a kőből futja
export function upgradeWalls(g, owner) {
  const p = g.players[owner]; if (p.age < 1) return 'Kőfalhoz előbb a Vaskorba kell lépned.'; let n = 0;
  for (const b of g.blds) if (b.owner === owner && b.type === 'pal' && b.built) {
    if (p.res.stone < 8) break; p.res.stone -= 8; const k = b.hp / b.maxHp;
    b.type = 'swall'; b.maxHp = Math.round(BLDS.swall.hp * (p.pantheon === 'egypt' ? 1.2 : 1)); b.hp = Math.max(1, b.maxHp * k); n++;
  }
  return n ? null : 'Nincs elég kő (8 kő darabonként), vagy nincs kész paliszád.';
}

export function train(g, b, type) {
  const d = UNITS[type], p = g.players[b.owner];
  if (!b.built) return 'Az épület még nincs kész.';
  if (p.age < d.age) return 'Ehhez előbb korszakot kell lépned.';
  if (b.queue.length >= 6) return 'A sor megtelt.';
  if (!afford(p, d.cost)) return 'Nincs elég nyersanyag.';
  let qp = 0; for (const bb of g.blds) if (bb.owner === b.owner) for (const q of bb.queue) qp += UNITS[q].pop;
  if (p.pop + qp + d.pop > p.cap) return 'Nincs elég népességhely – építs házat!';
  pay(p, d.cost); b.queue.push(type); return null;
}
export function cancelTrain(g, b, idx) {
  const t = b.queue[idx]; if (!t) return;
  refund(g.players[b.owner], UNITS[t].cost); b.queue.splice(idx, 1); if (idx === 0) b.qt = 0;
}
export function trainList(g, b) {
  const d = BLDS[b.type]; if (!d.train) return [];
  return b.type === 'temple' ? PANTH[g.players[b.owner].pantheon].myth : d.train;
}
export function research(g, owner, key) {
  const p = g.players[owner], d = UPS[key], l = p.up[key] + 1;
  if (!g.blds.some(b => b.owner === owner && b.type === 'smith' && b.built)) return 'Ehhez kész kovácsműhely kell.';
  if (l > 3) return 'Ez a fejlesztés már a legmagasabb szinten van.';
  if (l > p.age + 1) return 'A következő szinthez előbb korszakot kell lépned.';
  if (!afford(p, d.cost(l))) return 'Nincs elég nyersanyag a fejlesztéshez.';
  pay(p, d.cost(l)); p.up[key] = l; if (!p.ai) g.events.push({ s: 'done', big: true, msg: `Kész: ${d.name} ${l}. szint` }); return null;
}
export function ageUp(g, owner) {
  const p = g.players[owner]; if (p.aging || p.age >= 3) return 'Most nem lehet korszakot lépni.';
  const a = AGES[p.age + 1]; if (!afford(p, a.cost)) return 'Nincs elég nyersanyag a korszaklépéshez.';
  pay(p, a.cost); p.aging = { t: 0, time: a.time }; return null;
}

export function castPower(g, owner, key, x, y) {
  const p = g.players[owner], d = POWERS[key];
  if (p.age < d.age) return 'Ez az erő még nem érhető el.';
  if ((p.pcd[key] || 0) > g.time) return 'Az isteni erő még töltődik.';
  if (p.res.favor < d.cost) return 'Nincs elég kegy – építs szentélyt!';
  p.res.favor -= d.cost; p.pcd[key] = g.time + d.cd;
  const src = { owner, x, y };
  const foes = g.units.filter(u => u.owner !== owner && Math.hypot(u.x - x, u.y - y) <= d.r);
  if (key === 'lightning') {
    for (const u of foes) hurt(g, u, UNITS[u.type].cls === 'hero' ? 90 : 220, src);
    for (const b of g.blds.slice()) if (b.owner !== owner && rectDist(x, y, b) <= d.r * 0.6) hurt(g, b, 150, src);
  } else if (key === 'freeze') {
    for (const u of foes) { u.froz = UNITS[u.type].cls === 'hero' ? 4 : 8; hurt(g, u, 25, src); }
  } else if (key === 'bless') {
    for (const u of g.units) if (u.owner === owner && Math.hypot(u.x - x, u.y - y) <= d.r) { u.hp = Math.min(u.maxHp, u.hp + 120); u.buff = 15; }
  } else if (key === 'quake') {
    for (const b of g.blds.slice()) if (b.owner !== owner && rectDist(x, y, b) <= d.r) hurt(g, b, BLDS[b.type].wall ? 450 : 600, src);
    for (const u of foes) hurt(g, u, 40, src);
  }
  g.fx.push({ k: key, x, y, t: 0, life: key === 'lightning' ? 0.7 : 1.4, r: d.r });
  g.events.push({ s: key, x, y, big: true });
  return null;
}

// ---------- harc ----------
function mult(ad, t) {
  if (t.kind === 'b') return ad.vsBld != null ? ad.vsBld : (ad.rng ? 0.08 : 0.3);
  const td = UNITS[t.type]; let m = (ad.bonus && ad.bonus[td.cls]) || 1;
  if (ad.rng && td.resistRanged) m *= td.resistRanged;
  if (ad.vsUnit) m *= ad.vsUnit;
  return m;
}
export function hurt(g, t, amt, src) {
  if (t.dead || amt <= 0) return;
  if (t.kind === 'u' && UNITS[t.type].wild && src && src.kind === 'u' && !src.dead) wildReact(g, t, src);
  if (src && src.kind === 'u') amt *= 1 + 0.12 * g.players[src.owner].up.atk;
  amt *= 1 - (t.kind === 'u' ? 0.10 * g.players[t.owner].up.arm : 0.12 * g.players[t.owner].up.wall);
  t.hp -= amt; t.hitT = 0.15;
  if (src) {
    if (t.owner === 0 && g.time - g.alertT > 12 && !(t.kind === 'b' && BLDS[t.type].trap)) { g.alertT = g.time; g.lastAlert = [t.x, t.y]; g.events.push({ alert: [t.x, t.y], msg: 'Megtámadtak!' }); }
    if (g.players[t.owner].ai && g.ai) g.ai.alarm = { x: src.x, y: src.y, t: g.time };
    if (t.kind === 'u' && !t.tgt && src.id && !src.dead && t.type !== 'villager' && !UNITS[t.type].onlyBld && (t.order.t === 'idle' || t.order.t === 'amove')) { t.tgt = src.id; t.auto = true; t.path = null; }
  }
  if (t.hp <= 0) kill(g, t);
}
function applyHit(g, a, ad, t, val, x, y) {
  if (ad.splash) {
    for (const e of g.units.slice()) if (e.owner !== a.owner && Math.hypot(e.x - x, e.y - y) <= ad.splash) hurt(g, e, val * mult(ad, e) * (e === t ? 1 : 0.6), a);
    for (const e of g.blds.slice()) if (e.owner !== a.owner && !BLDS[e.type].trap && rectDist(x, y, e) <= ad.splash * 0.7) hurt(g, e, val * mult(ad, e) * (e === t ? 1 : 0.5), a);
    if (ad.rng) g.fx.push({ k: 'boom', x, y, t: 0, life: 0.4, r: ad.splash });
  } else if (t && !t.dead) {
    hurt(g, t, val * mult(ad, t), a);
    if (ad.slow && t.kind === 'u') t.slow = 3;
  }
}
function strike(g, a, ad, t, val) {
  g.events.push({ s: ad.rng ? (ad.pk || 'arrow') : 'hit', x: a.x, y: a.y });
  if (ad.rng) {
    const dist = Math.hypot(t.x - a.x, t.y - a.y), spd = ad.pspd || 12;
    g.proj.push({ sx: a.x, sy: a.y, x: a.x, y: a.y, tx: t.x, ty: t.y, tid: t.id, src: a, ad, dmg: val, kind: ad.pk || 'arrow', t: 0, dur: Math.max(0.08, dist / spd) });
  } else applyHit(g, a, ad, t, val, t.x, t.y);
}
function inRange(u, d, t) {
  const dist = entDist(u.x, u.y, t);
  return dist <= (d.rng ? d.rng + (t.kind === 'b' ? 0.2 : 0) : (t.kind === 'b' ? 0.95 : 1.0));
}
function doAttack(g, u, d, t) {
  if (Math.abs(t.x - u.x) > 0.05) u.face = t.x > u.x ? 1 : -1;
  if (u.cd > 0) return;
  u.cd = d.cd; u.atkAnim = 0.25;
  let v = d.atk; if (u.buff > 0) v *= 1.5; if (!d.rng && g.players[u.owner].pantheon === 'norse') v *= 1.1;
  strike(g, u, d, t, v);
}
function findTarget(g, u, d) {
  if (d.wild && d.wild !== 'pred') return null;
  const sight = d.wild ? 4.5 : Math.max(6.5, (d.rng || 0) + 1.5); let best = null, bs = 1e9;
  const ign = u.ignT > g.time ? u.ign : 0;
  if (!d.onlyBld) for (const e of g.units) {
    if (e.owner === u.owner || e.id === ign || tame(e)) continue;
    const dd = Math.hypot(e.x - u.x, e.y - u.y); if (dd > sight) continue;
    const s = dd + (d.cls === 'siege' ? 3 : 0); if (s < bs) { bs = s; best = e; }
  }
  if (!d.wild) for (const e of g.blds) {
    if (e.owner === u.owner || e.id === ign) continue;
    const bd = BLDS[e.type]; if (bd.wall || bd.trap) continue;
    const dd = rectDist(u.x, u.y, e); if (dd > sight) continue;
    const s = dd + (d.cls === 'siege' ? -2 : 1.5); if (s < bs) { bs = s; best = e; }
  }
  return best;
}

// ---------- egység-frissítés ----------
function speed(u, d) { return d.spd * (u.slow > 0 ? 0.5 : 1); }
// 0 halad, 1 megérkezett, 2 falba ütközött (áttörés), 3 elakadt
function follow(g, u, d, dt) {
  const p = u.path; if (!p || u.pi >= p.length) return 1;
  const i = p[u.pi], tx = i % W + 0.5, ty = ((i / W) | 0) + 0.5;
  if (!pass(g, i, u.owner)) {
    const e = g.byId.get(g.occ[i]);
    if (e && e.owner !== u.owner && u.pbreach) { u.breach = e.id; return 2; }
    u.path = null; return 3;
  }
  const dx = tx - u.x, dy = ty - u.y, dist = Math.hypot(dx, dy), sp = speed(u, d) * dt;
  u.anim += dt * d.spd;
  if (Math.abs(dx) > 0.05) u.face = dx > 0 ? 1 : -1;
  // torlódás ellen: a köztes pontot elég megközelíteni; ha a végpontnál áll a sor, megérkezettnek számít
  const lastWp = u.pi === p.length - 1;
  if (dist <= sp || (!lastWp && dist < 0.4)) { if (lastWp) { u.x = tx; u.y = ty; } u.pi++; u.stall = 0; return u.pi >= p.length ? 1 : 0; }
  u.x += dx / dist * sp; u.y += dy / dist * sp;
  if (u.lastD != null && u.lastD - dist < sp * 0.3) { u.stall = (u.stall || 0) + dt; if (u.stall > 0.6 && dist < 1.2) { u.pi++; u.stall = 0; u.lastD = null; return u.pi >= p.length ? 1 : 0; } } else u.stall = 0;
  u.lastD = dist;
  return 0;
}
function engage(g, u, d, t, dt, allowBr) {
  if (inRange(u, d, t)) { doAttack(g, u, d, t); return true; }
  const tt = (t.y | 0) * W + (t.x | 0);
  if (!u.path || (u.rep <= 0 && u.goalT !== tt && t.kind === 'u')) {
    const r = t.kind === 'b' ? reqPath(g, u, [t.tx, t.ty, t.tx + t.w - 1, t.ty + t.h - 1], true, allowBr) : reqPath(g, u, [t.x | 0, t.y | 0, t.x | 0, t.y | 0], false, allowBr);
    if (r === 0) return false; if (r < 0) return true;
    u.goalT = tt;
  }
  if (follow(g, u, d, dt) === 1) approach(g, u, d, dt, t);
  return true;
}
// az út végén egyenesen a célhoz lép (a csempe-szomszédság még nem mindig elég közel)
function approach(g, u, d, dt, t) {
  let tx = t.x, ty = t.y;
  if (t.kind === 'b') { tx = Math.max(t.tx, Math.min(t.tx + t.w, u.x)); ty = Math.max(t.ty, Math.min(t.ty + t.h, u.y)); }
  const dx = tx - u.x, dy = ty - u.y, l = Math.hypot(dx, dy); if (l < 0.05) return;
  const sp = Math.min(l, speed(u, d) * dt), nx = u.x + dx / l * sp, ny = u.y + dy / l * sp;
  if (((nx | 0) === (u.x | 0) && (ny | 0) === (u.y | 0)) || pass(g, (ny | 0) * W + (nx | 0), u.owner)) { u.x = nx; u.y = ny; u.anim += dt * d.spd; }
  else if (t.kind === 'u') u.path = null;
}
function toDrop(g, u) {
  let best = null, bd = 1e9;
  for (const b of g.blds) if (b.owner === u.owner && b.built && BLDS[b.type].drop) { const dd = rectDist(u.x, u.y, b); if (dd < bd) { bd = dd; best = b; } }
  if (!best) { u.order = { t: 'idle' }; return; }
  u.gs = 'drop'; u.dropId = best.id; u.path = null;
}
function goNear(g, u, d, dt, rect) {
  if (!u.path) { const r = reqPath(g, u, rect, true, false); if (r === 0) { u.order = { t: 'idle' }; return; } if (r < 0) return; }
  if (follow(g, u, d, dt) === 1) approach(g, u, d, dt, { kind: 'b', tx: rect[0], ty: rect[1], w: rect[2] - rect[0] + 1, h: rect[3] - rect[1] + 1 });
}
function updUnit(g, u, dt) {
  const d = UNITS[u.type];
  if (u.hitT > 0) u.hitT -= dt;
  if (u.froz > 0) { u.froz -= dt; return; }
  if (u.buff > 0) u.buff -= dt; if (u.slow > 0) u.slow -= dt; u.cd -= dt; u.rep -= dt; if (u.atkAnim > 0) u.atkAnim -= dt;
  if (d.regen && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + d.regen * dt);
  if (d.heal) { u.ht -= dt; if (u.ht <= 0) { u.ht = 1; for (const e of g.units) if (e.owner === u.owner && e !== u && e.hp < e.maxHp && Math.hypot(e.x - u.x, e.y - u.y) < 3.5) e.hp = Math.min(e.maxHp, e.hp + d.heal); } }
  // csapda
  const ti = (u.y | 0) * W + (u.x | 0), ob = g.occ[ti];
  if (ob) { const e = g.byId.get(ob); if (e && e.owner !== u.owner && BLDS[e.type].trap) { g.fx.push({ k: 'trap', x: e.x, y: e.y, t: 0, life: 0.6 }); g.events.push({ s: 'trap', x: e.x, y: e.y }); kill(g, e); hurt(g, u, BLDS.trap.dmg, null); if (u.dead) return; } }
  const o = u.order;
  // faltörés: az utat elálló épület
  if (u.breach) {
    const b = g.byId.get(u.breach);
    if (!b) u.breach = 0;
    else {
      if (inRange(u, d, b)) doAttack(g, u, d, b);
      else { const dx = b.x - u.x, dy = b.y - u.y, l = Math.hypot(dx, dy) || 1, sp = speed(u, d) * dt; u.x += dx / l * sp; u.y += dy / l * sp; u.anim += dt * d.spd; }
      return;
    }
  }
  const mil = u.type !== 'villager';
  if (mil && !u.tgt && (o.t === 'idle' || o.t === 'amove')) {
    u.scan -= dt;
    if (u.scan <= 0) { u.scan = 0.4; const t = findTarget(g, u, d); if (t) { u.tgt = t.id; u.auto = true; u.path = null; } }
  }
  if (u.tgt) {
    const t = g.byId.get(u.tgt);
    if (!t || (d.onlyBld && t.kind !== 'b')) { u.tgt = 0; u.path = null; if (o.t === 'attack') u.order = { t: 'idle' }; return; }
    if (!engage(g, u, d, t, dt, o.t !== 'idle')) {
      if (u.auto) { u.ign = t.id; u.ignT = g.time + 4; }
      u.tgt = 0; u.path = null; if (o.t === 'attack') u.order = { t: 'idle' };
    }
    return;
  }
  if (d.wild && o.t === 'idle' && !u.tgt) { u.wt = (u.wt || 3 + g.rng() * 8) - dt; if (u.wt <= 0) { u.wt = 7 + g.rng() * 10; const n = nearestFree(g, Math.max(2, Math.min(W - 3, (u.x + (g.rng() - 0.5) * 8) | 0)), Math.max(2, Math.min(H - 3, (u.y + (g.rng() - 0.5) * 8) | 0)), 2); if (n) { u.order = { t: 'move', dx: n[0], dy: n[1] }; u.path = null; } } }
  // a tétlen munkás magától megjavítja a közeli sérült épületet
  if (o.t === 'idle' && u.type === 'villager') {
    u.rt = (u.rt || 0) - dt;
    if (u.rt <= 0) { u.rt = 2; let best = null, bd = 9; for (const b of g.blds) if (b.owner === u.owner && b.built && b.hp < b.maxHp * 0.9) { const dd = Math.hypot(b.x - u.x, b.y - u.y); if (dd < bd) { bd = dd; best = b; } } if (best) { u.order = { t: 'repair', id: best.id }; u.path = null; return; } }
  }
  switch (o.t) {
    case 'move': case 'amove': {
      if (!u.path) {
        if (!pass(g, o.dy * W + o.dx, u.owner)) { const n = nearestFree(g, o.dx, o.dy, u.owner); if (!n) { u.order = { t: 'idle' }; return; } o.dx = n[0]; o.dy = n[1]; }
        const r = reqPath(g, u, [o.dx, o.dy, o.dx, o.dy], false, o.t === 'amove');
        if (r === 0) { u.order = { t: 'idle' }; return; } if (r < 0) return;
      }
      if (follow(g, u, d, dt) === 1) { u.order = { t: 'idle' }; u.path = null; }
      break;
    }
    case 'repair': {
      const b = g.byId.get(o.id); if (!b || b.hp >= b.maxHp) { u.order = { t: 'idle' }; u.path = null; return; }
      if (rectDist(u.x, u.y, b) <= 1.3) { u.path = null; u.anim += dt * 2; if (b.built) b.hp = Math.min(b.maxHp, b.hp + 22 * dt); }
      else goNear(g, u, d, dt, [b.tx, b.ty, b.tx + b.w - 1, b.ty + b.h - 1]);
      break;
    }
    case 'garrison': {
      const b = g.byId.get(o.id); if (!b || !GAR_MAX[b.type]) { u.order = { t: 'idle' }; u.path = null; return; }
      b.gar = b.gar || [];
      if (rectDist(u.x, u.y, b) <= 1.3) {
        if (b.gar.length >= GAR_MAX[b.type]) { u.order = { t: 'idle' }; u.path = null; return; }
        b.gar.push({ type: u.type, hp: u.hp }); u.dead = true; g.byId.delete(u.id); const ix = g.units.indexOf(u); if (ix >= 0) g.units.splice(ix, 1);
        if (u.owner === 0) g.events.push({ s: 'build', x: b.x, y: b.y });
      } else goNear(g, u, d, dt, [b.tx, b.ty, b.tx + b.w - 1, b.ty + b.h - 1]);
      break;
    }
    case 'gather': case 'farm': {
      if (u.gs === 'drop') {
        const b = g.byId.get(u.dropId); if (!b) { toDrop(g, u); return; }
        if (rectDist(u.x, u.y, b) <= 1.25) { if (u.ct) g.players[u.owner].res[u.ct] += u.carry; u.carry = 0; u.gs = 'go'; u.path = null; }
        else goNear(g, u, d, dt, [b.tx, b.ty, b.tx + b.w - 1, b.ty + b.h - 1]);
        return;
      }
      if (o.t === 'farm') {
        const f = g.byId.get(o.id); if (!f || f.worker !== u.id) { u.order = { t: 'idle' }; return; }
        if (rectDist(u.x, u.y, f) <= 1.25) {
          if (!f.built) return;
          u.path = null; if (u.ct !== 'food') { u.ct = 'food'; u.carry = 0; }
          u.gt += dt * 0.55 * (g.time - (g.players[u.owner].millT || -9) < 2 ? 1.3 : 1); u.anim += dt * 2; while (u.gt >= 1) { u.gt -= 1; u.carry++; }
          if (u.carry >= 10) toDrop(g, u);
        } else goNear(g, u, d, dt, [f.tx, f.ty, f.tx + f.w - 1, f.ty + f.h - 1]);
        return;
      }
      const i = o.gy * W + o.gx;
      if (g.resT[i] !== o.rt) {
        const n = nearestRes(g, o.gx, o.gy, o.rt, 14);
        if (!n) { if (u.carry > 0) toDrop(g, u); else u.order = { t: 'idle' }; return; }
        o.gx = n[0]; o.gy = n[1]; u.path = null; return;
      }
      if (Math.abs(u.x - o.gx - 0.5) <= 1.3 && Math.abs(u.y - o.gy - 0.5) <= 1.3) {
        u.path = null; const rn = RES_OF[o.rt]; if (u.ct !== rn) { u.ct = rn; u.carry = 0; }
        u.face = o.gx + 0.5 > u.x ? 1 : -1; u.anim += dt * 2;
        u.gt += dt * 0.8;
        while (u.gt >= 1 && g.resT[i]) { u.gt -= 1; u.carry++; if (--g.resA[i] === 0) { g.resT[i] = 0; g.resDirty = true; } }
        if (u.carry >= 10) toDrop(g, u);
      } else goNear(g, u, d, dt, [o.gx, o.gy, o.gx, o.gy]);
      break;
    }
  }
}

function updBld(g, b, dt) {
  const d = BLDS[b.type], p = g.players[b.owner];
  if (b.hitT > 0) b.hitT -= dt;
  if (!b.built) {
    b.prog += dt / d.time; b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * dt / d.time);
    if (b.prog >= 1) { b.built = true; b.prog = 1; if (b.owner === 0 && !d.wall) g.events.push({ s: 'done', x: b.x, y: b.y }); }
    return;
  }
  if (d.atk) {
    b.cd -= dt;
    if (b.cd <= 0) {
      const gn = b.gar ? b.gar.length : 0, rg = d.rng + (gn ? 1 : 0); let best = null, bd = rg;
      for (const u of g.units) if (u.owner !== b.owner && !tame(u)) { const dd = Math.hypot(u.x - b.x, u.y - b.y); if (dd < bd) { bd = dd; best = u; } }
      if (best && gn) { const near = g.units.filter(u => u.owner !== b.owner && u !== best && Math.hypot(u.x - b.x, u.y - b.y) < rg).slice(0, gn); for (let i = 0; i < gn; i++) strike(g, b, d, near[i] || best, 7 * (1 + 0.3 * p.age)); }
      if (best) { strike(g, b, p.age >= 3 ? { ...d, pk: 'bullet', pspd: 26 } : d, best, d.atk * (1 + 0.35 * p.age)); b.cd = d.cd; } else b.cd = 0.3;
    }
  }
  // a súlyosan sérült épület ég, amíg meg nem javítják
  if (b.type === 'mill') p.millT = g.time;
  if (b.type === 'tavern') { b.ht = (b.ht || 0) - dt; if (b.ht <= 0) { b.ht = 1; for (const u of g.units) if (u.owner === b.owner && u.hp < u.maxHp && Math.hypot(u.x - b.x, u.y - b.y) < 6) u.hp = Math.min(u.maxHp, u.hp + 5); } }
  if (b.type === 'gate') { b.oil = (b.oil || 0) - dt; if (b.oil <= 0) { const vs = g.units.filter(u => u.owner !== b.owner && Math.hypot(u.x - b.x, u.y - b.y) < 1.8); for (const u of vs) hurt(g, u, 14 * (1 + 0.3 * p.age), b); b.oil = vs.length ? 3.5 : 0.5; if (vs.length) g.fx.push({ k: 'oil', x: b.x, y: b.y, t: 0, life: 0.8, r: 1.8 }); } }
  if (!d.wall && !d.trap && b.type !== 'farm' && b.type !== 'keep' && b.hp < b.maxHp * 0.3) { b.hp -= 2.5 * dt; if (b.hp <= 0) { kill(g, b); return; } }
  if (d.favor) p.res.favor = Math.min(300, p.res.favor + d.favor * dt);
  if (b.queue.length) {
    const ud = UNITS[b.queue[0]];
    b.qt += dt * (p.pantheon === 'greek' ? 1.15 : 1);
    if (b.qt >= ud.time) {
      if (p.pop + ud.pop <= p.cap) {
        const s = freeAround(g, b, b.owner);
        const u = addUnit(g, b.queue.shift(), b.owner, s[0] + 0.5, s[1] + 0.5); b.qt = 0; p.pop += ud.pop;
        if (b.owner === 0) g.events.push({ s: 'train', x: u.x, y: u.y });
        if (b.rally) {
          const rx = b.rally.x | 0, ry = b.rally.y | 0;
          if (u.type === 'villager' && g.resT[ry * W + rx]) cmdGather(g, [u.id], rx, ry); else cmdMove(g, [u.id], rx, ry, false);
        }
      } else b.qt = ud.time;
    }
  }
}

// ---------- fő lépés ----------
export function step(g, dt) {
  if (g.over) return;
  g.time += dt; g.pathBudget = 14;
  // a vadállomány lassan pótlódik
  if (g.players[2] && ((g.time / 100) | 0) !== (((g.time - dt) / 100) | 0) && g.units.filter(u => u.type === 'deer').length < 14) herd(g, 'deer', 3);
  for (const p of g.players) {
    if (p.wild) continue;
    let pop = 0, houses = 0;
    for (const u of g.units) if (u.owner === p.id) pop += UNITS[u.type].pop;
    for (const b of g.blds) if (b.owner === p.id) { if (b.built && b.type === 'house') houses++; if (b.gar) for (const t of b.gar) pop += UNITS[t.type].pop; }
    p.pop = pop; p.cap = p.ai ? 30 + 15 * Math.max(0, p.age) : Math.min(100, 10 + 5 * houses);
    if (p.aging) {
      p.aging.t += dt;
      if (p.aging.t >= p.aging.time) { p.aging = null; p.age++; g.events.push({ s: 'age', big: true, msg: p.ai ? `Az ellenség korszakot lépett: ${AGES[p.age].name}!` : `Új korszak: ${AGES[p.age].name}!` }); }
    }
    if (p.heroT > 0) { p.heroT -= dt; if (p.heroT <= 0) { spawnHero(g, p); if (!p.ai) g.events.push({ msg: 'A hősöd visszatért!', s: 'train', big: true }); } }
  }
  for (const u of g.units) { u.px = u.x; u.py = u.y; }
  for (const u of g.units.slice()) if (!u.dead) updUnit(g, u, dt);
  for (const b of g.blds.slice()) if (!b.dead) updBld(g, b, dt);
  // egységek szétnyomása
  const us = g.units;
  for (let i = 0; i < us.length; i++) {
    const a = us[i], ra = UNITS[a.type].r || 0.28;
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j]; const dx = b.x - a.x; if (dx > 1.1 || dx < -1.1) continue; const dy = b.y - a.y; if (dy > 1.1 || dy < -1.1) continue;
      const min = ra + (UNITS[b.type].r || 0.28), d2 = dx * dx + dy * dy; if (d2 >= min * min) continue;
      const dd = Math.sqrt(d2) || 0.01, push = (min - dd) * 0.25, nx = d2 ? dx / dd : (g.rng() - 0.5), ny = d2 ? dy / dd : (g.rng() - 0.5);
      nudge(g, a, -nx * push, -ny * push); nudge(g, b, nx * push, ny * push);
    }
  }
  // lövedékek
  for (let i = g.proj.length - 1; i >= 0; i--) {
    const p = g.proj[i]; p.t += dt;
    const t = g.byId.get(p.tid); if (t && !p.ad.splash) { p.tx = t.x; p.ty = t.y; }
    const k = Math.min(1, p.t / p.dur); p.x = p.sx + (p.tx - p.sx) * k; p.y = p.sy + (p.ty - p.sy) * k;
    if (k >= 1) { applyHit(g, p.src, p.ad, t, p.dmg, p.tx, p.ty); g.proj.splice(i, 1); }
  }
  for (let i = g.fx.length - 1; i >= 0; i--) { g.fx[i].t += dt; if (g.fx[i].t >= g.fx[i].life) g.fx.splice(i, 1); }
  g.aiT -= dt; if (g.aiT <= 0) { g.aiT = 1; tickAI(g); }
}
function nudge(g, u, dx, dy) {
  if (u.froz > 0) return;
  const nx = u.x + dx, ny = u.y + dy; if (nx < 0.3 || ny < 0.3 || nx > W - 0.3 || ny > H - 0.3) return;
  if (pass(g, (ny | 0) * W + (nx | 0), u.owner)) { u.x = nx; u.y = ny; }
}
