// Istenek Ostroma – rajzolás (minden grafika kódból készül, nincs külső kép)
import { TS, MW, MH, UNITS, BLDS, PANTH, POWERS } from './data.js';

export const TEAM = ['#3f83f0', '#e0453a'];
const TEAM_D = ['#2a5cb0', '#a52d25'];
const RES_COL = { food: '#d2553f', wood: '#8a5a2b', stone: '#a9a9a2', gold: '#f0c63c' };
let terr = null;

export function buildTerrain(g) {
  terr = document.createElement('canvas'); terr.width = MW * TS; terr.height = MH * TS;
  const c = terr.getContext('2d');
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = y * MW + x, t = g.tvar[i];
    if (g.water[i]) { c.fillStyle = `hsl(${203 + t % 8},52%,${36 + t % 5}%)`; c.fillRect(x * TS, y * TS, TS, TS); continue; }
    c.fillStyle = `hsl(${86 + t % 16},${34 + t % 8}%,${29 + t % 6}%)`; c.fillRect(x * TS, y * TS, TS, TS);
    c.fillStyle = 'rgba(255,255,220,.06)';
    for (let k = 0; k < 3; k++) c.fillRect(x * TS + ((t * (k + 3) * 7) % 29), y * TS + ((t * (k + 5) * 11) % 29), 2, 3);
    c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(x * TS + ((t * 13) % 27), y * TS + ((t * 17) % 27), 3, 2);
  }
  // partvonal
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (!g.water[y * MW + x]) continue;
    c.fillStyle = 'rgba(226,214,160,.75)';
    if (y > 0 && !g.water[(y - 1) * MW + x]) c.fillRect(x * TS, y * TS, TS, 5);
    if (x > 0 && !g.water[y * MW + x - 1]) c.fillRect(x * TS, y * TS, 5, TS);
    if (x < MW - 1 && !g.water[y * MW + x + 1]) c.fillRect(x * TS + TS - 5, y * TS, 5, TS);
    if (y < MH - 1 && !g.water[(y + 1) * MW + x]) c.fillRect(x * TS, y * TS + TS - 4, TS, 4);
  }
}

const circ = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); };
const line = (c, x0, y0, x1, y1, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
const ell = (c, x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 6.2832); c.fill(); };
function block(c, x, y, w, h, ht, top, front) {
  c.fillStyle = front; c.fillRect(x, y + h - ht, w, ht);
  c.fillStyle = top; c.fillRect(x, y - ht, w, h);
  c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y - ht + 0.5, w - 1, h + ht - 1);
}
function flag(c, x, y, hgt, col, time) {
  line(c, x, y, x, y - hgt, 2, '#3a2c1c');
  const wv = Math.sin(time * 4 + x) * 2;
  c.fillStyle = col; c.beginPath(); c.moveTo(x, y - hgt); c.lineTo(x + 13, y - hgt + 4 + wv); c.lineTo(x, y - hgt + 9); c.fill();
}
function hpBar(c, x, y, w, k, own) {
  c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
  c.fillStyle = k > 0.5 ? (own ? '#5ed46a' : '#f0a23a') : k > 0.25 ? '#f0c63c' : '#f0503c'; c.fillRect(x - w / 2, y, w * Math.max(0, k), 3);
}

// ---------- nyersanyagok ----------
function drawRes(c, t, x, y, v, amt) {
  const cx = x + TS / 2, by = y + TS - 3;
  if (t === 1) {
    const s = 0.85 + (v % 5) * 0.06;
    c.fillStyle = 'rgba(0,0,0,.22)'; ell(c, cx, by, 11, 5);
    c.fillStyle = '#5a3c20'; c.fillRect(cx - 2.5, by - 13, 5, 13);
    c.fillStyle = `hsl(${118 + v % 22},42%,${20 + v % 6}%)`; circ(c, cx, by - 19 * s, 13 * s);
    c.fillStyle = `hsl(${112 + v % 22},44%,${28 + v % 6}%)`; circ(c, cx - 3, by - 23 * s, 9 * s);
    c.fillStyle = 'rgba(255,255,200,.10)'; circ(c, cx - 5, by - 26 * s, 4 * s);
  } else if (t === 2 || t === 3) {
    c.fillStyle = 'rgba(0,0,0,.22)'; ell(c, cx, by, 14, 5);
    c.fillStyle = t === 2 ? '#8b8b86' : '#7c7566'; c.beginPath(); c.moveTo(x + 3, by); c.lineTo(x + 7, by - 15); c.lineTo(x + 16, by - 21); c.lineTo(x + 26, by - 13); c.lineTo(x + 29, by); c.fill();
    c.fillStyle = t === 2 ? '#b5b5ae' : '#978f7c'; c.beginPath(); c.moveTo(x + 8, by - 14); c.lineTo(x + 16, by - 20); c.lineTo(x + 19, by - 10); c.lineTo(x + 10, by - 6); c.fill();
    if (t === 3) { c.fillStyle = '#f5cf45'; for (let k = 0; k < 5; k++) circ(c, x + 7 + ((v * (k + 2)) % 18), by - 4 - ((v * (k + 3)) % 13), 2.2); c.fillStyle = '#fff3a8'; circ(c, x + 14, by - 12, 1.2); }
  } else {
    c.fillStyle = 'rgba(0,0,0,.2)'; ell(c, cx, by, 12, 4);
    c.fillStyle = '#2f6a2c'; circ(c, cx, by - 9, 11); c.fillStyle = '#3d8236'; circ(c, cx - 3, by - 12, 7);
    c.fillStyle = '#d2334a'; for (let k = 0; k < Math.min(6, 1 + (amt / 25 | 0)); k++) circ(c, cx - 8 + ((v * (k + 2)) % 16), by - 4 - ((v * (k + 5)) % 13), 2);
  }
}

