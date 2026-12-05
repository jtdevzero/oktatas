// Istenek Ostroma – kezelőfelület, bevitel, hang, fő ciklus
import { TS, MW, MH, RES, RES_NAME, RES_TILE_NAME, AGES, PANTH, POWERS, UNITS, BLDS, BUILD_MENU, DIFF, UPS } from './data.js';
import { newGame, step, cmdMove, cmdAttack, cmdGather, cmdFarm, cmdStop, canPlace, place, demolish, train, cancelTrain, trainList, ageUp, castPower, afford, research, cmdRepair, cmdGarrison, ungarrison, heroAbility, GAR_MAX, HERO_AB, saveGame, loadGame, upgradeWalls } from './sim.js';
import { init3d, render, buildTerrain, drawMinimap, buildMiniBase, setCam, groundAt, project, pickUnit, pickBld, fowState, setFow } from './render3d.js';
const SAVE = 'istenek-ostroma-save';
function saveNow() { if (!g || g.over || !ui) return; try { localStorage.setItem(SAVE, JSON.stringify({ v: 1, mi: ui.mission, cam: ui.cam, fow: fowState(), g: saveGame(g) })); } catch (e) { /* nincs hely vagy privát mód */ } }
function readSave() { try { const s = JSON.parse(localStorage.getItem(SAVE) || 'null'); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
window.addEventListener('pagehide', saveNow);
const MISSIONS = [
  { name: 'Trója falai', pantheon: 'greek', diff: 'easy', seed: 11, map: 'mixed', theme: 'grass', text: 'Zeusz parancsára Héraklész hadat vezet a tenger túlpartjára. Építs tábort, törd át a falat, és döntsd le az ellenség citadelláját!' },
  { name: 'A szoros őrei', pantheon: 'greek', diff: 'normal', seed: 19, map: 'river', theme: 'grass', goal: 480, text: 'Túlerő közeleg, erősítés csak később jön. Húzz falat, állíts íjászokat a tornyokba, és tarts ki nyolc percig!' },
  { name: 'Ragnarök hajnala', pantheon: 'norse', diff: 'normal', seed: 23, map: 'forest', theme: 'snow', text: 'Odin hollói rossz hírt hoztak: idegen sereg közeleg. Sigurddal tartsd a várat, amíg megerősödsz, aztán vidd el hozzájuk a telet.' },
  { name: 'A Nílus kapuja', pantheon: 'egypt', diff: 'hard', seed: 31, map: 'open', theme: 'desert', goal: 600, text: 'A fáraó sírját fosztogatók ostromolják. Tíz percig kell kitartanod a könyörtelen rohamok ellen, míg Ré serege megérkezik.' },
  { name: 'Istenek alkonya', pantheon: 'norse', diff: 'hard', seed: 37, map: 'river', theme: 'snow', text: 'Az utolsó csata. Az ellenség gyors és erős – építs ostromtornyot és katapultot, és döntsd le a citadellát, mielőtt ő dönt le téged.' },
];
import { loadModels } from './models.js';

const $ = id => document.getElementById(id);
const cv = $('cv'), mini = $('mini'), miniBase = document.createElement('canvas');
miniBase.width = miniBase.height = mini.width;
init3d(cv, $('ov'));
let g = null, ui = null, prefs = { pantheon: 'greek', diff: 'normal', mute: false, camp: 0, map: 'mixed', theme: 'grass' };
const MAPS = { mixed: 'Vegyes', forest: 'Erdős', open: 'Nyílt mező', river: 'Folyó gázlókkal' }, THEMES = { grass: 'Füves', snow: 'Havas', desert: 'Sivatag' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('istenek-ostroma-v1') || '{}')); } catch (e) { /* nincs mentés */ }
const savePrefs = () => { try { localStorage.setItem('istenek-ostroma-v1', JSON.stringify(prefs)); } catch (e) { /* privát mód */ } };

// ---------- hang ----------
let ac = null; const sndLast = {};
function tone(f, dur, type, vol, slide) {
  const o = ac.createOscillator(), gn = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(gn).connect(ac.destination); o.start(t); o.stop(t + dur);
}
function noise(dur, vol, freq) {
  const n = ac.sampleRate * dur | 0, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain(); s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; gn.gain.value = vol;
  s.connect(f).connect(gn).connect(ac.destination); s.start();
}
function sfx(k) {
  if (prefs.mute || !ac) return;
  const now = performance.now(); if (now - (sndLast[k] || 0) < 70) return; sndLast[k] = now;
  switch (k) {
    case 'hit': noise(0.07, 0.12, 2400); break;
    case 'arrow': tone(900, 0.08, 'triangle', 0.04, 500); break;
    case 'bullet': noise(0.12, 0.25, 3500); break;
    case 'rock': tone(180, 0.2, 'sine', 0.1, 90); break;
    case 'ball': noise(0.35, 0.4, 900); tone(90, 0.3, 'sine', 0.3, 40); break;
    case 'sun': tone(1200, 0.12, 'sine', 0.05, 1800); break;
    case 'death': noise(0.18, 0.1, 700); break;
    case 'crash': noise(0.5, 0.3, 500); break;
    case 'build': tone(220, 0.08, 'square', 0.05, 140); break;
    case 'done': tone(520, 0.1, 'triangle', 0.08); setTimeout(() => ac && tone(780, 0.14, 'triangle', 0.08), 90); break;
    case 'train': tone(440, 0.08, 'triangle', 0.06, 660); break;
    case 'err': tone(140, 0.14, 'sawtooth', 0.06); break;
    case 'click': tone(660, 0.03, 'square', 0.03); break;
    case 'horn': tone(110, 1.3, 'sawtooth', 0.14, 104); tone(165, 1.3, 'sawtooth', 0.08, 160); break;
    case 'age': [392, 494, 587, 784].forEach((f, i) => setTimeout(() => ac && tone(f, 0.35, 'triangle', 0.1), i * 130)); break;
    case 'lightning': noise(0.7, 0.6, 5000); tone(60, 0.6, 'sine', 0.4, 30); break;
    case 'freeze': tone(1800, 0.9, 'sine', 0.08, 300); noise(0.6, 0.12, 6000); break;
    case 'bless': [523, 659, 784].forEach((f, i) => setTimeout(() => ac && tone(f, 0.6, 'sine', 0.09), i * 90)); break;
    case 'quake': noise(1.3, 0.6, 220); tone(45, 1.2, 'sine', 0.5, 30); break;
    case 'trap': noise(0.1, 0.25, 3000); break;
  }
}

