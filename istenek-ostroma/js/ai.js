// Istenek Ostroma – ellenséges várúr: kész várral indul, gazdálkodik, hullámokban ostromol
import { MW, UNITS, BLDS, AGES, PANTH, POWERS } from './data.js';
import { addBld, addUnit, place, train, ageUp, research, heroAbility, afford, cmdMove, cmdAttack, cmdGather, castPower, nearestRes, nearestFree, entDist } from './sim.js';

const W = MW;

export function setupAI(g) {
  const p = g.players[1], [bx, by] = g.bases[1];
  // „front” koordináták: f a pálya közepe felé x-ben, gg y-ban
  const R = (f, gg, w, h) => [bx - f - (w - 1), by + gg];
  const B = (type, f, gg) => { const d = BLDS[type]; const [x, y] = R(f, gg, d.w, d.h); return addBld(g, type, 1, x, y, true); };
  const keep = addBld(g, 'keep', 1, bx - 1, by - 1, true); p.keep = keep.id;
  B('barracks', 3, -6); B('temple', -6, -6); B('smith', -6, 2); B('house', -6, -1); B('house', -6, 5);
  B('tower', 6, -2); B('tower', 6, 3); B('tower', -2, 6); B('tower', 3, 6);
  B('store', 10, 2); B('store', 2, 10);
  for (let k = -8; k <= 8; k++) for (const [f, gg] of [[8, k], [-8, k], [k, 8], [k, -8]]) {
    const [x, y] = R(f, gg, 1, 1); if (g.occ[y * W + x]) continue;
    const gate = (f === 8 && (gg === 0 || gg === 1)) || (gg === 8 && (f === 0 || f === 1));
    addBld(g, gate ? 'gate' : 'pal', 1, x, y, true);
  }
  for (let i = 0; i < 5; i++) addUnit(g, 'villager', 1, bx - 2 + i + 0.5, by + 2.5);
  for (let i = 0; i < 2; i++) { addUnit(g, 'club', 1, bx - 4 + 0.5, by + i + 0.5); addUnit(g, 'sling', 1, bx - 5 + 0.5, by + i + 0.5); }
  const k = g.byId.get(p.keep); const h = addUnit(g, PANTH[p.pantheon].hero, 1, k.x - 2.5, k.y + 2.5); p.hero = h.id;
  g.ai = { nextWave: g.diff.first, wave: 0, lastAge: 0, alarm: null, pick: 0, workshopAt: R(3, 3, 3, 3), muster: R(5, 0, 1, 1) };
}

const isMil = u => u.type !== 'villager';
const saving0 = (g, p, D) => !p.aging && p.age < 3 && g.time >= D.ageAt[p.age + 1];