// ---------- épületek ----------
function drawBld(c, g, b, time, viewer) {
  const d = BLDS[b.type], pal = PANTH[g.players[b.owner].pantheon].pal, tc = TEAM[b.owner];
  const x = b.tx * TS, y = b.ty * TS, w = b.w * TS, h = b.h * TS;
  c.save();
  if (!b.built) c.globalAlpha = 0.5 + 0.4 * b.prog;
  switch (b.type) {
    case 'pal': {
      block(c, x, y, w, h, 12, '#8d6539', '#644524');
      c.fillStyle = 'rgba(0,0,0,.22)'; for (let k = 1; k < 4; k++) { c.fillRect(x + k * 8, y - 12, 1, h); c.fillRect(x + k * 8, y + h - 12, 1, 12); }
      c.fillStyle = '#a57a48'; for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x + k * 8 + 1, y - 12); c.lineTo(x + k * 8 + 4, y - 17); c.lineTo(x + k * 8 + 7, y - 12); c.fill(); }
      break;
    }
    case 'swall': {
      block(c, x, y, w, h, 14, '#aeaca3', '#7b7972');
      c.fillStyle = '#8f8d85'; for (let k = 0; k < 2; k++) c.fillRect(x + 3 + k * 16, y - 19, 10, 6);
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x, y + h - 8, w, 1); c.fillRect(x + 10, y + h - 14, 1, 6); c.fillRect(x + 22, y + h - 8, 1, 8);
      break;
    }
    case 'gate': {
      block(c, x, y, w, h, 16, '#9a9488', '#6f6a60');
      c.fillStyle = '#2a1d10'; c.beginPath(); c.moveTo(x + 6, y + h); c.lineTo(x + 6, y + h - 9); c.arc(x + 16, y + h - 9, 10, Math.PI, 0); c.lineTo(x + 26, y + h); c.fill();
      c.fillStyle = '#5a4126'; c.fillRect(x + 15, y + h - 18, 2, 18);
      c.fillStyle = tc; c.fillRect(x + 2, y - 8, w - 4, 4);
      break;
    }
    case 'trap': {
      if (b.owner !== viewer) break;
      c.strokeStyle = 'rgba(40,30,20,.5)'; c.lineWidth = 1; c.strokeRect(x + 4.5, y + 4.5, 23, 23);
      for (let k = 0; k < 4; k++) { const px = x + 9 + (k % 2) * 13, py = y + 13 + (k >> 1) * 11; c.fillStyle = '#c9c4b4'; c.beginPath(); c.moveTo(px - 3, py); c.lineTo(px, py - 8); c.lineTo(px + 3, py); c.fill(); }
      break;
    }
    case 'farm': {
      c.fillStyle = '#6b5030'; c.fillRect(x + 2, y + 2, w - 4, h - 4);
      for (let k = 0; k < 6; k++) { c.fillStyle = b.built ? (k % 2 ? '#c2b04a' : '#8fae3e') : '#7a5c38'; c.fillRect(x + 5, y + 6 + k * 9, w - 10, 5); }
      c.strokeStyle = '#3d2c18'; c.lineWidth = 2; c.strokeRect(x + 2, y + 2, w - 4, h - 4);
      c.fillStyle = tc; c.fillRect(x + 2, y + 2, 6, 6);
      break;
    }
    case 'house': {
      block(c, x + 6, y + 8, w - 12, h - 14, 14, pal.roof, pal.trim);
      c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x + 6, y - 6, w - 12, (h - 14) / 2);
      c.fillStyle = '#3a2816'; c.fillRect(x + w / 2 - 4, y + h - 18, 8, 12);
      c.fillStyle = tc; c.fillRect(x + 10, y + h - 17, 6, 5);
      break;
    }
    case 'store': {
      block(c, x + 4, y + 6, w - 8, h - 10, 14, '#a27a48', '#73532e');
      c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 4, y - 8); c.lineTo(x + w - 4, y + h - 18); c.moveTo(x + w - 4, y - 8); c.lineTo(x + 4, y + h - 18); c.stroke();
      c.fillStyle = tc; c.fillRect(x + w / 2 - 5, y + h - 16, 10, 6);
      break;
    }
    case 'barracks': {
      block(c, x + 4, y + 6, w - 8, h - 10, 20, pal.roof, pal.stone);
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + 4, y + (h - 10) / 2 - 14, w - 8, 3);
      line(c, x + w / 2 - 14, y + 4, x + w / 2 + 14, y + 30, 3, '#e8e2d0'); line(c, x + w / 2 + 14, y + 4, x + w / 2 - 14, y + 30, 3, '#e8e2d0');
      c.fillStyle = '#3a2816'; c.fillRect(x + w / 2 - 7, y + h - 20, 14, 16);
      c.fillStyle = tc; c.fillRect(x + 12, y + h - 22, 8, 14); c.fillRect(x + w - 20, y + h - 22, 8, 14);
      break;
    }
    case 'workshop': {
      block(c, x + 4, y + 6, w - 8, h - 10, 18, '#7d5c38', '#59402a');
      c.fillStyle = 'rgba(0,0,0,.2)'; for (let k = 1; k < 5; k++) c.fillRect(x + 4, y - 12 + k * 17, w - 8, 2);
      c.strokeStyle = '#d9c9a0'; c.lineWidth = 3; c.beginPath(); c.arc(x + w / 2, y + 26, 13, 0, 6.2832); c.stroke();
      line(c, x + w / 2 - 13, y + 26, x + w / 2 + 13, y + 26, 2, '#d9c9a0'); line(c, x + w / 2, y + 13, x + w / 2, y + 39, 2, '#d9c9a0');
      c.fillStyle = tc; c.fillRect(x + w / 2 - 6, y + h - 20, 12, 8);
      break;
    }
    case 'temple': {
      const pn = g.players[b.owner].pantheon;
      if (pn === 'egypt') {
        block(c, x + 4, y + 8, w - 8, h - 12, 10, pal.stone, pal.dark);
        block(c, x + 18, y + 10, w - 36, h - 36, 22, pal.trim, pal.stone);
        block(c, x + 32, y + 12, w - 64, h - 62, 36, '#f5cf45', '#c9a23a');
      } else if (pn === 'greek') {
        block(c, x + 3, y + 10, w - 6, h - 13, 6, pal.trim, pal.dark);
        block(c, x + 10, y + 8, w - 20, h - 24, 30, pal.roof, pal.trim);
        c.fillStyle = pal.dark; for (let k = 0; k < 6; k++) c.fillRect(x + 14 + k * 13.5, y + h - 46, 4, 30);
        c.fillStyle = pal.trim; c.beginPath(); c.moveTo(x + 10, y + h - 46); c.lineTo(x + w / 2, y + h - 60); c.lineTo(x + w - 10, y + h - 46); c.fill();
      } else {
        block(c, x + 6, y + 8, w - 12, h - 14, 24, pal.roof, pal.dark);
        c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(x + 6, y - 16, w - 12, (h - 14) / 2);
        const gl = 0.6 + 0.4 * Math.sin(time * 3);
        c.globalAlpha *= gl; line(c, x + w / 2, y + h - 26, x + w / 2, y + h - 8, 3, '#7fe7ff'); line(c, x + w / 2, y + h - 24, x + w / 2 + 6, y + h - 18, 3, '#7fe7ff'); line(c, x + w / 2, y + h - 17, x + w / 2 + 6, y + h - 11, 3, '#7fe7ff'); c.globalAlpha /= gl;
      }
      flag(c, x + w - 10, y + h - 28, 22, tc, time);
      break;
    }
    case 'tower': {
      block(c, x + 8, y + 10, w - 16, h - 16, 38, pal.stone, pal.dark);
      c.fillStyle = pal.dark; for (let k = 0; k < 3; k++) c.fillRect(x + 10 + k * 17, y - 33, 9, 6);
      c.fillStyle = '#1e1810'; c.fillRect(x + w / 2 - 2, y + h - 34, 4, 10);
      flag(c, x + w / 2, y - 8, 22, tc, time);
      break;
    }
    case 'keep': {
      block(c, x + 4, y + 8, w - 8, h - 12, 26, pal.stone, pal.dark);
      c.fillStyle = pal.dark; for (let k = 0; k < 5; k++) c.fillRect(x + 8 + k * 17.5, y - 23, 9, 6);
      for (const [ox, oy] of [[2, 4], [w - 22, 4], [2, h - 26], [w - 22, h - 26]]) block(c, x + ox, y + oy, 20, 20, 40, pal.trim, pal.dark);
      block(c, x + 28, y + 28, w - 56, h - 54, 58, pal.roof, pal.stone);
      c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(x + 28, y - 30, w - 56, (h - 54) / 2);
      c.fillStyle = '#2a1d10'; c.beginPath(); c.moveTo(x + w / 2 - 8, y + h - 4); c.lineTo(x + w / 2 - 8, y + h - 14); c.arc(x + w / 2, y + h - 14, 8, Math.PI, 0); c.lineTo(x + w / 2 + 8, y + h - 4); c.fill();
      c.fillStyle = tc; c.fillRect(x + w / 2 - 5, y + h - 50, 10, 18);
      flag(c, x + w / 2, y - 22, 30, tc, time);
      break;
    }
  }
  c.restore();
}