// ---------- zene: kódból, a pantheon hangsorán; csatában gyorsul ----------
let mus = null; const SCALE = { greek: [0, 2, 3, 5, 7, 9, 10], norse: [0, 2, 3, 5, 7, 8, 10], egypt: [0, 1, 4, 5, 7, 8, 10] };
function musicInit() {
  if (!ac) return;
  if (!mus) {
    const out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.connect(out);
    const dr = [110, 165, 220.6].map((fr, i) => { const o = ac.createOscillator(), gn = ac.createGain(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = fr; gn.gain.value = i === 2 ? 0.05 : 0.035; o.connect(gn).connect(f); o.start(); return o; });
    mus = { out, dr, next: 0, step: 0, last: 0 };
  }
  mus.next = ac.currentTime + 0.5;
}
function musicTick() {
  if (!g) return;
  if (!mus) { if (ac) musicInit(); return; }
  const on = !prefs.mute && !ui.paused && !g.over; mus.out.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, 0.5);
  if (!on) { mus.next = ac.currentTime + 0.3; return; }
  const battle = g.time - (g.alertT == null ? -99 : g.alertT) < 14, beat = battle ? 0.28 : 0.62, sc = SCALE[g.players[0].pantheon];
  while (mus.next < ac.currentTime + 0.25) {
    const t = mus.next; mus.step++;
    if (Math.random() < (battle ? 0.7 : 0.42)) {
      let i = mus.last + ((Math.random() * 5 | 0) - 2); i = Math.max(0, Math.min(sc.length * 2 - 1, i)); mus.last = i;
      const fr = 220 * Math.pow(2, (sc[i % sc.length] + 12 * (i / sc.length | 0)) / 12), o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'triangle'; o.frequency.value = fr; gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(battle ? 0.11 : 0.085, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + (battle ? 0.5 : 1.4));
      o.connect(gn).connect(mus.out); o.start(t); o.stop(t + 1.5);
    }
    if (battle && mus.step % 2 === 0 || !battle && mus.step % 8 === 0) { const o = ac.createOscillator(), gn = ac.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); gn.gain.setValueAtTime(battle ? 0.3 : 0.14, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(gn).connect(mus.out); o.start(t); o.stop(t + 0.3); }
    mus.next += beat;
  }
}

// ---------- kezdőképernyő ----------
function buildStart() {
  $('panths').innerHTML = Object.entries(PANTH).map(([k, p]) => `
    <button class="card ${k === prefs.pantheon ? 'on' : ''}" data-p="${k}" style="--c1:${p.pal.stone};--c2:${p.pal.roof}">
      <span class="crest"></span><b>${p.name}</b><em>${p.god} népe</em>
      <span>Hős: ${UNITS[p.hero].name}</span><span>Lények: ${p.myth.map(m => UNITS[m].name).join(', ')}</span>
      <span>Isteni erő: ${POWERS[p.power].name}</span><small>${p.bonus}</small></button>`).join('');
  { const sv = readSave(); $('cont').hidden = !sv; if (sv) { let t = 0; try { t = JSON.parse(sv.g).time; } catch (e) { /* sérült */ } $('cont').textContent = `Folytatás (${mmss(t)})`; } }
  $('camp').innerHTML = MISSIONS.map((m, i) => `<button class="card ${i > prefs.camp ? 'lock' : ''}" data-m="${i}"><b>${i + 1}. ${m.name}</b><em>${PANTH[m.pantheon].name} · ${DIFF[m.diff].name} · ${m.goal ? 'kitartás' : 'ostrom'}${i < prefs.camp ? ' · teljesítve' : i > prefs.camp ? ' · zárolva' : ''}</em><span>${m.text}</span></button>`).join('');
  $('maps').innerHTML = Object.entries(MAPS).map(([k, n]) => `<button class="pill ${k === prefs.map ? 'on' : ''}" data-map="${k}">${n}</button>`).join('');
  $('themes').innerHTML = Object.entries(THEMES).map(([k, n]) => `<button class="pill ${k === prefs.theme ? 'on' : ''}" data-th="${k}">${n}</button>`).join('');
  $('diffs').innerHTML = Object.entries(DIFF).map(([k, d]) => `<button class="pill ${k === prefs.diff ? 'on' : ''}" data-d="${k}">${d.name}</button>`).join('');
}
$('panths').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { prefs.pantheon = b.dataset.p; buildStart(); } });
$('maps').addEventListener('click', e => { const b = e.target.closest('[data-map]'); if (b) { prefs.map = b.dataset.map; buildStart(); } });
$('themes').addEventListener('click', e => { const b = e.target.closest('[data-th]'); if (b) { prefs.theme = b.dataset.th; buildStart(); } });
$('diffs').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { prefs.diff = b.dataset.d; buildStart(); } });
let modelsP = null;
function preload() { if (!modelsP) modelsP = loadModels(k => { $('go').textContent = k < 1 ? `Betöltés… ${Math.round(k * 100)}%` : 'Csata indítása'; }).catch(() => {}); return modelsP; }
async function launch(mi, sv) { if ($('go').disabled) return; $('go').disabled = true; savePrefs(); await preload(); $('go').disabled = false; $('go').textContent = 'Csata indítása'; startGame(mi, sv); }
$('cont').addEventListener('click', () => { const sv = readSave(); if (sv) launch(sv.mi, sv); });
$('go').addEventListener('click', () => launch(null));
$('camp').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; const i = +b.dataset.m; if (i > prefs.camp) return; launch(i); });
$('again').addEventListener('click', () => { $('end').hidden = true; $('hud').hidden = true; g = null; buildStart(); $('start').hidden = false; });
document.querySelectorAll('[data-help]').forEach(b => b.addEventListener('click', () => { $('help').hidden = !$('help').hidden; }));

function startGame(mi, sv) {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
  const seed = +new URLSearchParams(location.search).get('seed') || 0;
  const ms = mi != null ? MISSIONS[mi] : null;
  if (sv) try { g = loadGame(sv.g); } catch (e) { sv = null; }
  if (!sv) g = newGame(ms ? { pantheon: ms.pantheon, diff: ms.diff, seed: ms.seed, map: ms.map, theme: ms.theme } : { pantheon: prefs.pantheon, diff: prefs.diff, seed, map: prefs.map, theme: prefs.theme });
  buildTerrain(g);
  ui = { sel: new Set(), mode: null, drag: null, mx: -1, my: -1, inside: false, cam: { x: 0, y: 0, z: 1 }, pings: [], paused: false, speed: 1, shake: 0, lastPanel: '', lastTop: '', keys: {}, lastClick: { t: 0, type: null }, wallLine: null, miniT: 0, hudT: 0, tp: new Map(), boxMode: false, lp: 0, hudA: 40, hudB: 190 };
  $('hud').hidden = false; refreshHud();
  ui.cam.z = Math.max(0.5, Math.min(0.95, vw() / 560, (vh() - ui.hudA - ui.hudB) / 420));
  const k = g.byId.get(g.players[0].keep); centerOn(k.x, k.y);
  $('start').hidden = true; $('hud').hidden = false; $('end').hidden = true;
  ui.mission = mi; musicInit(); ui.saveT = 20;
  if (sv) { Object.assign(ui.cam, sv.cam); clampCam(); setFow(g, sv.fow || ''); toast('Folytatod a mentett csatát.', 4000); }
  else if (ms) toast(`${ms.name}: ${ms.text}`, 12000); else toast(`${PANTH[g.players[0].pantheon].god} népe vagy. Az ellenfél: ${PANTH[g.players[1].pantheon].name} (${PANTH[g.players[1].pantheon].god}). Építkezz, mielőtt megjön az első ostrom!`, 7000);
  window.__ist = { g, ui, project: (x, y, h) => { syncCam(); return project(x, y, h || 0); } };
}