export function tickAI(g) {
  const p = g.players[1], A = g.ai, D = g.diff, keep = g.byId.get(p.keep);
  if (!keep) return;
  const t = D.trickle; p.res.food += 2.0 * t; p.res.wood += 1.4 * t; p.res.gold += 1.0 * t; p.res.stone += 0.4 * t;
  // az őskorban vadászik is: a közeli szarvast elejti
  if (p.age < 0 && (g.time | 0) % 15 === 0) { const hv = g.units.filter(u => u.owner === 1 && u.type === 'villager' && u.order.t === 'gather').slice(0, 2), dr = g.units.find(u => u.type === 'deer' && Math.hypot(u.x - keep.x, u.y - keep.y) < 20); if (dr && hv.length && !g.units.some(u => u.owner === 1 && u.tgt === dr.id)) cmdAttack(g, hv.map(u => u.id), dr.id); }
  const mine = g.units.filter(u => u.owner === 1), vil = mine.filter(u => !isMil(u)), army = mine.filter(isMil);
  // gazdaság
  if (vil.length < 8 + 3 * Math.max(0, p.age) && keep.queue.length < 2) train(g, keep, 'villager');
  const want = { 1: 0.4, 4: 0.2, 3: 0.3, 2: 0.1 }, cnt = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const v of vil) if (v.order.t === 'gather') cnt[v.order.rt]++;
  for (const v of vil) {
    if (v.order.t !== 'idle') continue;
    const order = Object.keys(want).sort((a, b) => (want[b] * vil.length - cnt[b]) - (want[a] * vil.length - cnt[a]));
    for (const rt of order) { const n = nearestRes(g, keep.x | 0, keep.y | 0, +rt, 24); if (n) { cmdGather(g, [v.id], n[0], n[1]); cnt[rt]++; break; } }
  }
  // korszak
  if (!p.aging && p.age < 3 && g.time >= D.ageAt[p.age + 1] && afford(p, AGES[p.age + 1].cost)) ageUp(g, 1);
  if (p.age !== A.lastAge) {
    A.lastAge = p.age;
    if (p.age === 1) {
      for (const b of g.blds.slice()) if (b.owner === 1 && b.type === 'pal') { const k = b.hp / b.maxHp; b.type = 'swall'; b.maxHp = Math.round(BLDS.swall.hp * (p.pantheon === 'egypt' ? 1.2 : 1)); b.hp = Math.max(b.hp, b.maxHp * k); }
      place(g, 1, 'workshop', A.workshopAt[0], A.workshopAt[1], true);
    }
  }
  if (!saving0(g, p, D) && (g.time | 0) % 20 === 0) { const k = ['atk', 'arm', 'wall'][A.wave % 3]; if (p.res.gold > 350 && p.res.food > 350 && p.res.stone > 250) research(g, 1, k); }
  // új épületek: malom, majd a Vaskorban fogadó
  { const [bx, by] = g.bases[1], tryB = (type, list) => { for (const [f, gg] of list) { const d = BLDS[type]; if (!place(g, 1, type, bx - f - (d.w - 1), by + gg, true)) return true; } return true; };
    if (!A.mill && p.age >= 0) A.mill = tryB('mill', [[-6, -4], [5, -6], [-3, -6], [6, 6]]);
    if (!A.tavern && p.age >= 1) A.tavern = tryB('tavern', [[5, 6], [-4, 6], [6, -5], [-6, 8]]); }
  // sereg
  const cap = Math.min(p.cap - vil.length, Math.round((7 + A.wave * 4 + p.age * 5) * D.army));
  const armyPop = army.reduce((s, u) => s + UNITS[u.type].pop, 0);
  const saving = !p.aging && p.age < 3 && g.time >= D.ageAt[p.age + 1] && armyPop >= 8;
  if (armyPop < cap && !saving) {
    const comp = [['club', 'sling', 'club'], ['spear', 'archer'], ['sword', 'archer', 'spear'], ['knight', 'sword', 'archer'], ['musket', 'knight', 'sword']][p.age + 1];
    for (const b of g.blds) {
      if (b.owner !== 1 || !b.built || b.queue.length >= 2) continue;
      if (b.type === 'barracks') train(g, b, comp[A.pick++ % comp.length]);
      else if (b.type === 'temple' && p.age >= 1) { const m = PANTH[p.pantheon].myth; train(g, b, p.age >= 2 && A.pick % 2 ? m[1] : m[0]); }
      else if (b.type === 'workshop') {
        const c = ty => army.filter(u => u.type === ty).length + b.queue.filter(q => q === ty).length;
        if (p.age >= 3 && c('cannon') < 2) train(g, b, 'cannon');
        else if (p.age >= 2 && c('catapult') < 2) train(g, b, 'catapult');
        else if (c('ram') < Math.min(3, 1 + (A.wave >> 1))) train(g, b, 'ram');
        else if (p.age >= 1 && A.wave >= 2 && c('stower') < 1 + (A.wave > 5 ? 1 : 0)) train(g, b, 'stower');
      }
    }
  }
  // gyülekező a kapu mögött
  for (const u of army) if (!u.role) { u.role = 'home'; if (u.order.t === 'idle' && !u.tgt) cmdMove(g, [u.id], A.muster[0], A.muster[1], false); }
  // riadó: védd a várat
  if (A.alarm && g.time - A.alarm.t < 2 && entDist(A.alarm.x, A.alarm.y, keep) < 16) {
    const ids = army.filter(u => u.role === 'home' && !u.tgt && u.order.t === 'idle').map(u => u.id);
    if (ids.length) cmdMove(g, ids, A.alarm.x, A.alarm.y, true);
  }
  // ostromhullám
  const pk = g.byId.get(g.players[0].keep);
  if (g.time >= A.nextWave && pk) {
    A.nextWave = g.time + D.every;
    const home = army.filter(u => u.role === 'home' && (A.wave >= 2 || u.id !== p.hero));
    if (home.length >= 4) {
      A.wave++;
      const dst = nearestFree(g, pk.x | 0, (pk.y | 0) - 2, 1) || [pk.x | 0, pk.y | 0];
      for (const u of home) u.role = 'atk';
      cmdMove(g, home.map(u => u.id), dst[0], dst[1], true);
      g.events.push({ s: 'horn', big: true, msg: `Ostrom! Az ellenség ${home.length} egységgel indult a váradra.` });
    }
  }
  // a támadók nem állnak le: keresik a következő épületet
  for (const u of army) {
    if (u.role !== 'atk' || u.order.t !== 'idle' || u.tgt) continue;
    let best = null, bd = 1e9;
    for (const b of g.blds) if (b.owner === 0 && !BLDS[b.type].trap) { const dd = entDist(u.x, u.y, b) + (BLDS[b.type].wall ? 6 : 0); if (dd < bd) { bd = dd; best = b; } }
    if (best) cmdAttack(g, [u.id], best.id);
  }
  { const h = g.byId.get(p.hero); if (h && h.tgt && (p.hcd || 0) <= g.time && g.units.some(u => u.owner === 0 && Math.hypot(u.x - h.x, u.y - h.y) < 3)) heroAbility(g, 1); }
  // isteni erő
  const key = PANTH[p.pantheon].power, pw = POWERS[key];
  if (p.res.favor >= pw.cost && (p.pcd[key] || 0) <= g.time) {
    const f = army.find(u => { const t = u.tgt && g.byId.get(u.tgt); return t && t.kind === 'u'; });
    if (f) { const t = g.byId.get(f.tgt); if (key === 'bless') castPower(g, 1, key, f.x, f.y); else castPower(g, 1, key, t.x, t.y); }
  }
  if (p.age >= 3 && p.res.favor >= POWERS.quake.cost && (p.pcd.quake || 0) <= g.time) {
    const f = army.find(u => u.role === 'atk' && u.breach);
    if (f) { const b = g.byId.get(f.breach); if (b) castPower(g, 1, 'quake', b.x, b.y); }
  }
}