// ---------- egységek ----------
function man(c, o) {
  const s = o.s || 1, lg = o.leg || 0;
  c.fillStyle = '#2a2018'; c.fillRect(-3 * s + lg, -5 * s, 2.4 * s, 5 * s); c.fillRect(0.8 * s - lg, -5 * s, 2.4 * s, 5 * s);
  if (o.cape) { c.fillStyle = o.cape; c.beginPath(); c.moveTo(-3 * s, -15 * s); c.lineTo(-8 * s, -3 * s); c.lineTo(-1 * s, -5 * s); c.fill(); }
  c.fillStyle = o.tunic; c.beginPath(); c.roundRect(-4.5 * s, -15.5 * s, 9 * s, 11.5 * s, 2 * s); c.fill();
  if (o.belt) { c.fillStyle = o.belt; c.fillRect(-4.5 * s, -9 * s, 9 * s, 2 * s); }
  c.fillStyle = o.skin || '#e2b58a'; circ(c, 0, -18.8 * s, 3.9 * s);
  if (o.helm) { c.fillStyle = o.helm; c.beginPath(); c.arc(0, -19.4 * s, 4.2 * s, Math.PI, 0); c.fill(); }
}
function drawUnit(c, u, x, y, time) {
  const d = UNITS[u.type], tc = TEAM[u.owner], td = TEAM_D[u.owner];
  const leg = Math.sin(u.anim * 5) * 1.6, sw = u.atkAnim > 0 ? u.atkAnim / 0.25 : 0;
  const R = (d.r || 0.28) * TS;
  c.fillStyle = tc; c.globalAlpha = 0.5; ell(c, x, y, R * 0.95, R * 0.45); c.globalAlpha = 1;
  c.save(); c.translate(x, y); c.scale(u.face, 1);
  switch (u.type) {
    case 'villager': {
      man(c, { tunic: '#b89263', belt: tc, helm: tc, leg });
      if (u.order.t === 'gather' || u.order.t === 'farm') line(c, 4, -10, 9 + Math.sin(u.anim * 4) * 2, -19 + Math.cos(u.anim * 4) * 2, 2, '#4a3520');
      if (u.carry > 0 && u.ct) { c.fillStyle = RES_COL[u.ct]; c.fillRect(-8, -15, 5, 6); }
      break;
    }
    case 'spear': man(c, { tunic: tc, helm: '#9aa0a6', leg }); c.fillStyle = '#6b4a2a'; circ(c, -3, -10, 4.5); c.fillStyle = td; circ(c, -3, -10, 2);
      c.save(); c.translate(5, -8); c.rotate(0.15 + sw * 0.9); line(c, 0, 6, 0, -20, 1.8, '#5a4126'); c.fillStyle = '#d5d9dd'; c.beginPath(); c.moveTo(-2, -19); c.lineTo(0, -25); c.lineTo(2, -19); c.fill(); c.restore(); break;
    case 'archer': man(c, { tunic: tc, helm: '#3d5a2a', leg }); c.strokeStyle = '#6b4a2a'; c.lineWidth = 2; c.beginPath(); c.arc(4, -11, 8, -1.3, 1.3); c.stroke(); line(c, 6.1, -18.7, 6.1 - sw * 3, -11, 0.8, '#e8e2d0'); line(c, 6.1 - sw * 3, -11, 6.1, -3.3, 0.8, '#e8e2d0'); break;
    case 'sword': man(c, { tunic: '#aab0b6', belt: tc, helm: '#d5d9dd', leg }); c.fillStyle = tc; c.beginPath(); c.roundRect(-8, -15, 7, 9, 2); c.fill();
      c.save(); c.translate(5, -9); c.rotate(-0.5 + sw * 1.6); line(c, 0, 0, 0, -14, 2.4, '#e9edf0'); line(c, -3, -1, 3, -1, 2, '#8a6a2a'); c.restore(); break;
    case 'musket': man(c, { tunic: tc, belt: '#f1ead2', leg }); c.fillStyle = '#17140f'; ell(c, 0, -22, 6.5, 2.2); c.fillRect(-3.5, -25, 7, 3.5);
      line(c, 0, -10, 15, -14, 2.2, '#3a2c1c'); line(c, 9, -12.5, 16, -14.3, 1.4, '#9aa0a6'); if (sw > 0.4) { c.fillStyle = 'rgba(240,240,230,.8)'; circ(c, 19, -15, 4 * sw); } break;
    case 'knight': {
      c.fillStyle = '#6b4a2e'; ell(c, 0, -10, 12, 6.5); c.fillRect(-9 + leg, -6, 2.5, 6); c.fillRect(-4 - leg, -6, 2.5, 6); c.fillRect(4 + leg, -6, 2.5, 6); c.fillRect(8 - leg, -6, 2.5, 6);
      c.fillStyle = '#5a3c24'; ell(c, 12, -17, 5, 3.5); c.fillRect(8, -16, 4, 7);
      c.fillStyle = tc; c.fillRect(-7, -14, 13, 6);
      c.save(); c.translate(-1, -9); man(c, { s: 0.85, tunic: '#aab0b6', belt: tc, helm: '#d5d9dd' }); c.restore();
      c.save(); c.translate(3, -18); c.rotate(1.2 - sw * 0.5); line(c, 0, 6, 0, -22, 2, '#e8e2d0'); c.restore();
      c.fillStyle = tc; c.beginPath(); c.moveTo(-1, -30); c.lineTo(-1, -38); c.lineTo(-7, -34); c.fill();
      break;
    }
    case 'ram': {
      c.fillStyle = '#2a2018'; circ(c, -9, -4, 4.5); circ(c, 9, -4, 4.5);
      c.fillStyle = '#4a3520'; c.fillRect(-2 + sw * 6, -13, 22, 5); c.fillStyle = '#8f9498'; c.fillRect(17 + sw * 6, -14, 5, 7);
      c.fillStyle = '#7d5c38'; c.beginPath(); c.moveTo(-15, -8); c.lineTo(-11, -22); c.lineTo(11, -22); c.lineTo(15, -8); c.fill();
      c.fillStyle = tc; c.fillRect(-11, -22, 22, 4);
      break;
    }
    case 'catapult': {
      c.fillStyle = '#2a2018'; circ(c, -9, -4, 4.5); circ(c, 9, -4, 4.5);
      c.fillStyle = '#7d5c38'; c.fillRect(-14, -10, 28, 5); c.fillStyle = tc; c.fillRect(-14, -10, 6, 5);
      line(c, -6, -8, -2, -20, 3, '#59402a');
      c.save(); c.translate(-2, -19); c.rotate(-0.9 + sw * 1.7); line(c, 0, 0, -15, 0, 2.6, '#4a3520'); c.fillStyle = '#8f8d85'; circ(c, -15, -1, 3.5); c.restore();
      break;
    }
    case 'cannon': {
      line(c, -10, -9, 14 - sw * 4, -13, 6.5, '#2d2f33'); line(c, 12 - sw * 4, -12.7, 15 - sw * 4, -13.2, 7.5, '#17181a');
      c.fillStyle = '#59402a'; circ(c, -2, -6, 6.5); c.fillStyle = '#2a2018'; circ(c, -2, -6, 2); c.fillStyle = tc; c.fillRect(-12, -13, 5, 6);
      if (sw > 0.3) { c.fillStyle = 'rgba(255,200,90,.9)'; circ(c, 20, -14, 6 * sw); }
      break;
    }
    case 'herakles': man(c, { s: 1.35, tunic: '#c9a36a', skin: '#d9a877', helm: '#b98a3a', cape: tc, belt: tc, leg });
      c.save(); c.translate(7, -12); c.rotate(-0.4 + sw * 1.7); line(c, 0, 2, 0, -15, 3, '#5a4126'); line(c, 0, -10, 0, -18, 6, '#6b4a2a'); c.restore(); break;
    case 'sigurd': man(c, { s: 1.35, tunic: '#8d949c', helm: '#d5d9dd', cape: tc, belt: tc, leg });
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-5, -29); c.lineTo(-9, -36); c.lineTo(-3, -31); c.fill(); c.beginPath(); c.moveTo(5, -29); c.lineTo(9, -36); c.lineTo(3, -31); c.fill();
      c.save(); c.translate(7, -12); c.rotate(-0.5 + sw * 1.7); line(c, 0, 0, 0, -21, 3.2, '#eef3f6'); line(c, -4, -1, 4, -1, 2.4, '#c9a23a'); c.restore(); break;
    case 'pharaoh': man(c, { s: 1.35, tunic: '#f1ead2', skin: '#b98660', helm: '#f0c63c', cape: tc, belt: tc, leg });
      c.fillStyle = '#2a5cb0'; c.fillRect(-6.5, -27, 2.5, 9); c.fillRect(4, -27, 2.5, 9);
      line(c, 8, -2, 8, -30, 2, '#c9a23a'); c.fillStyle = '#ffe680'; circ(c, 8, -32, 3.6 + sw * 2); break;
    case 'minotaur': man(c, { s: 1.5, tunic: '#5c3820', skin: '#7a4a2a', belt: tc, leg });
      c.strokeStyle = '#f1ead2'; c.lineWidth = 2.2; c.beginPath(); c.arc(-6, -33, 5, 0.2, 1.7); c.stroke(); c.beginPath(); c.arc(6, -33, 5, 1.45, 2.95); c.stroke();
      c.save(); c.translate(8, -13); c.rotate(-0.4 + sw * 1.6); line(c, 0, 3, 0, -18, 2.4, '#4a3520'); c.fillStyle = '#b9bec3'; c.beginPath(); c.arc(0, -16, 7, -1.2, 1.2); c.fill(); c.restore(); break;
    case 'cyclops': man(c, { s: 2, tunic: '#7a6a4a', skin: '#c9a27a', belt: tc, leg });
      c.fillStyle = '#fff'; circ(c, 1.5, -38, 3.2); c.fillStyle = '#1b1b1b'; circ(c, 2.5, -38, 1.5);
      c.save(); c.translate(11, -18); c.rotate(-0.4 + sw * 1.6); line(c, 0, 3, 0, -20, 4, '#5a4126'); line(c, 0, -14, 0, -24, 8, '#4a3520'); c.restore(); break;
    case 'troll': man(c, { s: 1.5, tunic: '#4a3a2a', skin: '#6f8f4a', belt: tc, leg });
      c.fillStyle = '#5c7a3c'; circ(c, 5, -27, 2.6); c.fillStyle = '#8f8d85'; circ(c, 9, -20 - sw * 8, 5); break;
    case 'jotun': man(c, { s: 2, tunic: '#4f7c9e', skin: '#a9d6ee', belt: tc, leg });
      c.fillStyle = '#f4fbff'; c.beginPath(); c.moveTo(-6, -34); c.lineTo(0, -24); c.lineTo(6, -34); c.fill();
      c.save(); c.translate(11, -18); c.rotate(-0.4 + sw * 1.6); line(c, 0, 3, 0, -20, 3.5, '#d9f3ff'); c.fillStyle = '#9fe3ff'; c.beginPath(); c.moveTo(-6, -17); c.lineTo(0, -31); c.lineTo(6, -17); c.fill(); c.restore(); break;
    case 'anubite': man(c, { s: 1.3, tunic: '#c9a23a', skin: '#1c1c22', belt: tc, leg });
      c.fillStyle = '#1c1c22'; c.beginPath(); c.moveTo(-4, -28); c.lineTo(-3, -36); c.lineTo(-0.5, -29); c.fill(); c.beginPath(); c.moveTo(4, -28); c.lineTo(3, -36); c.lineTo(0.5, -29); c.fill(); c.fillRect(2, -25.5, 7, 3);
      c.save(); c.translate(7, -10); c.rotate(0.2 + sw * 0.9); line(c, 0, 6, 0, -22, 2, '#f0c63c'); c.restore(); break;
    case 'sphinx': {
      c.fillStyle = '#d2a85a'; ell(c, -1, -10, 14, 7); c.fillRect(-11 + leg, -6, 3.5, 6); c.fillRect(6 - leg, -6, 3.5, 6); c.fillRect(10 + sw * 5, -9, 6, 3.5);
      c.fillStyle = '#e8cf8a'; c.beginPath(); c.moveTo(-8, -15); c.lineTo(-16, -27); c.lineTo(-1, -17); c.fill();
      c.fillStyle = '#2a5cb0'; c.beginPath(); c.roundRect(5, -27, 12, 13, 3); c.fill(); c.fillStyle = '#f0c63c'; c.fillRect(5, -27, 12, 3);
      c.fillStyle = '#b98660'; circ(c, 11, -20, 4); c.fillStyle = tc; c.fillRect(-6, -15, 8, 4);
      break;
    }
  }
  c.restore();
  if (u.froz > 0) { c.fillStyle = 'rgba(160,225,255,.55)'; c.beginPath(); c.roundRect(x - R, y - R * 2.6, R * 2, R * 2.8, 4); c.fill(); }
  if (u.buff > 0) { c.strokeStyle = `rgba(255,220,90,${0.5 + 0.4 * Math.sin(time * 8)})`; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, R * 1.2, R * 0.6, 0, 0, 6.2832); c.stroke(); }
  if (d.cls === 'hero') { c.strokeStyle = 'rgba(255,215,90,.9)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y, R * 1.15, R * 0.55, 0, 0, 6.2832); c.stroke(); }
}