// ---------- kamera, koordináták ----------
const vw = () => cv.clientWidth, vh = () => cv.clientHeight, ZMIN = 0.45;
// a kamera célpontja (cam.x, cam.y) képpontban, a látható térképrész közepén
function clampCam() { const c = ui.cam; c.x = Math.max(0, Math.min(MW * TS, c.x)); c.y = Math.max(0, Math.min(MH * TS, c.y)); }
function centerOn(tx, ty) { ui.cam.x = tx * TS; ui.cam.y = ty * TS; clampCam(); }
const syncCam = () => setCam(ui.cam, ui.hudA, ui.hudB, 0);
const toW = (sx, sy) => { syncCam(); return groundAt(sx, sy); };
const onScreen = (x, y) => { const p = project(x, y, 0.4); return p[2] && p[0] >= 0 && p[0] <= vw() && p[1] >= ui.hudA && p[1] <= vh() - ui.hudB; };
// a (sx, sy) képernyőpont alatt maradjon a w0 talajpont
function anchor(w0, sx, sy) { const w = toW(sx, sy); ui.cam.x += (w0[0] - w[0]) * TS; ui.cam.y += (w0[1] - w[1]) * TS; clampCam(); }

function pick(wx, wy) {
  syncCam(); const u = pickUnit(g, ui.mx, ui.my); if (u) return u;
  const b = pickBld(g, ui.mx, ui.my); if (b && !(b.type === 'trap' && b.owner !== 0)) return b;
  return null;
}
const selEnts = () => [...ui.sel].map(i => g.byId.get(i)).filter(Boolean);
const ownUnits = () => selEnts().filter(e => e.kind === 'u' && e.owner === 0);

// ---------- üzenetek ----------
function toast(msg, ms) {
  const t = $('toasts'); if (t.lastChild && t.lastChild.textContent === msg) return;
  const d = document.createElement('div'); d.textContent = msg; t.appendChild(d);
  while (t.children.length > 4) t.firstChild.remove();
  setTimeout(() => d.remove(), ms || 3500);
}
function fail(msg) { if (msg) { toast(msg); sfx('err'); } return !msg; }

// ---------- parancsok ----------
function command(wx, wy, amove) {
  const us = ownUnits();
  if (!us.length) { for (const e of selEnts()) if (e.kind === 'b' && e.owner === 0 && BLDS[e.type].train) { e.rally = { x: wx, y: wy }; marker(wx, wy, '#fff'); } return; }
  const ids = us.map(u => u.id), e = pick(wx, wy), tx = wx | 0, ty = wy | 0, inb = tx >= 0 && ty >= 0 && tx < MW && ty < MH;
  if (amove) { cmdMove(g, ids, wx, wy, true); marker(wx, wy, '#ff9d5e'); }
  else if (e && e.owner === 0 && e.kind === 'b' && GAR_MAX[e.type] && cmdGarrison(g, ids, e.id)) { marker(e.x, e.y, '#9fd0ff'); toast('A lövészek beállnak az épületbe: többet és messzebbre lő.', 2500); }
  else if (e && e.owner === 0 && e.kind === 'b' && e.hp < e.maxHp && e.built && cmdRepair(g, ids, e.id)) marker(e.x, e.y, '#ffe680');
  else if (e && e.owner !== 0) { cmdAttack(g, ids, e.id); marker(e.x, e.y, '#ff5e4e'); }
  else if (inb && g.resT[ty * MW + tx]) {
    const vil = us.filter(u => u.type === 'villager').map(u => u.id), rest = us.filter(u => u.type !== 'villager').map(u => u.id);
    cmdGather(g, vil, tx, ty); if (rest.length) cmdMove(g, rest, wx, wy, false); marker(tx + 0.5, ty + 0.5, '#ffe680');
  } else if (e && e.type === 'farm') {
    if (!cmdFarm(g, ids, e.id)) toast('Ezen a farmon már dolgozik valaki.'); marker(e.x, e.y, '#ffe680');
  } else { cmdMove(g, ids, wx, wy, false); marker(wx, wy, '#7dff8a'); }
  sfx('click');
}
const marker = (x, y, col) => g.fx.push({ k: 'marker', x, y, t: 0, life: 0.5, col });

function lineTiles(x0, y0, x1, y1) {
  const out = [], dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx - dy;
  for (let n = 0; n < 80; n++) { out.push([x0, y0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 > -dy) { err -= dy; x0 += sx; } if (e2 < dx) { err += dx; y0 += sy; } }
  return out;
}
const isTouch = () => document.body.classList.contains('touch');
// téglalap kerülete, alul középen kapuval
function ringTiles(x0, y0, x1, y1) {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
  if (bx - ax < 2 || by - ay < 2 || (bx - ax + by - ay) * 2 > 150) return lineTiles(x0, y0, x1, y1);
  const out = [], gx = (ax + bx) >> 1;
  for (let x = ax; x <= bx; x++) { out.push([x, ay]); out.push(x === gx ? [x, by, 'gate'] : [x, by]); }
  for (let y = ay + 1; y < by; y++) { out.push([ax, y]); out.push([bx, y]); }
  return out;
}
function ghostTiles() {
  const d = BLDS[ui.mode.type], [wx, wy] = toW(ui.mx, ui.my), wd = ui.drag && ui.drag.t === 'wall';
  let tx = Math.floor(wx - d.w / 2 + 0.5), ty = Math.floor(wy - d.h / 2 + 0.5);
  if (ui.mode.at && !wd) [tx, ty] = ui.mode.at;
  const tiles = wd ? (ui.mode.ring ? ringTiles(ui.drag.tx, ui.drag.ty, tx, ty) : lineTiles(ui.drag.tx, ui.drag.ty, tx, ty)) : [[tx, ty]];
  const p = g.players[0], res = { ...p.res };
  return tiles.map(([x, y, tp]) => {
    const type = tp || ui.mode.type, dd = BLDS[type];
    let ok = canPlace(g, type, x, y, 0) && p.age >= dd.age;
    if (ok) for (const k in dd.cost) { if (res[k] < dd.cost[k]) ok = false; }
    if (ok) for (const k in dd.cost) res[k] -= dd.cost[k];
    return [x, y, ok, type];
  });
}
function placeTiles(tiles, keep) {
  let err = null, n = 0;
  for (const [x, y, , tp] of tiles) { const r = place(g, 0, tp || ui.mode.type, x, y); if (r) err = err || r; else n++; }
  if (ui.mode.at) ui.mode.at = null;
  if (!n) fail(err); else if (!keep && !BLDS[ui.mode.type].wall && !BLDS[ui.mode.type].trap) setMode(null);
}
function setMode(m) { ui.mode = m; ui.drag = null; cv.style.cursor = m ? 'crosshair' : 'default'; ui.lastPanel = ''; }

function doAct(act) {
  const [a, arg] = act.split(':'), p = g.players[0];
  sfx('click');
  if (a === 'build' && arg === 'ring') { setMode({ t: 'place', type: p.age >= 1 ? 'swall' : 'pal', ring: true }); toast('Húzz egy téglalapot a vár köré: körben fal épül, alul középen kapuval.', 5000); }
  else if (a === 'upwalls') fail(upgradeWalls(g, 0));
  else if (a === 'placeok') { if (ui.mode && ui.mode.t === 'place' && ui.mode.at) placeTiles(ghostTiles(), true); }
  else if (a === 'build' && isTouch() && !BLDS[arg].wall) {
    const d = BLDS[arg]; if (p.age < d.age) return fail('Ehhez előbb korszakot kell lépned.');
    syncCam(); const [wx, wy] = toW(vw() / 2, (ui.hudA + vh() - ui.hudB) / 2); let at = [Math.floor(wx - d.w / 2 + 0.5), Math.floor(wy - d.h / 2 + 0.5)];
    find: for (let r = 0; r < 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && canPlace(g, arg, at[0] + dx, at[1] + dy, 0)) { at = [at[0] + dx, at[1] + dy]; break find; }
    setMode({ t: 'place', type: arg, at });
    if (!ui.placeHint) { ui.placeHint = true; toast('Koppints oda, ahová építenél, aztán nyomd meg a Lerak gombot.', 5000); }
  }
  else if (a === 'build') { const d = BLDS[arg]; if (p.age < d.age) return fail('Ehhez előbb korszakot kell lépned.'); setMode({ t: 'place', type: arg }); }
  else if (a === 'train') { const b = selEnts().find(e => e.kind === 'b' && e.owner === 0); if (b) fail(train(g, b, arg)); }
  else if (a === 'cancel') { const b = selEnts().find(e => e.kind === 'b' && e.owner === 0); if (b) cancelTrain(g, b, +arg); }
  else if (a === 'age') fail(ageUp(g, 0));
  else if (a === 'research') fail(research(g, 0, arg));
  else if (a === 'hero') fail(heroAbility(g, 0));
  else if (a === 'ungar') { for (const e of selEnts()) if (e.kind === 'b' && e.owner === 0) ungarrison(g, e); }
  else if (a === 'stop') cmdStop(g, ownUnits().map(u => u.id));
  else if (a === 'amove') setMode({ t: 'amove' });
  else if (a === 'demolish') { for (const e of selEnts()) if (e.owner === 0 && e.kind === 'b') demolish(g, e.id); ui.sel.clear(); }
  else if (a === 'power') { const d = POWERS[arg]; if (p.age < d.age) return fail('Ez az erő csak a Lőpor korában érhető el.'); if (p.res.favor < d.cost) return fail('Nincs elég kegy – építs szentélyt!'); if ((p.pcd[arg] || 0) > g.time) return fail('Az isteni erő még töltődik.'); setMode({ t: 'power', key: arg }); }
  else if (a === 'desel') { ui.sel.clear(); setMode(null); ui.boxMode = false; }
  else if (a === 'boxsel') { ui.boxMode = !ui.boxMode; if (ui.boxMode) { setMode(null); toast('Húzd az ujjad a csapat köré.', 2200); } }
  else if (a === 'idle') selectIdle();
  else if (a === 'army') { ui.sel = new Set(g.units.filter(u => u.owner === 0 && u.type !== 'villager').map(u => u.id)); if (!ui.sel.size) toast('Még nincs katonád – képezz a kaszárnyában.'); }
  else if (a === 'keep') { const k = g.byId.get(p.keep); if (k) { ui.sel = new Set([k.id]); centerOn(k.x, k.y); } }
  else if (a === 'pause') ui.paused = !ui.paused;
  else if (a === 'speed') ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 3 : 1;
  else if (a === 'mute') { prefs.mute = !prefs.mute; savePrefs(); }
  ui.lastPanel = '';
}
function selectIdle() {
  const idle = g.units.filter(u => u.owner === 0 && u.type === 'villager' && u.order.t === 'idle'); if (!idle.length) return toast('Nincs tétlen munkás.');
  ui.idleI = ((ui.idleI || 0) + 1) % idle.length; const u = idle[ui.idleI]; ui.sel = new Set([u.id]); centerOn(u.x, u.y);
}

// ---------- egér / érintés ----------
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!g || g.over) return;
  cv.setPointerCapture(e.pointerId); ui.mx = e.offsetX; ui.my = e.offsetY; ui.inside = true;
  const [wx, wy] = toW(e.offsetX, e.offsetY);
  if (e.pointerType === 'touch') { touchDown(e); return; }
  if (e.button === 1) { ui.drag = { t: 'pan', x0: e.offsetX, y0: e.offsetY, w0: [wx, wy] }; e.preventDefault(); return; }
  if (e.button === 2) { if (ui.mode) setMode(null); else command(wx, wy, e.ctrlKey); return; }
  if (ui.mode) {
    if (ui.mode.t === 'place') { if (BLDS[ui.mode.type].wall) { const t = ghostTiles()[0]; ui.drag = { t: 'wall', tx: t[0], ty: t[1] }; } else placeTiles(ghostTiles(), e.shiftKey); }
    else if (ui.mode.t === 'power') { if (fail(castPower(g, 0, ui.mode.key, wx, wy))) setMode(null); }
    else if (ui.mode.t === 'amove') { command(wx, wy, true); setMode(null); }
    return;
  }
  ui.drag = { t: 'box', x0: e.offsetX, y0: e.offsetY, shift: e.shiftKey };
});
cv.addEventListener('pointermove', e => {
  if (!g) return;
  if (e.pointerType === 'touch') { if (!ui.tp.has(e.pointerId)) return; ui.tp.set(e.pointerId, [e.offsetX, e.offsetY]); if (ui.drag && ui.drag.t === 'pinch') { pinchMove(); return; } }
  ui.mx = e.offsetX; ui.my = e.offsetY; ui.inside = true;
  const d = ui.drag; if (!d) return;
  if (d.t === 'pan' || d.t === 'touch') {
    if (Math.hypot(e.offsetX - d.x0, e.offsetY - d.y0) > 8) d.moved = true;
    if (d.t === 'pan' || d.moved) anchor(d.w0, e.offsetX, e.offsetY);
  }
});
cv.addEventListener('pointerleave', () => { if (ui) ui.inside = false; });
cv.addEventListener('pointerup', e => {
  if (!g) return;
  if (e.pointerType === 'touch') {
    clearTimeout(ui.lp); ui.tp.delete(e.pointerId);
    if (ui.drag && ui.drag.t === 'pinch') { const r = [...ui.tp.values()][0]; ui.drag = r ? { t: 'touch', x0: r[0], y0: r[1], w0: toW(r[0], r[1]), moved: true } : null; return; }
  }
  if (!ui.drag) return; const d = ui.drag; ui.drag = null;
  const [wx, wy] = toW(e.offsetX, e.offsetY);
  if (d.t === 'wall') { ui.drag = d; const tiles = ghostTiles(); ui.drag = null; placeTiles(tiles, true); }
  else if (d.t === 'touch' && !d.moved) tap(wx, wy);
  else if (d.t === 'box') {
    if (Math.hypot(e.offsetX - d.x0, e.offsetY - d.y0) < (d.touch ? 12 : 6)) { if (d.touch) tap(wx, wy); else clickSelect(wx, wy, d.shift); }
    else {
      const ax = Math.min(d.x0, e.offsetX), ay = Math.min(d.y0, e.offsetY), bx = Math.max(d.x0, e.offsetX), by = Math.max(d.y0, e.offsetY); syncCam();
      const us = g.units.filter(u => { if (u.owner !== 0) return false; const q = project(u.x, u.y, 0.4); return q[2] && q[0] >= ax && q[0] <= bx && q[1] >= ay && q[1] <= by; });
      if (us.length) { if (!d.shift) ui.sel.clear(); us.forEach(u => ui.sel.add(u.id)); if (d.touch) ui.boxMode = false; }
    }
    ui.lastPanel = '';
  }
});
cv.addEventListener('pointercancel', e => { if (!ui) return; clearTimeout(ui.lp); ui.tp.delete(e.pointerId); ui.drag = null; });
// érintés: egy ujj húzva = térkép, két ujj = nagyítás, hosszan nyomva húzás = keretes kijelölés
function touchDown(e) {
  ui.tp.set(e.pointerId, [e.offsetX, e.offsetY]); clearTimeout(ui.lp);
  if (ui.tp.size >= 2) {
    const [a, b] = [...ui.tp.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, [wx, wy] = toW(mx, my);
    ui.drag = { t: 'pinch', d0: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), z0: ui.cam.z, w0: [wx, wy] }; return;
  }
  if (ui.mode && ui.mode.t === 'place' && BLDS[ui.mode.type].wall) { const t = ghostTiles()[0]; ui.drag = { t: 'wall', tx: t[0], ty: t[1] }; return; }
  if (ui.boxMode && !ui.mode) { ui.drag = { t: 'box', x0: e.offsetX, y0: e.offsetY, touch: true }; return; }
  const d = ui.drag = { t: 'touch', x0: e.offsetX, y0: e.offsetY, w0: toW(e.offsetX, e.offsetY), moved: false };
  if (!ui.mode) ui.lp = setTimeout(() => { if (ui && ui.drag === d && !d.moved) { ui.drag = { t: 'box', x0: d.x0, y0: d.y0, touch: true }; if (navigator.vibrate) navigator.vibrate(15); } }, 420);
}
function pinchMove() {
  const [a, b] = [...ui.tp.values()]; if (!b) return;
  const d = ui.drag, c = ui.cam, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  c.z = Math.max(ZMIN, Math.min(2.4, d.z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / d.d0));
  anchor(d.w0, mx, my);
}
function clickSelect(wx, wy, shift) {
  const e = pick(wx, wy), now = performance.now();
  if (!e) { if (!shift) ui.sel.clear(); return; }
  if (e.kind === 'u' && e.owner === 0 && now - ui.lastClick.t < 350 && ui.lastClick.type === e.type) {
    syncCam(); ui.sel = new Set(g.units.filter(u => u.owner === 0 && u.type === e.type && onScreen(u.x, u.y)).map(u => u.id));
  } else if (shift && e.owner === 0 && e.kind === 'u') { if (ui.sel.has(e.id)) ui.sel.delete(e.id); else ui.sel.add(e.id); }
  else ui.sel = new Set([e.id]);
  ui.lastClick = { t: now, type: e.type }; sfx('click');
}
function tap(wx, wy) {
  if (ui.mode) {
    if (ui.mode.t === 'place') {
      const d = BLDS[ui.mode.type];
      if (isTouch() && !d.wall) { const t = [Math.floor(wx - d.w / 2 + 0.5), Math.floor(wy - d.h / 2 + 0.5)]; if (ui.mode.at && ui.mode.at[0] === t[0] && ui.mode.at[1] === t[1]) placeTiles(ghostTiles(), true); else ui.mode.at = t; }
      else placeTiles(ghostTiles(), true);
    }
    else if (ui.mode.t === 'power') { if (fail(castPower(g, 0, ui.mode.key, wx, wy))) setMode(null); }
    else { command(wx, wy, true); setMode(null); }
    return;
  }
  const e = pick(wx, wy);
  const ou = ownUnits(), special = e && e.owner === 0 && e.kind === 'b' && ((e.type === 'farm' && ou.some(u => u.type === 'villager')) || (e.hp < e.maxHp && e.built && ou.some(u => u.type === 'villager')) || (GAR_MAX[e.type] && ou.some(u => UNITS[u.type].cls === 'arch')));
  if (e && e.owner === 0 && !special) { clickSelect(wx, wy, false); ui.lastPanel = ''; }
  else if (ownUnits().length || selEnts().some(s => s.kind === 'b' && s.owner === 0)) command(wx, wy, false);
  else { ui.sel = new Set(e ? [e.id] : []); ui.lastPanel = ''; }
}
cv.addEventListener('wheel', e => {
  if (!g) return; e.preventDefault();
  const [wx, wy] = toW(e.offsetX, e.offsetY), c = ui.cam;
  c.z = Math.max(ZMIN, Math.min(2.4, c.z * (e.deltaY < 0 ? 1.1 : 0.9)));
  anchor([wx, wy], e.offsetX, e.offsetY);
}, { passive: false });
function miniGo(e) { const r = mini.getBoundingClientRect(); centerOn((e.clientX - r.left) / r.width * MW, (e.clientY - r.top) / r.height * MH); }
mini.addEventListener('pointerdown', e => { if (!g) return; mini.setPointerCapture(e.pointerId); mini._d = true; miniGo(e); });
mini.addEventListener('pointermove', e => { if (mini._d) miniGo(e); });
mini.addEventListener('pointerup', () => { mini._d = false; });