// ---------- effektek ----------
function drawFx(c, f) {
  const k = f.t / f.life, x = f.x * TS, y = f.y * TS, r = (f.r || 1) * TS;
  switch (f.k) {
    case 'lightning': {
      c.fillStyle = `rgba(200,225,255,${0.55 * (1 - k)})`; ell(c, x, y, r * (0.6 + k * 0.6), r * (0.4 + k * 0.4));
      if (k < 0.6) { c.strokeStyle = '#fff'; c.lineWidth = 5 * (1 - k); c.shadowColor = '#8fc7ff'; c.shadowBlur = 24; c.beginPath(); let px = x, py = y; c.moveTo(px, py); for (let i = 0; i < 9; i++) { px += Math.sin(i * 12.9 + f.x) * 20; py -= 60; c.lineTo(px, py); } c.stroke(); c.shadowBlur = 0; }
      break;
    }
    case 'freeze': c.strokeStyle = `rgba(190,235,255,${1 - k})`; c.lineWidth = 6; c.beginPath(); c.ellipse(x, y, r * Math.min(1, k * 2.5), r * 0.62 * Math.min(1, k * 2.5), 0, 0, 6.2832); c.stroke();
      c.fillStyle = `rgba(210,240,255,${0.3 * (1 - k)})`; ell(c, x, y, r, r * 0.62);
      c.fillStyle = `rgba(255,255,255,${1 - k})`; for (let i = 0; i < 26; i++) circ(c, x + Math.sin(i * 7.3) * r * 0.9, y + Math.cos(i * 4.1) * r * 0.55 - 40 * (1 - k) + (i % 5) * 6, 2); break;
    case 'bless': c.fillStyle = `rgba(255,220,100,${0.35 * (1 - k)})`; ell(c, x, y, r, r * 0.62);
      c.strokeStyle = `rgba(255,235,150,${1 - k})`; c.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = i * 0.524; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.2 - k * 50); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.62 - k * 50); c.stroke(); } break;
    case 'quake': c.strokeStyle = `rgba(90,60,30,${1 - k})`; c.lineWidth = 5; for (let i = 0; i < 3; i++) { const q = Math.min(1, k * 1.6 + i * 0.2); c.beginPath(); c.ellipse(x, y, r * q, r * 0.62 * q, 0, 0, 6.2832); c.stroke(); }
      c.lineWidth = 3; for (let i = 0; i < 7; i++) { const a = i * 0.9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 0.5 + Math.sin(i * 5) * 12, y + Math.sin(a) * r * 0.3); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.62); c.stroke(); } break;
    case 'boom': c.fillStyle = `rgba(255,${170 - k * 100 | 0},60,${0.8 * (1 - k)})`; circ(c, x, y - 6, r * 0.7 * (0.4 + k)); break;
    case 'puff': c.fillStyle = `rgba(190,30,30,${0.5 * (1 - k)})`; ell(c, x, y, 10 + k * 6, 4 + k * 3); c.fillStyle = `rgba(230,230,220,${0.6 * (1 - k)})`; circ(c, x, y - 10 - k * 14, 5 + k * 6); break;
    case 'rubble': for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(${150 + i * 10},${140 + i * 8},120,${0.7 * (1 - k)})`; circ(c, x + Math.sin(i * 2.1) * r * 0.5, y + Math.cos(i * 3.3) * r * 0.4 - k * 26, 9 + k * 14); } break;
    case 'trap': c.fillStyle = `rgba(220,215,200,${1 - k})`; for (let i = 0; i < 4; i++) { const px = x - 9 + (i % 2) * 18, py = y + 6 - (i >> 1) * 10; c.beginPath(); c.moveTo(px - 4, py); c.lineTo(px, py - 18 * (1 - k * 0.5)); c.lineTo(px + 4, py); c.fill(); } break;
    case 'marker': c.strokeStyle = f.col || '#7dff8a'; c.globalAlpha = 1 - k; c.lineWidth = 2.5; c.beginPath(); c.ellipse(x, y, 16 * (1 - k * 0.6), 9 * (1 - k * 0.6), 0, 0, 6.2832); c.stroke(); c.globalAlpha = 1; break;
  }
}
function drawProj(c, p) {
  const k = Math.min(1, p.t / p.dur), dist = Math.hypot(p.tx - p.sx, p.ty - p.sy);
  const arcH = p.kind === 'rock' ? dist * 9 : p.kind === 'arrow' ? dist * 3 : p.kind === 'ball' ? dist * 1.5 : 0;
  const x = p.x * TS, y = p.y * TS - 14 - Math.sin(k * Math.PI) * arcH;
  if (p.kind === 'arrow') {
    const k2 = Math.max(0, k - 0.06), x2 = (p.sx + (p.tx - p.sx) * k2) * TS, y2 = (p.sy + (p.ty - p.sy) * k2) * TS - 14 - Math.sin(k2 * Math.PI) * arcH;
    const a = Math.atan2(y - y2, x - x2); line(c, x - Math.cos(a) * 10, y - Math.sin(a) * 10, x, y, 1.6, '#f1ead2');
  } else if (p.kind === 'rock') { c.fillStyle = '#77756e'; circ(c, x, y, 5); }
  else if (p.kind === 'ball') { c.fillStyle = 'rgba(200,200,200,.4)'; circ(c, x - (p.tx - p.sx) * 3, y + 2, 4); c.fillStyle = '#16171a'; circ(c, x, y, 4.5); }
  else if (p.kind === 'sun') { c.fillStyle = '#ffe680'; c.shadowColor = '#ffb400'; c.shadowBlur = 10; circ(c, x, y, 4); c.shadowBlur = 0; }
  else { c.fillStyle = '#fff3c4'; circ(c, x, y, 2); }
}

// ---------- fő rajzolás ----------
export function render(g, v) {
  const c = v.ctx, cam = v.cam, z = cam.z * v.dpr;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0d120c'; c.fillRect(0, 0, v.w * v.dpr, v.h * v.dpr);
  const shx = v.shake > 0 ? (Math.random() - 0.5) * v.shake * 14 : 0, shy = v.shake > 0 ? (Math.random() - 0.5) * v.shake * 14 : 0;
  c.setTransform(z, 0, 0, z, (-cam.x + shx) * z, (-cam.y + shy) * z);
  const vw = v.w / cam.z, vh = v.h / cam.z;
  const x0 = Math.max(0, Math.floor(cam.x / TS) - 1), y0 = Math.max(0, Math.floor(cam.y / TS) - 1), x1 = Math.min(MW - 1, Math.ceil((cam.x + vw) / TS) + 1), y1 = Math.min(MH - 1, Math.ceil((cam.y + vh) / TS) + 3);
  if (!terr) buildTerrain(g);
  const sx = x0 * TS, sy = y0 * TS, sw = (x1 - x0 + 1) * TS, sh = Math.min(MH * TS - sy, (y1 - y0 + 1) * TS);
  c.drawImage(terr, sx, sy, sw, sh, sx, sy, sw, sh);
  const a = v.alpha, items = [];
  // talajszint
  for (const b of g.blds) {
    if (b.tx > x1 + 1 || b.tx + b.w < x0 - 1 || b.ty > y1 + 2 || b.ty + b.h < y0 - 1) continue;
    if (b.type === 'farm' || b.type === 'trap') drawBld(c, g, b, v.time, 0); else items.push([(b.ty + b.h) * TS - 1, 1, b]);
    if (v.sel.has(b.id)) { c.strokeStyle = b.owner === 0 ? '#7dff8a' : '#ff7d6e'; c.lineWidth = 2; c.strokeRect(b.tx * TS - 1, b.ty * TS - 1, b.w * TS + 2, b.h * TS + 2); }
  }
  for (const u of g.units) {
    const ux = (u.px + (u.x - u.px) * a) * TS, uy = (u.py + (u.y - u.py) * a) * TS;
    if (ux < sx - 40 || ux > sx + sw + 40 || uy < sy - 20 || uy > sy + sh + 60) continue;
    if (v.sel.has(u.id)) { c.strokeStyle = u.owner === 0 ? '#7dff8a' : '#ff7d6e'; c.lineWidth = 2; const R = (UNITS[u.type].r || 0.28) * TS; c.beginPath(); c.ellipse(ux, uy, R * 1.25, R * 0.65, 0, 0, 6.2832); c.stroke(); }
    items.push([uy, 2, u, ux, uy]);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * MW + x; if (g.resT[i]) items.push([(y + 1) * TS - 4, 0, i, x, y]); }
  for (const f of g.fx) if (f.k !== 'lightning') drawFx(c, f);
  items.sort((p, q) => p[0] - q[0]);
  for (const it of items) {
    if (it[1] === 0) drawRes(c, g.resT[it[2]], it[3] * TS, it[4] * TS, g.tvar[it[2]], g.resA[it[2]]);
    else if (it[1] === 1) drawBld(c, g, it[2], v.time, 0);
    else drawUnit(c, it[2], it[3], it[4], v.time);
  }
  // életerő-csíkok
  for (const it of items) {
    if (it[1] === 1) { const b = it[2]; if ((b.hp < b.maxHp || v.sel.has(b.id)) && !BLDS[b.type].trap) hpBar(c, b.x * TS, b.ty * TS - (b.type === 'keep' ? 62 : b.w > 1 ? 44 : 24), b.w * 22, b.hp / b.maxHp, b.owner === 0); }
    else if (it[1] === 2) { const u = it[2]; if (u.hp < u.maxHp || v.sel.has(u.id)) { const R = (UNITS[u.type].r || 0.28); hpBar(c, it[3], it[4] - 22 - R * 46, 14 + R * 30, u.hp / u.maxHp, u.owner === 0); } }
  }
  // gyülekezőpont
  for (const id of v.sel) { const b = g.byId.get(id); if (b && b.kind === 'b' && b.owner === 0 && b.rally) { c.setLineDash([5, 5]); line(c, b.x * TS, b.y * TS, b.rally.x * TS, b.rally.y * TS, 1.5, 'rgba(255,255,255,.6)'); c.setLineDash([]); flag(c, b.rally.x * TS, b.rally.y * TS, 20, '#fff', v.time); } }
  for (const p of g.proj) drawProj(c, p);
  for (const f of g.fx) if (f.k === 'lightning') drawFx(c, f);
  // építési szellemkép
  if (v.place) {
    const d = BLDS[v.place.type];
    for (const [tx, ty, ok] of v.place.tiles) { c.fillStyle = ok ? 'rgba(110,255,130,.38)' : 'rgba(255,80,70,.42)'; c.fillRect(tx * TS, ty * TS, d.w * TS, d.h * TS); c.strokeStyle = ok ? '#7dff8a' : '#ff6a5e'; c.lineWidth = 1.5; c.strokeRect(tx * TS, ty * TS, d.w * TS, d.h * TS); }
    if (d.rng && v.place.tiles[0]) { const [tx, ty] = v.place.tiles[0]; c.strokeStyle = 'rgba(255,255,255,.45)'; c.setLineDash([6, 6]); c.beginPath(); c.arc((tx + d.w / 2) * TS, (ty + d.h / 2) * TS, d.rng * TS, 0, 6.2832); c.stroke(); c.setLineDash([]); }
  }
  if (v.power) { const r = POWERS[v.power.key].r * TS; c.fillStyle = 'rgba(255,225,120,.18)'; ell(c, v.power.x * TS, v.power.y * TS, r, r); c.strokeStyle = '#ffe680'; c.lineWidth = 2; c.beginPath(); c.arc(v.power.x * TS, v.power.y * TS, r, 0, 6.2832); c.stroke(); }
  // kijelölő keret
  c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  if (v.box) { c.fillStyle = 'rgba(125,255,138,.12)'; c.strokeStyle = '#7dff8a'; c.lineWidth = 1; const bx = Math.min(v.box.x0, v.box.x1), by = Math.min(v.box.y0, v.box.y1), bw = Math.abs(v.box.x1 - v.box.x0), bh = Math.abs(v.box.y1 - v.box.y0); c.fillRect(bx, by, bw, bh); c.strokeRect(bx + 0.5, by + 0.5, bw, bh); }
}

export function drawMinimap(g, mc, cam, vw, vh, base, pings, time) {
  const c = mc.getContext('2d'), s = mc.width / MW;
  c.drawImage(base, 0, 0);
  for (const b of g.blds) { if (b.type === 'trap' && b.owner !== 0) continue; c.fillStyle = TEAM[b.owner]; c.fillRect(b.tx * s, b.ty * s, b.w * s, b.h * s); }
  for (const u of g.units) { c.fillStyle = u.owner === 0 ? '#bfe0ff' : '#ffb3a8'; c.fillRect(u.x * s - 1, u.y * s - 1, 2.5, 2.5); }
  for (const p of pings) { const k = (time - p.t) / 3; if (k > 1) continue; c.strokeStyle = `rgba(255,70,50,${1 - k})`; c.lineWidth = 2; c.beginPath(); c.arc(p.x * s, p.y * s, 3 + ((k * 3) % 1) * 12, 0, 6.2832); c.stroke(); }
  c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect(cam.x / TS * s + 0.5, cam.y / TS * s + 0.5, vw / TS * s, vh / TS * s);
}
export function buildMiniBase(g, base) {
  const c = base.getContext('2d'), s = base.width / MW;
  const col = [null, '#234d22', '#9c9c96', '#e8c33c', '#c2405a'];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; c.fillStyle = g.water[i] ? '#2c6a96' : g.resT[i] ? col[g.resT[i]] : '#4d6b36'; c.fillRect(x * s, y * s, s + 0.5, s + 0.5); }
}