// ---------- billentyűk ----------
window.addEventListener('keydown', e => {
  if (!g) return; const k = e.key.toLowerCase(); ui.keys[k] = true;
  if (k === 'escape') { if (!$('help').hidden) $('help').hidden = true; else if (ui.mode) setMode(null); else { ui.sel.clear(); ui.lastPanel = ''; } }
  else if (k === 'p') doAct('pause');
  else if (k === 'h') doAct('keep');
  else if (k === '.' || k === 'v') doAct('idle');
  else if (k === 'f') doAct('army');
  else if (k === 't' && ownUnits().length) doAct('amove');
  else if (k === 'x') doAct('stop');
  else if (k === 'delete') doAct('demolish');
  else if (k === ' ') { if (g.lastAlert) centerOn(g.lastAlert[0], g.lastAlert[1]); e.preventDefault(); }
  else if (k === '+' || k === '=') doAct('speed');
  else if (/^[0-9]$/.test(k)) { const b = $('panel').querySelector(`[data-key="${k}"]`); if (b && !b.classList.contains('dis')) doAct(b.dataset.act); else if (b) sfx('err'); }
  if (k.startsWith('arrow')) e.preventDefault();
});
window.addEventListener('keyup', e => { if (ui) ui.keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { if (ui) ui.keys = {}; });

// ---------- HUD ----------
const costHTML = c => c ? Object.keys(c).map(k => `<i class="r ${k}"></i>${c[k]}`).join(' ') : '';
const costTip = c => c ? Object.keys(c).map(k => `${c[k]} ${RES_NAME[k].toLowerCase()}`).join(', ') : '';
function btn(act, label, cost, tip, dis, key, extra) {
  return `<button class="btn ${dis ? 'dis' : ''} ${extra || ''}" data-act="${act}" ${key != null ? `data-key="${key}"` : ''} data-tip="${tip.replace(/"/g, '&quot;')}">${key != null ? `<kbd>${key}</kbd>` : ''}<b>${label}</b><span>${cost || ''}</span></button>`;
}
function buildButtons() {
  const p = g.players[0];
  return BUILD_MENU.map((t, i) => {
    const d = BLDS[t], locked = p.age < d.age;
    return btn('build:' + t, d.name, locked ? AGES[d.age].name : costHTML(d.cost), `${d.name} – ${d.desc} Ár: ${costTip(d.cost)}.`, locked || !afford(p, d.cost), (i + 1) % 10 > 0 && i < 9 ? i + 1 : i === 9 ? 0 : null, ui.mode && ui.mode.type === t && !ui.mode.ring ? 'on' : '');
  }).join('') + btn('build:ring', 'Várfal-gyűrű', 'húzd körbe', 'Húzz téglalapot: körben fal épül (kőfal, ha már Vaskorban vagy), alul középen kapuval.', false, null, ui.mode && ui.mode.ring ? 'on' : '');
}
function panelHTML() {
  const p = g.players[0], es = selEnts();
  if (ui.mode && ui.mode.t === 'power') return `<div class="info"><h3>${POWERS[ui.mode.key].name}</h3><p>Jelöld ki a célpontot a térképen.</p></div><div class="grid">${btn('desel', 'Mégse', '', 'Visszalépés', false, null)}</div>`;
  if (ui.mode && ui.mode.t === 'amove') return `<div class="info"><h3>Támadó menet</h3><p>Kattints a célra: az egységek útközben mindenkit megtámadnak, és a falat is áttörik.</p></div><div class="grid">${btn('desel', 'Mégse', '', 'Visszalépés', false, null)}</div>`;
  if (!es.length) return `<div class="info"><h3>Építés</h3><p>Válassz épületet, majd kattints a térképre. A fal húzással rakható.</p></div><div class="grid">${buildButtons()}</div>`;
  const e = es[0];
  if (e.owner !== 0) { const d = e.kind === 'u' ? UNITS[e.type] : BLDS[e.type]; return `<div class="info"><h3 class="foe">${d.name} <small>(${e.owner === 2 ? 'vad' : 'ellenség'})</small></h3><p>Életerő: ${Math.ceil(e.hp)} / ${e.maxHp}</p><p>${d.desc}</p></div><div class="grid">${btn('desel', 'Kijelölés törlése', '', 'Esc', false, null)}</div>`; }
  if (e.kind === 'b') {
    const d = BLDS[e.type]; let h = `<div class="info"><h3>${d.name}</h3><p>Életerő: ${Math.ceil(e.hp)} / ${e.maxHp}${e.built ? '' : ` · épül: ${Math.round(e.prog * 100)}%`}</p><p>${d.desc}</p>`;
    if (e.queue.length) h += `<div class="queue">${e.queue.map((q, i) => `<button class="q" data-act="cancel:${i}" data-tip="Kattints a visszavonáshoz (az ár visszajár).">${UNITS[q].name}${i === 0 ? ` ${Math.round(e.qt / UNITS[q].time * 100)}%` : ''}</button>`).join('')}</div>`;
    h += '</div><div class="grid">'; let key = 1;
    if (e.built) for (const t of trainList(g, e)) { const u = UNITS[t], locked = p.age < u.age; h += btn('train:' + t, u.name, locked ? AGES[u.age].name : costHTML(u.cost), `${u.name} – ${u.desc} Életerő ${u.hp}, sebzés ${u.atk}${u.rng ? ', lőtáv ' + u.rng : ''}. Ár: ${costTip(u.cost)}.`, locked || !afford(p, u.cost), key++); }
    if (e.built && e.type === 'smith') for (const k of Object.keys(UPS)) { const u = UPS[k], l = p.up[k] + 1, mx = l > 3, lock = l > p.age + 1; h += btn('research:' + k, `${u.name} ${'I'.repeat(Math.min(3, l))}`, mx ? 'kész' : lock ? AGES[Math.min(3, l - 1)].name : costHTML(u.cost(l)), `${u.name} – ${u.desc}${mx ? '' : ' Ár: ' + costTip(u.cost(l)) + '.'}`, mx || lock || !afford(p, u.cost(l)), key++); }
    if (GAR_MAX[e.type] && e.built) h += btn('ungar', `Lövészek ki (${e.gar ? e.gar.length : 0}/${GAR_MAX[e.type]})`, '', 'Íjászt vagy muskétást küldhetsz az épületbe: jelöld ki őket, majd koppints az épületre. Bent többet és messzebbre lő.', !(e.gar && e.gar.length), null);
    if (e.type === 'keep') {
      if (p.aging) h += btn('none', 'Korszaklépés…', `${Math.round(p.aging.t / p.aging.time * 100)}%`, 'Folyamatban.', true, null);
      else if (p.age < 3) { const a = AGES[p.age + 1]; h += btn('age', '→ ' + a.name, costHTML(a.cost), `Lépj a következő korba: új egységek, épületek, erősebb tornyok. Ár: ${costTip(a.cost)}.`, !afford(p, a.cost), key++, 'gold'); }
    } else { if (e.type === 'pal') h += btn('upwalls', 'Kőfalra mind', '8 kő / db', 'Az összes kész paliszádot kőfalra cseréli, amennyire a kőből futja. (Vaskor)', p.age < 1, null); h += btn('demolish', 'Lebontás', 'fele vissza', 'Lebontja az épületet, az ár fele visszajár (sérülten kevesebb). (Delete)', false, null); }
    return h + '</div>';
  }
  const us = es.filter(x => x.kind === 'u'), types = {}; for (const u of us) types[u.type] = (types[u.type] || 0) + 1;
  const tk = Object.keys(types), d = UNITS[e.type];
  let h = '<div class="info">';
  if (us.length === 1) h += `<h3>${d.name}</h3><p>Életerő: ${Math.ceil(e.hp)} / ${e.maxHp} · Sebzés: ${d.atk}${d.rng ? ' · Lőtáv: ' + d.rng : ''}</p><p>${d.desc}</p>`;
  else h += `<h3>${us.length} egység</h3><p>${tk.map(t => `${types[t]}× ${UNITS[t].name}`).join(', ')}</p>`;
  h += '</div><div class="grid">';
  if (tk.length === 1 && tk[0] === 'villager') return h + buildButtons() + '</div>';
  const hero = us.find(x => HERO_AB[x.type]); if (hero) { const ab = HERO_AB[hero.type], cd = Math.max(0, (p.hcd || 0) - g.time); h += btn('hero', ab.name, cd > 0 ? Math.ceil(cd) + ' mp' : 'kész', ab.desc, cd > 0, 3, 'gold'); }
  return h + btn('amove', 'Támadó menet', 'T', 'Menet közben mindent megtámadnak, a falat is áttörik. Várostromhoz ezt használd!', false, 1, ui.mode && ui.mode.t === 'amove' ? 'on' : '') + btn('stop', 'Állj', 'X', 'Megállítja az egységeket.', false, 2) + btn('desel', 'Kijelölés törlése', 'Esc', '', false, null) + '</div>';
}
function powersHTML() {
  const p = g.players[0];
  return [PANTH[p.pantheon].power, 'quake'].map(k => {
    const d = POWERS[k], cd = Math.max(0, (p.pcd[k] || 0) - g.time), locked = p.age < d.age;
    return `<button class="pw ${locked || cd > 0 || p.res.favor < d.cost ? 'dis' : ''} ${ui.mode && ui.mode.key === k ? 'on' : ''}" data-act="power:${k}" data-tip="${d.name} – ${d.desc} Ár: ${d.cost} kegy.">
      <b>${d.name}</b><span>${locked ? AGES[d.age].name : cd > 0 ? Math.ceil(cd) + ' mp' : `<i class="r favor"></i>${d.cost}`}</span></button>`;
  }).join('');
}
const mmss = s => `${s / 60 | 0}:${String(s % 60 | 0).padStart(2, '0')}`;
function topHTML() {
  const p = g.players[0], idle = g.units.filter(u => u.owner === 0 && u.type === 'villager' && u.order.t === 'idle').length;
  const wl = Math.max(0, g.ai.nextWave - g.time), gl = ui.mission != null && MISSIONS[ui.mission].goal ? `<span class="age" data-tip="Eddig kell kitartanod">Kitartás: ${mmss(Math.max(0, MISSIONS[ui.mission].goal - g.time))}</span>` : '';
  return RES.map(k => `<span class="res" data-tip="${RES_NAME[k]}"><i class="r ${k}"></i>${Math.floor(p.res[k])}</span>`).join('') +
    `<span class="res ${p.pop >= p.cap ? 'warn' : ''}" data-tip="Népesség / férőhely">Nép: ${p.pop}/${p.cap}</span>` +
    `<span class="age">${AGES[p.age].name}</span>` + gl +
    `<span class="wave ${wl < 30 ? 'warn' : ''}" data-tip="Ennyi idő múlva indul a következő ostrom."><span class="lg">Következő ostrom: </span><span class="sm">Ostrom: </span>${mmss(wl)}</span><span class="sp"></span>` +
    (idle ? `<button class="tb warn" data-act="idle" data-tip="Tétlen munkás kijelölése (V)">Tétlen: ${idle}</button>` : '') +
    `<span class="clock">${mmss(g.time)}</span>` +
    `<button class="tb" data-act="speed" data-tip="Játéksebesség (+)">${ui.speed}×</button>` +
    `<button class="tb" data-act="pause" data-tip="Szünet (P)">${ui.paused ? '▶' : 'Ⅱ'}</button>` +
    `<button class="tb ${prefs.mute ? 'off' : ''}" data-act="mute" data-tip="Hang be/ki">♪</button>` +
    `<button class="tb" data-act="helpx" data-tip="Irányítás és tippek">?</button>`;
}
function refreshHud() {
  const ph = panelHTML(); if (ph !== ui.lastPanel) { ui.lastPanel = ph; $('panel').innerHTML = ph; }
  const th = topHTML() + powersHTML(); if (th !== ui.lastTop) { ui.lastTop = th; $('top').innerHTML = topHTML(); $('powers').innerHTML = powersHTML(); }
  $('paused').hidden = !ui.paused;
  $('tbBox').classList.toggle('on', ui.boxMode); $('tbX').classList.toggle('dis', !ui.mode && !ui.sel.size && !ui.boxMode);
  // a nézet ne ugorjon, amikor a panel magassága változik: a legnagyobb eddigi magassághoz igazodik
  const vk = vw() + 'x' + vh(), hb = $('bottom').offsetHeight; if (ui.vk !== vk) { ui.vk = vk; ui.hudB = hb; } else if (hb > ui.hudB) ui.hudB = hb;
  ui.hudA = $('top').offsetHeight;
}
$('placeOk').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (g && ui) doAct('placeok'); });
$('hud').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-act]'); if (!b || !g) return; e.preventDefault(); e.stopPropagation();
  if (b.dataset.act === 'helpx') { $('help').hidden = false; return; }
  if (b.id === 'tbX' && b.classList.contains('dis')) return;
  if (b.dataset.act === 'hero' && b.classList.contains('dis')) { fail('A hős képessége még töltődik.'); return; }
  if (b.classList.contains('dis') && !b.dataset.act.startsWith('power') && !b.dataset.act.startsWith('build')) { sfx('err'); const m = b.dataset.act.startsWith('train') || b.dataset.act.startsWith('research') ? 'Nincs elég nyersanyag, vagy korszakot kell lépned.' : null; if (m) toast(m); return; }
  doAct(b.dataset.act);
});
$('hud').addEventListener('pointerup', e => { if (e.pointerType === 'touch') { clearTimeout(ui && ui.tipT); if (ui) ui.tipT = setTimeout(() => { $('tip').hidden = true; }, 2200); } });
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch'); }, true);
$('hud').addEventListener('pointerover', e => {
  const b = e.target.closest('[data-tip]'), tip = $('tip'); if (!b || !b.dataset.tip) { tip.hidden = true; return; }
  tip.textContent = b.dataset.tip; tip.hidden = false;
  const r = b.getBoundingClientRect(), below = r.top < 120; tip.style.left = Math.max(8, Math.min(window.innerWidth - 300, r.left)) + 'px';
  tip.style.top = below ? r.bottom + 8 + 'px' : ''; tip.style.bottom = below ? '' : window.innerHeight - r.top + 8 + 'px';
});
$('hud').addEventListener('pointerout', e => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-tip]')) $('tip').hidden = true; });

// ---------- fő ciklus ----------
const DT = 1 / 30; let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const el = Math.min(0.1, (now - last) / 1000); last = now;
  if (!g) return;
  // kamera
  const c = ui.cam, sp = 900 * el / c.z, K = ui.keys; let dx = 0, dy = 0;
  if (K.arrowleft || K.a) dx--; if (K.arrowright || K.d) dx++; if (K.arrowup || K.w) dy--; if (K.arrowdown || K.s) dy++;
  if (ui.inside && !ui.drag && document.fullscreenElement) { if (ui.mx < 10) dx--; if (ui.mx > vw() - 10) dx++; if (ui.my < 10) dy--; if (ui.my > vh() - 10) dy++; }
  if (dx || dy) { c.x += dx * sp; c.y += dy * sp; clampCam(); }
  if (!ui.paused && !g.over && $('help').hidden) { acc += el * ui.speed; let n = 0; while (acc >= DT && n < 10) { step(g, DT); acc -= DT; n++; } if (n === 10) acc = 0; }
  // események
  syncCam();
  for (const ev of g.events) {
    const vis = ev.big || ev.x == null || onScreen(ev.x, ev.y);
    if (ev.msg) toast(ev.msg, ev.big ? 5000 : 3500);
    if (ev.s === 'age' && ev.msg && ev.msg.startsWith('Új')) { const bn = $('banner'); bn.textContent = AGES[g.players[0].age].name; bn.hidden = false; bn.style.animation = 'none'; void bn.offsetWidth; bn.style.animation = ''; clearTimeout(ui.bnT); ui.bnT = setTimeout(() => { bn.hidden = true; }, 3600); }
    if (ev.alert) { ui.pings.push({ x: ev.alert[0], y: ev.alert[1], t: g.time }); sfx('horn'); }
    if (ev.s && vis) { sfx(ev.s); if (ev.s === 'lightning' || ev.s === 'quake') ui.shake = 0.6; else if (ev.s === 'crash' || ev.s === 'ball') ui.shake = Math.max(ui.shake, 0.2); }
  }
  g.events.length = 0;
  if (ui.shake > 0) ui.shake -= el;
  for (const id of [...ui.sel]) if (!g.byId.has(id)) { ui.sel.delete(id); ui.lastPanel = ''; }
  const v = { cam: c, hudA: ui.hudA, hudB: ui.hudB, dt: ui.paused || g.over || !$('help').hidden ? 0 : el * ui.speed, sel: ui.sel, alpha: ui.paused ? 1 : acc / DT, time: now / 1000, shake: ui.shake, place: null, power: null, box: null };
  if (ui.mode && ui.mode.t === 'place' && (isTouch() ? (ui.mode.at || (ui.drag && ui.drag.t === 'wall')) : ui.inside)) v.place = { type: ui.mode.type, tiles: ghostTiles() };
  { const ok = $('placeOk'), at = ui.mode && ui.mode.t === 'place' && ui.mode.at; ok.hidden = !at; if (at) { const d = BLDS[ui.mode.type], q = project(at[0] + d.w / 2, at[1] + d.h / 2, 0); ok.style.left = Math.max(50, Math.min(vw() - 50, q[0])) + 'px'; ok.style.top = Math.max(ui.hudA + 24, Math.min(vh() - ui.hudB - 24, q[1] + 34)) + 'px'; } }
  if (ui.mode && ui.mode.t === 'power' && ui.inside) { const [wx, wy] = toW(ui.mx, ui.my); v.power = { key: ui.mode.key, x: wx, y: wy }; }
  if (ui.drag && ui.drag.t === 'box') v.box = { x0: ui.drag.x0, y0: ui.drag.y0, x1: ui.mx, y1: ui.my };
  render(g, v);
  musicTick();
  { const ms = ui.mission != null ? MISSIONS[ui.mission] : null; if (ms && ms.goal && !g.over && g.time >= ms.goal) g.over = { winner: 0, time: g.time }; }
  ui.saveT -= el; if (ui.saveT <= 0) { ui.saveT = 20; saveNow(); }
  ui.hudT -= el; if (ui.hudT <= 0) { ui.hudT = 0.2; refreshHud(); }
  ui.miniT -= el; if (ui.miniT <= 0) { ui.miniT = 0.25; if (g.resDirty) { g.resDirty = false; buildMiniBase(g, miniBase); } ui.pings = ui.pings.filter(p => g.time - p.t < 3); drawMinimap(g, mini, [[0, ui.hudA], [vw(), ui.hudA], [vw(), vh() - ui.hudB], [0, vh() - ui.hudB]].map(q => groundAt(q[0], q[1])), ui.pings, g.time, miniBase); }
  if (g.over && $('end').hidden) {
    const win = g.over.winner === 0; $('end').hidden = false;
    $('endTitle').textContent = win ? 'Győzelem!' : 'Vereség'; $('endTitle').className = win ? 'win' : 'lose';
    $('endText').textContent = win ? `Az ellenség citadellája elesett. ${PANTH[g.players[0].pantheon].god} büszke rád! Játékidő: ${mmss(g.over.time)}.` : `A citadellád romokban hever. Kitartottál ${mmss(g.over.time)} percig – próbáld újra erősebb falakkal!`;
    if (win && ui.mission != null) { if (ui.mission === prefs.camp) { prefs.camp = Math.min(MISSIONS.length, prefs.camp + 1); savePrefs(); } $('endText').textContent += ui.mission + 1 < MISSIONS.length ? ` Megnyílt a következő küldetés: ${MISSIONS[ui.mission + 1].name}.` : ' Végigvitted a hadjáratot!'; buildStart(); }
    try { localStorage.removeItem(SAVE); } catch (e) { /* mindegy */ }
    if (win) sfx('age'); else sfx('quake');
  }
}
buildStart(); preload();
requestAnimationFrame(frame);
