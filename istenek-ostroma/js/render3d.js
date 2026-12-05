// Istenek Ostroma – 3D megjelenítés (three.js). Minden modell kódból, alapformákból épül.
import * as THREE from 'three';
import { M, makeChar, play, attach, stMesh, stHeight } from './models.js';
import { TS, MW, MH, UNITS, BLDS, PANTH, POWERS } from './data.js';

export const TEAM = ['#3f83f0', '#e0453a', '#9a9274'];
const TEAM_D = ['#2a5cb0', '#a52d25', '#6f694f'];
const FOV = 34, PITCH = 43 * Math.PI / 180;
const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

let R = null; // { renderer, scene, camera, ... }

// ---------- geometriaépítő: sok alapforma egy hálóba, csúcsszínekkel ----------
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _col = new THREE.Color();
const BOX = new THREE.BoxGeometry(1, 1, 1), SPH = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
SPH.computeVertexNormals();
const gcache = {};
const cylG = (rt, rb, seg) => gcache[`c${rt}|${rb}|${seg}`] || (gcache[`c${rt}|${rb}|${seg}`] = new THREE.CylinderGeometry(rt, rb, 1, seg));
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geom, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); g.applyMatrix4(_m);
    const P = g.attributes.position.array, N = g.attributes.normal.array; _col.set(color);
    for (let i = 0; i < P.length; i += 3) { this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.c.push(_col.r, _col.g, _col.b); }
    g.dispose(); return this;
  }
  // y mindig az alap magassága
  box(color, x, y, z, w, h, d, ry = 0) { return this.add(BOX, color, x, y + h / 2, z, w, h, d, 0, ry, 0); }
  cyl(color, x, y, z, rt, rb, h, seg = 8, rx = 0, rz = 0) { return this.add(cylG(rt, rb, seg), color, x, y + (rx || rz ? 0 : h / 2), z, 1, h, 1, rx, 0, rz); }
  sph(color, x, y, z, rx, ry = rx, rz = rx) { return this.add(SPH, color, x, y, z, rx, ry, rz); }
  pyr(color, x, y, z, w, h, d) { return this.add(cylG(0, 0.7071, 4), color, x, y + h / 2, z, w, h, d, 0, Math.PI / 4, 0); }
  // nyeregtető: a gerinc az X tengely mentén fut (alongZ: a Z mentén)
  roof(color, x, y, z, w, h, d, alongZ) {
    const hw = w / 2, hd = d / 2, T = alongZ
      ? [[-hw, 0, -hd], [hw, 0, -hd], [0, h, -hd], [-hw, 0, hd], [hw, 0, hd], [0, h, hd]]
      : [[-hw, 0, hd], [-hw, 0, -hd], [-hw, h, 0], [hw, 0, hd], [hw, 0, -hd], [hw, h, 0]];
    const F = alongZ ? [[1, 0, 2], [3, 4, 5], [0, 3, 5], [0, 5, 2], [4, 1, 2], [4, 2, 5]] : [[1, 0, 2], [3, 4, 5], [0, 3, 5], [0, 5, 2], [4, 1, 2], [4, 2, 5]];
    _col.set(color);
    for (const f of F) {
      const a = T[f[0]], b = T[f[1]], c = T[f[2]];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      // kifelé nézzen: a tető közepétől (0, h/3, 0) elfelé
      const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3 - h / 3, cz = (a[2] + b[2] + c[2]) / 3;
      const flip = nx * cx + ny * cy + nz * cz < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      for (const q of flip ? [a, c, b] : [a, b, c]) { this.p.push(q[0] + x, q[1] + y, q[2] + z); this.n.push(nx, ny, nz); this.c.push(_col.r, _col.g, _col.b); }
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); return g;
  }
}
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

// ---------- épületek ----------
function bldGeo(type, w, h, pal, tc, pn, built) {
  const G = new Geo(), wood = '#8d6539', woodD = '#5c4024', door = '#2a1d10';
  switch (type) {
    case 'pal':
      G.box('#7a5530', 0, 0, 0, 1, 0.8, 0.5).box('#7a5530', 0, 0, 0, 0.5, 0.8, 1);
      for (const [x, z] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33], [0, 0]]) { G.cyl(wood, x, 0, z, 0.15, 0.17, 0.95, 6); G.cyl('#a57a48', x, 0.95, z, 0, 0.15, 0.22, 6); }
      break;
    case 'swall':
      G.box('#9c9a91', 0, 0, 0, 1, 1.05, 1).box('#7f7d75', 0, 0, 0, 1.04, 0.18, 1.04).box('#b4b2a8', 0, 1.05, 0, 1.06, 0.1, 1.06);
      for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) G.box('#aeaca3', x, 1.15, z, 0.28, 0.24, 0.28);
      break;
    case 'gate':
      G.box('#9a9488', 0, 0, 0, 1, 1.35, 1).box('#b4b2a8', 0, 1.35, 0, 1.08, 0.12, 1.08);
      G.box(door, 0, 0, 0, 0.6, 0.85, 1.03).box(door, 0, 0, 0, 1.03, 0.85, 0.6).box('#6b4a2a', 0, 0, 0, 0.5, 0.75, 1.05).box('#6b4a2a', 0, 0, 0, 1.05, 0.75, 0.5);
      G.box(tc, 0, 1.0, 0, 1.05, 0.14, 1.05);
      for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) G.box('#aeaca3', x, 1.47, z, 0.26, 0.24, 0.26);
      break;
    case 'trap':
      G.box('#4a3a26', 0, 0, 0, 0.8, 0.03, 0.8);
      for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) G.cyl('#c9c4b4', x, 0, z, 0, 0.07, 0.32, 5);
      break;
    case 'farm': {
      G.box('#5d4428', 0, 0, 0, w - 0.1, 0.06, h - 0.1);
      const n = Math.round(h * 3);
      for (let k = 0; k < n; k++) G.box(built ? (k % 2 ? '#c2b04a' : '#8fae3e') : '#7a5c38', 0, 0.06, -h / 2 + 0.25 + k * (h - 0.5) / (n - 1), w - 0.4, built ? 0.16 : 0.05, 0.14);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) G.box(woodD, x * (w / 2 - 0.08), 0, z * (h / 2 - 0.08), 0.1, 0.35, 0.1);
      G.box(tc, -w / 2 + 0.08, 0.35, -h / 2 + 0.08, 0.16, 0.12, 0.16);
      break;
    }
    case 'house':
      G.box(pal.trim, 0, 0, 0, w - 0.5, 0.75, h - 0.6).box(pal.dark, 0, 0, 0, w - 0.44, 0.12, h - 0.54);
      G.roof(pal.roof, 0, 0.75, 0, w - 0.3, 0.6, h - 0.4, false);
      G.box(door, 0, 0, h / 2 - 0.3, 0.26, 0.48, 0.05).box('#3a5a7a', -0.42, 0.36, h / 2 - 0.3, 0.2, 0.2, 0.05).box(tc, 0.42, 0.3, h / 2 - 0.3, 0.2, 0.28, 0.05);
      G.box(pal.dark, w / 2 - 0.55, 0.9, -0.2, 0.18, 0.5, 0.18);
      break;
    case 'store':
      G.box('#a27a48', 0, 0, 0, w - 0.4, 0.8, h - 0.5).box(woodD, 0, 0.8, 0, w - 0.3, 0.1, h - 0.4);
      G.roof('#73532e', 0, 0.9, 0, w - 0.2, 0.35, h - 0.3, false);
      G.box(door, 0, 0, h / 2 - 0.25, 0.5, 0.55, 0.05).box(tc, 0, 0.58, h / 2 - 0.24, 0.5, 0.12, 0.05);
      G.box('#b98a52', w / 2 - 0.3, 0, h / 2 - 0.12, 0.3, 0.3, 0.3).box('#8d6539', w / 2 - 0.34, 0.3, h / 2 - 0.14, 0.22, 0.22, 0.22).cyl('#7a5530', -w / 2 + 0.32, 0, h / 2 - 0.1, 0.14, 0.14, 0.34, 8);
      break;
    case 'barracks':
      G.box(pal.stone, 0, 0, 0, w - 0.4, 1.0, h - 0.6).box(pal.dark, 0, 0, 0, w - 0.34, 0.16, h - 0.54);
      G.roof(pal.roof, 0, 1.0, 0, w - 0.2, 0.7, h - 0.4, false);
      G.box(door, 0, 0, h / 2 - 0.3, 0.5, 0.7, 0.05);
      for (const x of [-0.8, 0.8]) { G.box(tc, x, 0.3, h / 2 - 0.29, 0.28, 0.55, 0.05); G.cyl('#d5d9dd', x, 0.62, h / 2 - 0.24, 0.02, 0.02, 0.5, 5); }
      G.box(woodD, -w / 2 + 0.5, 0, h / 2 + 0.0, 0.08, 0.6, 0.08).box('#c9b28a', -w / 2 + 0.5, 0.35, h / 2, 0.3, 0.3, 0.06);
      break;
    case 'workshop':
      G.box('#7d5c38', 0, 0, 0, w - 0.4, 0.95, h - 0.6).box(woodD, 0, 0, 0, w - 0.34, 0.14, h - 0.54);
      G.roof('#59402a', 0, 0.95, 0, w - 0.2, 0.6, h - 0.4, false);
      G.box(door, -0.5, 0, h / 2 - 0.3, 0.7, 0.75, 0.05).box(tc, 0.6, 0.35, h / 2 - 0.29, 0.4, 0.3, 0.05);
      G.add(new THREE.TorusGeometry(0.34, 0.05, 5, 12), '#d9c9a0', w / 2 - 0.55, 0.36, h / 2 - 0.1, 1, 1, 1).box('#d9c9a0', w / 2 - 0.55, 0.33, h / 2 - 0.1, 0.66, 0.05, 0.04).box('#d9c9a0', w / 2 - 0.55, 0.03, h / 2 - 0.1, 0.05, 0.66, 0.04);
      G.cyl('#4a3520', -w / 2 + 0.5, 0.2, -h / 2 + 0.1, 0.1, 0.1, 1.2, 7, 0, Math.PI / 2);
      break;
    case 'temple':
      if (pn === 'egypt') {
        G.box(pal.stone, 0, 0, 0, w - 0.3, 0.45, h - 0.3).box(pal.trim, 0, 0.45, 0, w - 1.0, 0.45, h - 1.0).box(pal.stone, 0, 0.9, 0, w - 1.7, 0.45, h - 1.7);
        G.pyr('#f5cf45', 0, 1.35, 0, 0.9, 0.7, 0.9);
        for (const x of [-0.45, 0.45]) G.cyl(pal.trim, x, 0, h / 2 - 0.05, 0.07, 0.11, 1.3, 4).pyr('#f5cf45', x, 1.3, h / 2 - 0.05, 0.16, 0.2, 0.16);
        G.box(door, 0, 0, h / 2 - 0.15, 0.5, 0.4, 0.05);
      } else if (pn === 'greek') {
        G.box(pal.dark, 0, 0, 0, w - 0.2, 0.14, h - 0.2).box(pal.trim, 0, 0.14, 0, w - 0.45, 0.14, h - 0.45);
        G.box(pal.stone, 0, 0.28, 0, w - 1.3, 1.1, h - 1.3);
        const nx = 5; for (let k = 0; k < nx; k++) { const x = -(w - 0.9) / 2 + k * (w - 0.9) / (nx - 1); for (const z of [-(h - 0.9) / 2, (h - 0.9) / 2]) G.cyl(pal.trim, x, 0.28, z, 0.09, 0.11, 1.1, 8); }
        for (let k = 1; k < 4; k++) { const z = -(h - 0.9) / 2 + k * (h - 0.9) / 4; for (const x of [-(w - 0.9) / 2, (w - 0.9) / 2]) G.cyl(pal.trim, x, 0.28, z, 0.09, 0.11, 1.1, 8); }
        G.box(pal.trim, 0, 1.38, 0, w - 0.5, 0.14, h - 0.5).roof(pal.roof, 0, 1.52, 0, w - 0.4, 0.5, h - 0.4, true);
        G.sph('#f0c63c', 0, 2.1, h / 2 - 0.25, 0.1);
      } else {
        G.box(pal.stone, 0, 0, 0, w - 0.6, 0.8, h - 0.4).box(pal.dark, 0, 0, 0, w - 0.5, 0.15, h - 0.3);
        G.roof(pal.roof, 0, 0.8, 0, w - 0.3, 1.2, h - 0.2, true).roof(pal.dark, 0, 0.8, h / 2 - 0.2, w - 0.9, 0.9, 0.5, true);
        G.box(door, 0, 0, h / 2 - 0.2, 0.5, 0.65, 0.05).box('#7fe7ff', 0, 0.95, h / 2 + 0.06, 0.08, 0.5, 0.04).box('#7fe7ff', 0.12, 1.2, h / 2 + 0.06, 0.2, 0.07, 0.04).box('#7fe7ff', 0.12, 1.02, h / 2 + 0.06, 0.2, 0.07, 0.04);
        for (const z of [-h / 2 + 0.2, h / 2 - 0.1]) G.box(pal.trim, -0.1, 1.9, z, 0.07, 0.45, 0.07, 0.5).box(pal.trim, 0.1, 1.9, z, 0.07, 0.45, 0.07, -0.5);
      }
      break;
    case 'tower':
      G.box(pal.dark, 0, 0, 0, w - 0.7, 0.25, h - 0.7).box(pal.stone, 0, 0.25, 0, w - 0.9, 1.75, h - 0.9).box(pal.dark, 0, 2.0, 0, w - 0.6, 0.18, h - 0.6);
      { const e = (w - 0.6) / 2 - 0.12; for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e], [0, -e], [0, e], [-e, 0], [e, 0]]) G.box(pal.stone, x, 2.18, z, 0.22, 0.24, 0.22); }
      G.box('#1e1810', 0, 1.2, (h - 0.9) / 2, 0.1, 0.4, 0.04).box('#1e1810', (w - 0.9) / 2, 1.2, 0, 0.04, 0.4, 0.1).box('#1e1810', -(w - 0.9) / 2, 1.2, 0, 0.04, 0.4, 0.1).box(door, 0, 0, (h - 0.9) / 2, 0.3, 0.5, 0.05);
      G.box(tc, 0, 1.75, 0, w - 0.86, 0.12, h - 0.86);
      break;
    case 'keep': {
      G.box(pal.dark, 0, 0, 0, w - 0.3, 0.3, h - 0.3).box(pal.stone, 0, 0.3, 0, w - 0.5, 1.2, h - 0.5).box(pal.dark, 0, 1.5, 0, w - 0.4, 0.12, h - 0.4);
      const e = (w - 0.5) / 2;
      for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) { G.box(pal.stone, k * 0.36, 1.62, s * (e - 0.06), 0.2, 0.2, 0.16); G.box(pal.stone, s * (e - 0.06), 1.62, k * 0.36, 0.16, 0.2, 0.2); }
      for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e]]) { G.cyl(pal.trim, x, 0, z, 0.36, 0.4, 2.2, 10).cyl(pal.dark, x, 2.2, z, 0.42, 0.36, 0.14, 10).cyl(pal.roof, x, 2.34, z, 0, 0.44, 0.6, 10); }
      G.box(pal.trim, 0, 1.5, 0, 1.3, 1.5, 1.3).box(pal.dark, 0, 3.0, 0, 1.42, 0.12, 1.42).pyr(pal.roof, 0, 3.12, 0, 1.5, 0.9, 1.5);
      G.box(door, 0, 0, e, 0.6, 0.85, 0.06).box('#6b4a2a', 0, 0, e, 0.48, 0.75, 0.08).box(tc, 0, 0.95, e, 0.36, 0.5, 0.06).box(tc, 0, 2.0, 0.66, 0.3, 0.7, 0.04);
      for (const x of [-0.35, 0.35]) G.box('#1e1810', x, 2.2, 0.66, 0.1, 0.35, 0.03);
      break;
    }
  }
  return G.build();
}
const FLAG_AT = { keep: 4.0, tower: 2.4, temple: 2.3 };

// ---------- egységek (előre = +X) ----------
function man(G, o) {
  const s = o.s || 1, y0 = o.y || 0, x0 = o.x || 0, skin = o.skin || '#e2b58a';
  for (const z of [-0.075, 0.075]) G.box('#2a2018', x0, y0, z * s, 0.1 * s, 0.3 * s, 0.1 * s);
  G.box(o.tunic, x0, y0 + 0.26 * s, 0, 0.2 * s, 0.38 * s, 0.32 * s);
  if (o.belt) G.box(o.belt, x0, y0 + 0.3 * s, 0, 0.215 * s, 0.07 * s, 0.335 * s);
  for (const z of [-0.2, 0.2]) G.box(o.sleeve || skin, x0, y0 + 0.36 * s, z * s, 0.09 * s, 0.26 * s, 0.08 * s);
  G.sph(skin, x0, y0 + 0.75 * s, 0, 0.125 * s);
  if (o.helm) G.cyl(o.helm, x0 - 0.01 * s, y0 + 0.77 * s, 0, 0.09 * s, 0.14 * s, 0.13 * s, 8);
  if (o.cape) G.box(o.cape, x0 - 0.125 * s, y0 + 0.14 * s, 0, 0.03 * s, 0.5 * s, 0.3 * s);
  return G;
}
// visszaad: { body, arm, armAt:[x,y,z], h } – az arm a váll körül leng
function unitGeo(type, tc, td, bare) {
  const d = UNITS[type], B = new Geo(), A = new Geo(), r = d.r || 0.28;
  let at = [0.04, 0.55, 0.21], h = 0.95, hasArm = true;
  if (!d.wild) B.cyl(d.cls === 'hero' ? '#f0c63c' : td, 0, 0.005, 0, r * 1.02, r * 1.02, 0.02, 14).cyl(tc, 0, 0.015, 0, r * 0.85, r * 0.85, 0.02, 14);
  const metal = '#d5d9dd', wood = '#5a4126';
  if (bare) {
    if (type === 'knight') {
      B.box('#6b4a2e', 0, 0.34, 0, 0.74, 0.3, 0.28).box('#7a5636', 0.02, 0.6, 0, 0.5, 0.06, 0.3);
      for (const [x, z] of [[-0.26, -0.1], [-0.26, 0.1], [0.26, -0.1], [0.26, 0.1]]) B.box('#5a3c24', x, 0, z, 0.08, 0.36, 0.08);
      B.box('#6b4a2e', 0.4, 0.5, 0, 0.14, 0.36, 0.16).box('#5a3c24', 0.52, 0.76, 0, 0.26, 0.14, 0.14).box('#2a2018', 0.42, 0.86, 0, 0.1, 0.1, 0.03).box('#2a2018', -0.4, 0.28, 0, 0.05, 0.32, 0.06).box(tc, 0, 0.4, 0, 0.44, 0.26, 0.31);
    }
    return { body: B.build(), arm: null, at, h: type === 'knight' ? 1.5 : 1.0 };
  }
  switch (type) {
    case 'villager': man(B, { tunic: '#b89263', belt: tc, helm: '#d9c27a' }); B.cyl('#d9c27a', 0, 0.8, 0, 0.2, 0.2, 0.02, 10);
      A.cyl(wood, 0.18, -0.02, 0, 0.018, 0.018, 0.42, 5, 0, -1.1).box('#9aa0a6', 0.36, 0.06, 0, 0.05, 0.14, 0.03); break;
    case 'spear': man(B, { tunic: tc, helm: '#b98a3a', sleeve: tc }); B.cyl('#b98a3a', 0.08, 0.42, -0.24, 0.2, 0.2, 0.04, 12, Math.PI / 2).cyl(td, 0.08, 0.42, -0.265, 0.09, 0.09, 0.02, 10, Math.PI / 2).box(tc, -0.02, 0.88, 0, 0.2, 0.1, 0.03);
      A.cyl(wood, 0.1, 0.1, 0, 0.016, 0.016, 1.15, 5).cyl(metal, 0.1, 0.72, 0, 0, 0.035, 0.14, 5); break;
    case 'archer': man(B, { tunic: tc, helm: '#3d5a2a', sleeve: '#3d5a2a' }); B.box('#6b4a2a', -0.13, 0.3, 0.05, 0.06, 0.34, 0.08);
      A.add(new THREE.TorusGeometry(0.26, 0.016, 4, 10, 2.4), '#6b4a2a', 0.16, 0, 0, 1, 1, 1, 0, 0, -1.2).cyl('#e8e2d0', 0.1, 0, 0, 0.005, 0.005, 0.46, 3); break;
    case 'sword': man(B, { tunic: '#aab0b6', belt: tc, helm: metal, sleeve: '#8d949c' }); B.box(tc, 0.06, 0.28, -0.25, 0.04, 0.36, 0.26).box('#f0c63c', 0.085, 0.42, -0.25, 0.01, 0.08, 0.08);
      A.box('#e9edf0', 0.16, 0.02, 0, 0.035, 0.5, 0.015).box('#8a6a2a', 0.16, 0, 0, 0.14, 0.03, 0.04); break;
    case 'musket': man(B, { tunic: tc, belt: '#f1ead2', sleeve: tc }); B.cyl('#17140f', 0, 0.84, 0, 0.19, 0.19, 0.02, 10).cyl('#17140f', 0, 0.86, 0, 0.1, 0.11, 0.09, 8);
      A.cyl('#3a2c1c', 0.22, 0.0, 0, 0.025, 0.03, 0.62, 5, 0, -Math.PI / 2).cyl('#9aa0a6', 0.5, 0.01, 0, 0.012, 0.012, 0.2, 4, 0, -Math.PI / 2); break;
    case 'knight': {
      B.box('#6b4a2e', 0, 0.34, 0, 0.72, 0.3, 0.28);
      for (const [x, z] of [[-0.26, -0.1], [-0.26, 0.1], [0.26, -0.1], [0.26, 0.1]]) B.box('#5a3c24', x, 0, z, 0.08, 0.36, 0.08);
      B.box('#6b4a2e', 0.38, 0.5, 0, 0.14, 0.34, 0.16, 0).box('#5a3c24', 0.5, 0.74, 0, 0.26, 0.14, 0.14).box('#2a2018', -0.4, 0.3, 0, 0.05, 0.3, 0.06);
      B.box(tc, 0, 0.42, 0, 0.42, 0.24, 0.3);
      man(B, { y: 0.4, tunic: '#aab0b6', belt: tc, helm: metal, sleeve: '#8d949c', s: 0.9 }); B.cyl(tc, 0, 1.2, 0, 0, 0.04, 0.16, 5);
      A.cyl('#e8e2d0', 0.3, 0, 0, 0.018, 0.022, 1.2, 5, 0, -Math.PI / 2 + 0.25).box(tc, 0.0, 0.14, 0, 0.16, 0.1, 0.01); at = [0.05, 0.95, 0.2]; h = 1.45; break;
    }
    case 'ram':
      for (const [x, z] of [[-0.3, -0.26], [-0.3, 0.26], [0.3, -0.26], [0.3, 0.26]]) B.cyl('#2a2018', x, 0.14, z, 0.14, 0.14, 0.07, 10, Math.PI / 2);
      B.box('#59402a', 0, 0.16, 0, 0.9, 0.08, 0.46).roof('#7d5c38', 0, 0.55, 0, 0.95, 0.35, 0.62, false).box(tc, 0, 0.5, 0, 0.97, 0.06, 0.64);
      for (const [x, z] of [[-0.4, -0.26], [-0.4, 0.26], [0.4, -0.26], [0.4, 0.26]]) B.box('#4a3520', x, 0.2, z, 0.06, 0.36, 0.06);
      A.cyl('#4a3520', 0.1, 0, 0, 0.09, 0.09, 1.0, 8, 0, -Math.PI / 2).cyl('#8f9498', 0.64, 0, 0, 0.12, 0.1, 0.14, 8, 0, -Math.PI / 2); at = [0, 0.36, 0]; h = 1.0; break;
    case 'catapult':
      for (const [x, z] of [[-0.28, -0.26], [-0.28, 0.26], [0.28, -0.26], [0.28, 0.26]]) B.cyl('#2a2018', x, 0.14, z, 0.14, 0.14, 0.07, 10, Math.PI / 2);
      B.box('#7d5c38', 0, 0.16, 0, 0.9, 0.1, 0.4).box(tc, -0.4, 0.26, 0, 0.12, 0.05, 0.4);
      for (const z of [-0.18, 0.18]) B.box('#59402a', 0.05, 0.26, z, 0.07, 0.5, 0.05);
      B.box('#59402a', 0.05, 0.72, 0, 0.07, 0.06, 0.42);
      A.box('#4a3520', -0.32, 0, 0, 0.75, 0.05, 0.06).box('#3a2c1c', -0.68, 0, 0, 0.14, 0.05, 0.14).sph('#8f8d85', -0.68, 0.11, 0, 0.08); at = [0.05, 0.6, 0]; h = 1.0; break;
    case 'mammoth':
      B.sph('#6b4a32', 0, 0.95, 0, 0.74, 0.5, 0.44).sph('#5a3d28', 0.22, 1.32, 0, 0.42, 0.3, 0.36).sph('#5a3d28', -0.5, 0.95, 0, 0.3, 0.36, 0.34).cyl('#3a281a', -0.82, 0.75, 0, 0.02, 0.04, 0.4, 5, 0, 0.5);
      for (const [x, z] of [[-0.42, -0.24], [-0.42, 0.24], [0.4, -0.24], [0.4, 0.24]]) B.cyl('#5a3d28', x, 0, z, 0.13, 0.16, 0.72, 7).cyl('#d8cdb4', x, 0, z, 0.165, 0.165, 0.06, 7);
      A.sph('#6b4a32', 0.1, 0.1, 0, 0.36, 0.38, 0.33).cyl('#5a3d28', 0.4, -0.78, 0, 0.1, 0.06, 0.8, 6).sph('#3a281a', 0.33, 0.2, 0.2, 0.035).sph('#3a281a', 0.33, 0.2, -0.2, 0.035);
      for (const z of [-0.2, 0.2]) A.cyl('#f1ead2', 0.5, -0.28, z, 0.02, 0.075, 0.7, 6, 0, -1.15).sph('#5a3d28', -0.06, 0.14, z * 1.7, 0.08, 0.26, 0.2);
      at = [0.72, 1.05, 0]; h = 1.8; break;
    case 'deer':
      B.sph('#b07a48', 0, 0.56, 0, 0.36, 0.19, 0.16).sph('#f1e6d0', -0.34, 0.62, 0, 0.06).cyl('#b07a48', 0.32, 0.8, 0, 0.07, 0.09, 0.38, 6, 0, -0.5).sph('#b07a48', 0.44, 1.0, 0, 0.13, 0.09, 0.08).sph('#2a2018', 0.56, 0.98, 0, 0.03);
      for (const [x, z] of [[-0.22, -0.08], [-0.22, 0.08], [0.2, -0.08], [0.2, 0.08]]) B.cyl('#8d5f36', x, 0, z, 0.03, 0.04, 0.44, 5);
      for (const z of [-0.06, 0.06]) B.cyl('#e8dcc0', 0.4, 1.18, z * 1.6, 0.012, 0.02, 0.3, 4, z * 5, -0.3).cyl('#e8dcc0', 0.32, 1.24, z * 2.4, 0.01, 0.014, 0.16, 4, z * 9, 0.6);
      hasArm = false; h = 1.25; break;
    case 'boar':
      B.sph('#5a4334', 0, 0.4, 0, 0.4, 0.25, 0.22).sph('#4a362a', 0.38, 0.38, 0, 0.19, 0.18, 0.17).box('#3a2a20', 0.56, 0.3, 0, 0.1, 0.1, 0.12).sph('#3a2a20', -0.05, 0.62, 0, 0.3, 0.06, 0.05);
      for (const z of [-0.08, 0.08]) B.cyl('#f1ead2', 0.56, 0.42, z, 0, 0.022, 0.12, 4);
      for (const [x, z] of [[-0.24, -0.12], [-0.24, 0.12], [0.22, -0.12], [0.22, 0.12]]) B.cyl('#3a2a20', x, 0, z, 0.045, 0.05, 0.26, 5);
      hasArm = false; h = 0.8; break;
    case 'wolf':
      B.sph('#7c7f86', 0, 0.42, 0, 0.36, 0.16, 0.14).sph('#8b8e95', 0.38, 0.54, 0, 0.14, 0.12, 0.1).box('#5d6067', 0.52, 0.47, 0, 0.14, 0.06, 0.07).sph('#17181a', 0.6, 0.52, 0, 0.025).cyl('#6c6f76', -0.42, 0.42, 0, 0.02, 0.05, 0.34, 5, 0, 1.1);
      for (const z of [-0.06, 0.06]) B.cyl('#5d6067', 0.36, 0.62, z, 0, 0.035, 0.1, 4);
      for (const [x, z] of [[-0.22, -0.08], [-0.22, 0.08], [0.2, -0.08], [0.2, 0.08]]) B.cyl('#5d6067', x, 0, z, 0.03, 0.035, 0.32, 5);
      hasArm = false; h = 0.85; break;
    case 'stower':
      for (const [x, z] of [[-0.32, -0.36], [-0.32, 0.36], [0.32, -0.36], [0.32, 0.36]]) B.cyl('#2a2018', x, 0.16, z, 0.16, 0.16, 0.08, 10, Math.PI / 2);
      B.box('#59402a', 0, 0.18, 0, 0.92, 0.1, 0.7).box('#7d5c38', 0, 0.28, 0, 0.66, 1.12, 0.58).box('#59402a', 0, 1.4, 0, 0.84, 0.08, 0.74).box(tc, 0, 0.92, 0, 0.69, 0.14, 0.61).box('#2a1d10', 0.34, 0.5, 0, 0.02, 0.3, 0.2);
      for (const [x, z] of [[-0.36, -0.31], [-0.36, 0.31], [0.36, -0.31], [0.36, 0.31]]) B.box('#7d5c38', x, 1.48, z, 0.1, 0.34, 0.1);
      B.roof('#4a3520', 0, 1.82, 0, 0.96, 0.26, 0.86, false).cyl(tc, 0, 2.08, 0, 0, 0.05, 0.2, 5);
      A.box('#6b4a2e', 0.26, 0, 0, 0.5, 0.04, 0.4); at = [0.38, 1.42, 0]; h = 2.2; break;
    case 'cannon':
      for (const z of [-0.24, 0.24]) B.cyl('#59402a', 0, 0.2, z, 0.2, 0.2, 0.06, 12, Math.PI / 2).cyl('#2a2018', 0, 0.2, z * 1.14, 0.06, 0.06, 0.04, 6, Math.PI / 2);
      B.box('#4a3520', -0.2, 0.1, 0, 0.6, 0.08, 0.2).box(tc, -0.4, 0.18, 0, 0.14, 0.1, 0.2);
      A.cyl('#2d2f33', 0.12, 0, 0, 0.07, 0.1, 0.8, 10, 0, -Math.PI / 2).cyl('#17181a', 0.5, 0, 0, 0.09, 0.09, 0.06, 10, 0, -Math.PI / 2); at = [0, 0.32, 0]; h = 0.8; break;
    case 'herakles': man(B, { s: 1.35, tunic: '#c9a36a', skin: '#d9a877', helm: '#b98a3a', cape: tc, belt: tc }); B.sph('#b98a3a', -0.04, 1.09, 0, 0.19, 0.12, 0.19);
      A.cyl(wood, 0.2, 0, 0, 0.03, 0.03, 0.5, 5).cyl('#6b4a2a', 0.2, 0.42, 0, 0.1, 0.05, 0.36, 7); at = [0.05, 0.74, 0.28]; h = 1.3; break;
    case 'sigurd': man(B, { s: 1.35, tunic: '#8d949c', helm: metal, cape: tc, belt: tc, sleeve: '#6f767e' });
      for (const z of [-0.14, 0.14]) B.cyl('#fff', 0, 1.14, z, 0, 0.035, 0.22, 5);
      A.box('#eef3f6', 0.2, 0.02, 0, 0.045, 0.75, 0.018).box('#c9a23a', 0.2, 0, 0, 0.2, 0.04, 0.05); at = [0.05, 0.74, 0.28]; h = 1.35; break;
    case 'pharaoh': man(B, { s: 1.35, tunic: '#f1ead2', skin: '#b98660', helm: '#f0c63c', cape: tc, belt: tc }); B.box('#2a5cb0', -0.03, 0.8, 0, 0.16, 0.34, 0.38).box('#f0c63c', -0.03, 1.1, 0, 0.17, 0.05, 0.39);
      A.cyl('#c9a23a', 0.14, -0.5, 0, 0.02, 0.02, 1.2, 5).sph('#ffe680', 0.14, 0.78, 0, 0.1); at = [0.05, 0.74, 0.28]; h = 1.4; break;
    case 'minotaur': man(B, { s: 1.5, tunic: '#5c3820', skin: '#7a4a2a', belt: tc }); B.box('#6a3e22', 0.12, 1.02, 0, 0.2, 0.16, 0.18).sph('#5c3820', -0.02, 0.86, 0, 0.3, 0.2, 0.3);
      for (const z of [-1, 1]) B.cyl('#f1ead2', 0.02, 1.2, z * 0.2, 0, 0.05, 0.26, 5, z * 0.7);
      A.cyl('#4a3520', 0.2, 0, 0, 0.025, 0.025, 0.7, 5).box('#b9bec3', 0.2, 0.5, 0, 0.3, 0.2, 0.03); at = [0.05, 0.82, 0.32]; h = 1.5; break;
    case 'cyclops': man(B, { s: 2, tunic: '#7a6a4a', skin: '#c9a27a', belt: tc }); B.sph('#fff', 0.22, 1.52, 0, 0.09).sph('#1b1b1b', 0.29, 1.52, 0, 0.045);
      A.cyl('#5a4126', 0.24, 0, 0, 0.04, 0.04, 0.6, 6).cyl('#4a3520', 0.24, 0.5, 0, 0.14, 0.07, 0.5, 7); at = [0.05, 1.1, 0.42]; h = 1.95; break;
    case 'troll': man(B, { s: 1.5, tunic: '#4a3a2a', skin: '#6f8f4a', belt: tc }); B.sph('#5c7a3c', 0.18, 1.1, 0, 0.07).sph('#6f8f4a', -0.06, 0.84, 0, 0.26, 0.2, 0.3);
      A.sph('#8f8d85', 0.22, 0.2, 0, 0.14); at = [0.05, 0.82, 0.32]; h = 1.45; break;
    case 'jotun': man(B, { s: 2, tunic: '#4f7c9e', skin: '#a9d6ee', belt: tc }); B.cyl('#f4fbff', 0.2, 1.3, 0, 0.1, 0, 0.3, 5);
      for (const z of [-0.15, 0, 0.15]) B.cyl('#d9f3ff', -0.04, 1.7, z, 0, 0.06, 0.24, 5);
      A.cyl('#d9f3ff', 0.24, 0, 0, 0.035, 0.035, 0.7, 5).cyl('#9fe3ff', 0.24, 0.5, 0, 0, 0.16, 0.5, 5); at = [0.05, 1.1, 0.42]; h = 2.0; break;
    case 'anubite': man(B, { s: 1.3, tunic: '#c9a23a', skin: '#1c1c22', belt: tc }); B.box('#1c1c22', 0.17, 0.94, 0, 0.2, 0.09, 0.1);
      for (const z of [-0.09, 0.09]) B.cyl('#1c1c22', -0.02, 1.1, z, 0, 0.045, 0.2, 4);
      A.cyl('#f0c63c', 0.14, 0.05, 0, 0.018, 0.018, 1.2, 5).cyl('#f0c63c', 0.14, 0.7, 0, 0, 0.05, 0.16, 4); at = [0.05, 0.7, 0.27]; h = 1.35; break;
    case 'sphinx':
      B.box('#d2a85a', -0.05, 0.3, 0, 0.9, 0.36, 0.42);
      for (const [x, z] of [[-0.38, -0.16], [-0.38, 0.16], [0.3, -0.16], [0.3, 0.16]]) B.box('#b98f48', x, 0, z, 0.14, 0.32, 0.12);
      B.box('#2a5cb0', 0.42, 0.56, 0, 0.26, 0.5, 0.44).box('#f0c63c', 0.42, 1.06, 0, 0.27, 0.06, 0.45).sph('#b98660', 0.5, 0.86, 0, 0.15).box(tc, -0.05, 0.66, 0, 0.5, 0.04, 0.44);
      for (const z of [-1, 1]) B.box('#e8cf8a', -0.2, 0.62, z * 0.36, 0.5, 0.04, 0.4, 0);
      B.cyl('#b98f48', -0.6, 0.46, 0, 0.03, 0.03, 0.4, 4, 0, 0.9);
      hasArm = false; h = 1.3; break;
  }
  return { body: B.build(), arm: hasArm ? A.build() : null, at, h };
}

// ---------- kész modellek hozzárendelése ----------
const BLUE = t => (t ? 'red' : 'blue');
function bldModel(b, age) {
  switch (b.type) {
    case 'keep': return ['castle', 3.0 + age * 0.12];
    case 'house': return [age >= 2 ? 'home_B' : 'home_A', age >= 2 ? 1.75 : 1.6];
    case 'store': return ['market', 1.95];
    case 'barracks': return ['barracks', 2.7];
    case 'workshop': return ['lumbermill', 2.5];
    case 'smith': return ['blacksmith', 1.9];
    case 'tower': return [age >= 3 ? 'tower_catapult' : age >= 2 ? 'tower_B' : 'tower_A', age >= 3 ? 1.8 : age >= 2 ? 1.7 : 1.45];
    case 'mill': return ['windmill', 1.95];
    case 'tavern': return ['tavern', 1.9];
  }
  return null;
}
const UDEF = {
  villager: { m: 'rogue', s: 0.37, atk: 'Interact' },
  club: { m: 'barbarian', s: 0.38, show: ['1H_Axe'], tint: '#d9b98f', atk: '1H_Melee_Attack_Chop' },
  sling: { m: 'rogue', s: 0.36, show: [], tint: '#c9b08a', atk: 'Throw' },
  spear: { m: 'knight', s: 0.39, show: ['Knight_Helmet', 'Round_Shield'], team: ['Round_Shield'], atk: '1H_Melee_Attack_Stab', spear: 1 },
  archer: { m: 'rogue_hooded', s: 0.38, show: ['2H_Crossbow', 'Rogue_Cape'], team: ['Rogue_Cape'], atk: '2H_Ranged_Shoot' },
  sword: { m: 'knight', s: 0.41, show: ['Knight_Helmet', '1H_Sword', 'Rectangle_Shield', 'Knight_Cape'], team: ['Knight_Cape', 'Rectangle_Shield'], atk: '1H_Melee_Attack_Chop' },
  musket: { m: 'rogue', s: 0.4, show: ['2H_Crossbow', 'Rogue_Cape'], team: ['Rogue_Cape'], tint: '#8f8f9c', atk: '2H_Ranged_Shoot' },
  knight: { m: 'knight', s: 0.37, show: ['Knight_Helmet', '2H_Sword', 'Knight_Cape'], team: ['Knight_Cape'], atk: '2H_Melee_Attack_Chop', y: 0.42, ride: 1 },
  herakles: { m: 'barbarian', s: 0.56, show: ['2H_Axe', 'Barbarian_Cape'], team: ['Barbarian_Cape'], atk: '2H_Melee_Attack_Chop' },
  sigurd: { m: 'knight', s: 0.56, show: ['Knight_Helmet', '2H_Sword', 'Knight_Cape'], team: ['Knight_Cape'], tint: '#fff2c4', atk: '2H_Melee_Attack_Chop' },
  pharaoh: { m: 'mage', s: 0.55, show: ['2H_Staff', 'Mage_Hat', 'Mage_Cape'], team: ['Mage_Cape'], tint: '#ffe9a8', atk: 'Spellcast_Shoot' },
  minotaur: { m: 'barbarian', s: 0.64, orn: 'minotaur', show: ['1H_Axe'], tint: '#b0764a', atk: '1H_Melee_Attack_Chop' },
  cyclops: { m: 'barbarian', s: 0.88, orn: 'cyclops', show: ['2H_Axe'], tint: '#e8c79a', atk: '2H_Melee_Attack_Chop' },
  troll: { m: 'barbarian', s: 0.64, orn: 'troll', show: [], tint: '#7fbf5a', atk: 'Throw' },
  jotun: { m: 'barbarian', s: 0.88, orn: 'jotun', show: ['2H_Axe'], tint: '#9fd4ff', atk: '2H_Melee_Attack_Chop' },
  anubite: { m: 'skeleton', s: 0.56, orn: 'anubite', show: ['Skeleton_Warrior_Helmet', 'Skeleton_Warrior_Cloak'], team: ['Skeleton_Warrior_Cloak'], tint: '#d9b860', atk: '1H_Melee_Attack_Stab', spear: 1 },
};
// szörnyek díszei a fejcsontra: szarv, egy szem, agyar, jégkorona, sakálfül
const ORN = {
  minotaur: [['c', '#efe6cf', 0.5, 0.95, 0.05, 0.13, 0.75, 0, -0.95], ['c', '#efe6cf', -0.5, 0.95, 0.05, 0.13, 0.75, 0, 0.95], ['s', '#5a3a26', 0, 0.38, 0.52, 0.26, 0.2, 0.22]],
  cyclops: [['s', '#f6f2e6', 0, 0.6, 0.5, 0.3, 0.3, 0.16], ['s', '#20242c', 0, 0.6, 0.62, 0.13, 0.13, 0.08], ['c', '#d8c9a8', 0, 1.2, 0, 0.12, 0.4, 0, 0]],
  troll: [['c', '#f2ead0', 0.2, 0.36, 0.5, 0.06, 0.32, 0, 0], ['c', '#f2ead0', -0.2, 0.36, 0.5, 0.06, 0.32, 0, 0], ['c', '#6fae4e', 0.62, 0.6, 0, 0.13, 0.55, 0, -1.4], ['c', '#6fae4e', -0.62, 0.6, 0, 0.13, 0.55, 0, 1.4]],
  jotun: [['c', '#d8f1ff', 0, 1.25, 0, 0.13, 0.6, 0, 0], ['c', '#bfe6ff', 0.32, 1.12, 0, 0.11, 0.45, 0, -0.5], ['c', '#bfe6ff', -0.32, 1.12, 0, 0.11, 0.45, 0, 0.5], ['c', '#bfe6ff', 0, 1.1, -0.3, 0.11, 0.45, -0.5, 0], ['c', '#f4fbff', 0, -0.02, 0.42, 0.2, 0.55, 3.14, 0]],
  anubite: [['c', '#1c1a20', 0.26, 1.25, 0, 0.12, 0.7, 0, -0.12], ['c', '#1c1a20', -0.26, 1.25, 0, 0.12, 0.7, 0, 0.12], ['s', '#1c1a20', 0, 0.45, 0.62, 0.16, 0.14, 0.3], ['s', '#e8c33c', 0, 0.12, 0.3, 0.42, 0.08, 0.3]],
};
const ornG = { c: new THREE.ConeGeometry(1, 1, 7), s: new THREE.IcosahedronGeometry(1, 1) }, ornM = new Map();
function ornament(head, kind) {
  for (const [t, col, x, y, z, a, b, c, d] of ORN[kind] || []) {
    const mt = ornM.get(col) || (ornM.set(col, new THREE.MeshLambertMaterial({ color: col })), ornM.get(col)), m = new THREE.Mesh(ornG[t], mt);
    m.position.set(x, y, z); if (t === 'c') { m.scale.set(a, b, a); m.rotation.set(c, 0, d); } else m.scale.set(a, b, c);
    m.frustumCulled = false; head.add(m);
  }
}
// ---------- részecskék: füst, tűz, por ----------
const PN = 950;
function initParts() {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(PN * 3), col = new Float32Array(PN * 4), sz = new Float32Array(PN * 2);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('col', new THREE.BufferAttribute(col, 4)); geo.setAttribute('sz', new THREE.BufferAttribute(sz, 2));
  const mat = new THREE.ShaderMaterial({ uniforms: { k: { value: 500 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'attribute vec4 col; attribute vec2 sz; uniform float k; varying vec4 vc; varying float va; void main(){ vc=col; va=sz.y; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=sz.x*k/-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec4 vc; varying float va; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.25,d)*vc.a; gl_FragColor=vec4(vc.rgb*a, a*(1.0-va)); }' });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 4; geo.setDrawRange(0, 0);
  return { pts, geo, pos, col, sz, mat, p: [] };
}
const rn = () => Math.random(), burst = x => (x | 0) + (rn() < x % 1 ? 1 : 0);
function emit(k, x, y, z, c) {
  const P = R.parts.p; if (P.length >= PN) return;
  if (k === 'flake') P.push({ x, y, z, vx: 0.35 + rn() * 0.3, vy: -1.5 - rn(), vz: 0.15, t: 0, life: 4.2, s0: 0.13, s1: 0.13, r: 1, g: 1, b: 1, a: 0.95, add: 0 });
  else if (k === 'sand') P.push({ x, y, z, vx: 2.2 + rn(), vy: 0.1, vz: 0.4, t: 0, life: 2.2, s0: 0.6, s1: 1.5, r: 0.87, g: 0.76, b: 0.52, a: 0.15, add: 0 });
  else if (k === 'glow') P.push({ x, y, z, vx: (rn() - 0.5) * 0.8, vy: 0.6 + rn() * 1.6, vz: (rn() - 0.5) * 0.8, t: 0, life: 0.7 + rn() * 0.7, s0: 0.7, s1: 0.1, r: c[0], g: c[1], b: c[2], a: 0.95, add: 1 });
  else if (k === 'cloud') P.push({ x, y, z, vx: (rn() - 0.5) * 1.1, vy: 0.3 + rn() * 0.5, vz: (rn() - 0.5) * 1.1, t: 0, life: 1.1 + rn() * 0.8, s0: 0.5, s1: 1.9, r: 0.74, g: 0.68, b: 0.56, a: 0.42, add: 0 });
  else
  if (k === 'smoke') P.push({ x, y, z, vx: 0.16 + rn() * 0.12, vy: 0.4 + rn() * 0.3, vz: (rn() - 0.5) * 0.1, t: 0, life: 2.2 + rn(), s0: 0.34, s1: 1.25, r: 0.86, g: 0.86, b: 0.84, a: 0.5, add: 0 });
  else if (k === 'dark') P.push({ x, y, z, vx: 0.2 + rn() * 0.15, vy: 0.7 + rn() * 0.4, vz: (rn() - 0.5) * 0.15, t: 0, life: 2.4 + rn(), s0: 0.5, s1: 1.7, r: 0.13, g: 0.12, b: 0.11, a: 0.65, add: 0 });
  else if (k === 'fire') P.push({ x, y, z, vx: (rn() - 0.5) * 0.3, vy: 0.9 + rn() * 0.8, vz: (rn() - 0.5) * 0.3, t: 0, life: 0.45 + rn() * 0.35, s0: 0.85, s1: 0.2, r: 1, g: 0.32 + rn() * 0.3, b: 0.04, a: 0.95, add: 0.45 });
  else if (k === 'torch') P.push({ x, y, z, vx: (rn() - 0.5) * 0.1, vy: 0.5 + rn() * 0.3, vz: 0, t: 0, life: 0.35 + rn() * 0.2, s0: 0.3, s1: 0.06, r: 1, g: 0.62 + rn() * 0.2, b: 0.2, a: 0.9, add: 1 });
  else P.push({ x, y, z, vx: (rn() - 0.5) * 0.3, vy: 0.2 + rn() * 0.15, vz: (rn() - 0.5) * 0.3, t: 0, life: 0.6 + rn() * 0.4, s0: 0.18, s1: 0.6, r: 0.78, g: 0.7, b: 0.52, a: 0.26, add: 0 });
}
function updParts(dt) {
  const S = R.parts, P = S.p; let n = 0;
  for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.t += dt; if (q.t >= q.life) { P[i] = P[P.length - 1]; P.pop(); } }
  for (const q of P) {
    const k = q.t / q.life; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    S.pos[n * 3] = q.x; S.pos[n * 3 + 1] = q.y; S.pos[n * 3 + 2] = q.z;
    S.col[n * 4] = q.r; S.col[n * 4 + 1] = q.g; S.col[n * 4 + 2] = q.b; S.col[n * 4 + 3] = q.a * Math.min(1, k * 6) * (1 - k);
    S.sz[n * 2] = q.s0 + (q.s1 - q.s0) * k; S.sz[n * 2 + 1] = q.add; n++;
  }
  S.geo.setDrawRange(0, n); S.geo.attributes.position.needsUpdate = S.geo.attributes.col.needsUpdate = S.geo.attributes.sz.needsUpdate = true;
  S.mat.uniforms.k.value = R.h * R.dpr / (2 * Math.tan(FOV * Math.PI / 360));
}
// ---------- a harc köde ----------
function initFow() {
  const data = new Uint8Array(MW * MH * 4); for (let i = 0; i < MW * MH; i++) { data[i * 4] = 8; data[i * 4 + 1] = 12; data[i * 4 + 2] = 20; data[i * 4 + 3] = 240; }
  const tex = new THREE.DataTexture(data, MW, MH, THREE.RGBAFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-MW, 0.6, -MH, 2 * MW, 0.6, -MH, 2 * MW, 0.6, 2 * MH, -MW, 0.6, 2 * MH]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([-1, -1, 2, -1, 2, 2, -1, 2]), 2)); geo.setIndex([0, 2, 1, 0, 3, 2]);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 5; mesh.frustumCulled = false;
  const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH;
  return { data, tex, mesh, cv, vis: new Uint8Array(MW * MH), expl: new Uint8Array(MW * MH), cur: new Float32Array(MW * MH).fill(240) };
}
function stamp(vis, cx, cy, r) {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(MW - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(MH - 1, Math.ceil(cy + r)), r2 = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r2) vis[y * MW + x] = 1;
}
function updFow(g, snap) {
  const F = R.fow, vis = F.vis;
  if (g.over) vis.fill(1);
  else {
    vis.fill(0);
    for (const u of g.units) if (u.owner === 0) stamp(vis, u.x, u.y, UNITS[u.type].cls === 'cav' || UNITS[u.type].cls === 'hero' ? 8.5 : 7);
    for (const b of g.blds) if (b.owner === 0) stamp(vis, b.x, b.y, !b.built ? 3.5 : b.type === 'keep' || b.type === 'tower' ? 10.5 : 6 + b.w / 2);
  }
  for (let i = 0; i < MW * MH; i++) {
    if (vis[i]) F.expl[i] = 1;
    const t = vis[i] ? 0 : F.expl[i] ? 118 : 240; F.cur[i] = snap ? t : F.cur[i] + (t - F.cur[i]) * 0.4; F.data[i * 4 + 3] = F.cur[i];
  }
  F.tex.needsUpdate = true;
  F.cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(F.data.buffer.slice(0)), MW, MH), 0, 0);
}
export const fowState = () => Array.from(R.fow.expl).join('');
export function setFow(g, s) { for (let i = 0; i < MW * MH && i < s.length; i++) R.fow.expl[i] = s.charCodeAt(i) === 49 ? 1 : 0; updFow(g, true); }
const seenAt = (x, y) => R.fow.vis[Math.min(MH - 1, Math.max(0, y | 0)) * MW + Math.min(MW - 1, Math.max(0, x | 0))];
const explAt = (x, y) => R.fow.expl[Math.min(MH - 1, Math.max(0, y | 0)) * MW + Math.min(MW - 1, Math.max(0, x | 0))];
const C_DAY = new THREE.Color('#a9c4cf'), C_NIGHT = new THREE.Color('#141c30'), C_DUSK = new THREE.Color('#e8a070'), S_DAY = new THREE.Color('#fff2d8'), S_NIGHT = new THREE.Color('#9db4ff'), S_DUSK = new THREE.Color('#ff9a50'), H_DAY = new THREE.Color('#fffaf0'), H_NIGHT = new THREE.Color('#aab8f0');
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function initSky(scene) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
  for (let i = 0; i < 11; i++) { const x = (i * 97) % 256, y = (i * 61 + 30) % 256, r = 30 + (i * 13) % 34; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { const gr = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.6, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.beginPath(); c.ellipse(x + ox, y + oy, r, r * 0.7, 0, 0, 6.2832); c.fill(); } }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-MW, 0.5, -MH, 2 * MW, 0.5, -MH, 2 * MW, 0.5, 2 * MH, -MW, 0.5, 2 * MH]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([-2, -2, 4, -2, 4, 4, -2, 4]), 2)); geo.setIndex([0, 2, 1, 0, 3, 2]);
  R.clouds = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: '#0c1a34', transparent: true, opacity: 0.2, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  R.clouds.renderOrder = 3; R.clouds.frustumCulled = false; scene.add(R.clouds);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, -0.22, 0, 0.5, 0.1, 0, 0.08, 0, 0, 0, -0.22, 0, -0.5, 0.1, 0, -0.08]), 3));
  const bm = new THREE.MeshBasicMaterial({ color: '#1c1f26', side: THREE.DoubleSide, fog: false }); R.birds = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(bg, bm); m.frustumCulled = false; scene.add(m); R.birds.push(m); }
}
function groundDecor(g) {
  const T = theme(g);
  const tuft = new Geo(); for (const [x, z, hh, col] of [[0, 0, 0.2, '#6aa83e'], [0.07, 0.03, 0.15, '#7dba48'], [-0.06, 0.05, 0.17, '#5c9a36'], [0.02, -0.07, 0.13, '#86c250']]) tuft.cyl(col, x, 0, z, 0, 0.03, hh, 4);
  const flower = new Geo().sph('#ffffff', 0, 0.13, 0, 0.05, 0.04, 0.05).cyl('#5c9a36', 0, 0, 0, 0.008, 0.008, 0.12, 4);
  let s = 4242; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, grp = new THREE.Group(), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
  const mk = (geo, n, flowers) => {
    const im = new THREE.InstancedMesh(geo.build(), R.mat, n); let k = 0;
    for (let t = 0; t < n * 3 && k < n; t++) {
      const x = rnd() * MW, y = rnd() * MH, i = (y | 0) * MW + (x | 0); if (g.water[i] || g.resT[i]) continue;
      if (g.bases.some(b => Math.abs(x - b[0]) < 3.2 && Math.abs(y - b[1]) < 3.2)) continue;
      const k2 = 0.7 + rnd() * 0.9; q.setFromAxisAngle(ps.set(0, 1, 0), rnd() * 6.28); mt.compose(ps.set(x, 0, y), q, sc.set(k2, k2 * (0.8 + rnd() * 0.6), k2)); im.setMatrixAt(k, mt);
      im.setColorAt(k, col.set(flowers ? ['#ffe45e', '#ffffff', '#ff7d7d', '#c79bff', '#ffb04a'][(rnd() * 5) | 0] : T.tuftC)); k++;
    }
    im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; im.receiveShadow = false; grp.add(im);
  };
  mk(tuft, Math.round((COARSE ? 1400 : 2400) * T.tuft), false); if (T.flowers) mk(flower, COARSE ? 420 : 700, true); return grp;
}
function waterMesh(g) {
  const pos = [], uv = [], idx = []; let n = 0;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (g.water[y * MW + x]) {
    pos.push(x, 0.02, y, x + 1, 0.02, y, x + 1, 0.02, y + 1, x, 0.02, y + 1); uv.push(x * 0.3, y * 0.3, (x + 1) * 0.3, y * 0.3, (x + 1) * 0.3, (y + 1) * 0.3, x * 0.3, (y + 1) * 0.3); idx.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4;
  }
  if (!n) return null;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.strokeStyle = '#fff'; c.lineCap = 'round';
  for (let i = 0; i < 26; i++) { const x = (i * 53) % 128, y = (i * 31) % 128, w = 10 + (i * 7) % 18; c.globalAlpha = 0.35 + (i % 4) * 0.15; c.lineWidth = 1.5 + (i % 3); for (const ox of [-128, 0, 128]) { c.beginPath(); c.moveTo(x + ox, y); c.quadraticCurveTo(x + ox + w / 2, y - 4, x + ox + w, y); c.stroke(); } }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 1; return m;
}
function spearMesh(ch) {
  const h = new THREE.Group(), g = new Geo().cyl('#5a4126', 0, -0.5, 0, 0.035, 0.035, 2.7, 5).cyl('#d5d9dd', 0, 2.2, 0, 0, 0.09, 0.36, 5).build();
  const m = new THREE.Mesh(g, R.mat); m.castShadow = true;
  if (ch.sword) { ch.sword.geometry.computeBoundingBox(); const b = ch.sword.geometry.boundingBox, sz = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], i = sz.indexOf(Math.max(...sz)), k = 'xyz'[i], sg = Math.abs(b.max[k]) >= Math.abs(b.min[k]) ? 1 : -1;
    if (i === 0) m.rotation.z = -Math.PI / 2 * sg; else if (i === 2) m.rotation.x = Math.PI / 2 * sg; else if (sg < 0) m.rotation.x = Math.PI; }
  h.add(m); return h;
}

// ---------- terep ----------
// tájak: füves, havas, sivatagos
const TH = {
  grass: { h: 80, s: 46, l: 41, p1: 'rgba(80,125,45,.09)', p2: 'rgba(200,180,95,.08)', s1: 'rgba(150,200,90,.16)', s2: 'rgba(30,70,25,.14)', dirt: '150,120,70', rim: '#6f9a45', sky: '#a9c4cf', ground: '#8a9a70', tree: null, tuft: 1, tuftC: '#ffffff', flowers: true, mini: '#4d6b36', w: null },
  snow: { h: 208, s: 16, l: 84, p1: 'rgba(170,190,215,.14)', p2: 'rgba(255,255,255,.2)', s1: 'rgba(255,255,255,.25)', s2: 'rgba(120,140,170,.12)', dirt: '120,110,100', rim: '#d5dee6', sky: '#c3d0dc', ground: '#b8c4d0', tree: '#cfe0ea', tuft: 0.25, tuftC: '#c9d4c4', flowers: false, mini: '#c8d2da', w: 'flake' },
  desert: { h: 40, s: 50, l: 62, p1: 'rgba(190,140,70,.12)', p2: 'rgba(255,235,170,.14)', s1: 'rgba(255,240,190,.16)', s2: 'rgba(150,105,50,.12)', dirt: '170,125,70', rim: '#d6b877', sky: '#e3d2ab', ground: '#c9ab72', tree: '#d8cf86', tuft: 0.3, tuftC: '#e3cf7a', flowers: false, mini: '#c9a968', w: 'sand' },
};
const theme = g => TH[g.theme] || TH.grass;
function terrainTexture(g) {
  const T = theme(g);
  const P = 16, cv = document.createElement('canvas'); cv.width = MW * P; cv.height = MH * P;
  const c = cv.getContext('2d'), sm = document.createElement('canvas'); sm.width = MW * 2; sm.height = MH * 2;
  const sc = sm.getContext('2d');
  // kis felbontásban festve, simítva felnagyítva: nincs sakktábla
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = y * MW + x, t = g.tvar[i], n = Math.sin(x * 0.31) * Math.cos(y * 0.27) + Math.sin((x + y) * 0.13);
    sc.fillStyle = g.water[i] ? `hsl(${199 + t % 6},58%,${41 + t % 4}%)` : `hsl(${T.h + n * 6 + t % 5},${T.s + t % 6}%,${T.l + n * 2.5 + t % 3}%)`; sc.fillRect(x * 2, y * 2, 2, 2);
  }
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(sm, 0, 0, cv.width, cv.height);
  // foltok, hogy ne látsszon a rács
  let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let k = 0; k < 2600; k++) {
    const x = rnd() * cv.width, y = rnd() * cv.height, r = 6 + rnd() * 26, i = (y / P | 0) * MW + (x / P | 0); if (g.water[i]) continue;
    c.fillStyle = k % 3 ? T.p1 : T.p2; c.beginPath(); c.ellipse(x, y, r, r * 0.7, rnd() * 3, 0, 6.2832); c.fill();
  }
  for (let k = 0; k < 16000; k++) {
    const x = rnd() * cv.width, y = rnd() * cv.height; if (g.water[(y / P | 0) * MW + (x / P | 0)]) continue;
    c.fillStyle = k % 2 ? T.s1 : T.s2; c.fillRect(x, y, 1.5, 3 + rnd() * 3);
  }
  for (const b of g.bases) { const gr = c.createRadialGradient(b[0] * P, b[1] * P, P, b[0] * P, b[1] * P, P * 7); gr.addColorStop(0, `rgba(${T.dirt},.5)`); gr.addColorStop(1, `rgba(${T.dirt},0)`); c.fillStyle = gr; c.fillRect((b[0] - 7) * P, (b[1] - 7) * P, 14 * P, 14 * P); }
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (!g.water[y * MW + x]) continue; c.fillStyle = 'rgba(232,218,160,.85)';
    if (y > 0 && !g.water[(y - 1) * MW + x]) c.fillRect(x * P, y * P, P, 3);
    if (x > 0 && !g.water[y * MW + x - 1]) c.fillRect(x * P, y * P, 3, P);
    if (x < MW - 1 && !g.water[y * MW + x + 1]) c.fillRect(x * P + P - 3, y * P, 3, P);
    if (y < MH - 1 && !g.water[(y + 1) * MW + x]) c.fillRect(x * P, y * P + P - 3, P, 3);
    c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(x * P + (g.tvar[y * MW + x] % 9), y * P + (g.tvar[y * MW + x] * 3 % 11), 6, 1);
  }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx;
}
function resGeos() {
  const tree = new Geo().cyl('#5a3c20', 0, 0, 0, 0.07, 0.1, 0.45, 6).cyl('#2f6a2c', 0, 0.35, 0, 0, 0.42, 0.7, 7).cyl('#3d8236', 0, 0.75, 0, 0, 0.32, 0.6, 7).cyl('#4c9440', 0, 1.1, 0, 0, 0.2, 0.45, 7).build();
  const stone = new Geo().sph('#8b8b86', 0, 0.16, 0, 0.36, 0.3, 0.3).sph('#b5b5ae', 0.16, 0.2, 0.1, 0.22, 0.26, 0.2).sph('#9c9c96', -0.2, 0.1, 0.16, 0.18, 0.16, 0.18).build();
  const gold = new Geo().sph('#7c7566', 0, 0.14, 0, 0.36, 0.26, 0.3).sph('#f5cf45', 0.12, 0.26, 0.08, 0.16, 0.18, 0.15).sph('#f5cf45', -0.16, 0.2, -0.06, 0.13).sph('#ffe680', 0.02, 0.2, 0.2, 0.1).build();
  const bush = new Geo().sph('#2f6a2c', 0, 0.2, 0, 0.34, 0.26, 0.34).sph('#3d8236', 0.1, 0.3, 0.06, 0.22);
  for (let k = 0; k < 7; k++) bush.sph('#d2334a', Math.cos(k * 2.4) * 0.26, 0.24 + (k % 3) * 0.09, Math.sin(k * 2.4) * 0.26, 0.05);
  const meat = new Geo().sph('#b0423a', 0, 0.14, 0, 0.3, 0.16, 0.2).sph('#8a2f2a', 0.12, 0.2, 0.05, 0.16, 0.12, 0.12).cyl('#f1ead2', -0.2, 0.2, 0.1, 0.02, 0.02, 0.5, 5, 0, 1.2).cyl('#f1ead2', 0.05, 0.24, -0.12, 0.02, 0.02, 0.44, 5, 0.9, 0.4).sph('#f1ead2', -0.42, 0.29, 0.1, 0.045).build();
  return [null, tree, stone, gold, bush.build(), meat];
}

// ---------- indulás ----------
export function init3d(canvas, overlay) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !COARSE, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#a9c4cf'); scene.fog = new THREE.Fog('#a9c4cf', 60, 140);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 400);
  const hemi = new THREE.HemisphereLight('#fffaf0', '#8a9a70', 1.9), sun = new THREE.DirectionalLight('#fff2d8', 2.1);
  sun.castShadow = true; sun.shadow.mapSize.set(COARSE ? 1024 : 2048, COARSE ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), froz = new THREE.MeshLambertMaterial({ color: '#bfe6ff' }), ghostM = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55 });
  R = { renderer, scene, camera, hemi, sun, mat, froz, ghostM, canvas, ov: overlay, octx: overlay.getContext('2d'), w: 1, h: 1, dpr: 1, dist: 30,
    ents: new Map(), geo: {}, ugeo: {}, rings: [], ringN: 0, fx: new Map(), proj: new Map(), ghosts: [], ray: new THREE.Raycaster(), world: new THREE.Group(), resGeo: resGeos(), resMesh: [], resCopy: null, frame: 0, hudA: 0, hudB: 0, gone: [], rubble: [], decor: null, unitShadows: true, maxDpr: COARSE ? 1.5 : 2, ft: 16, ftN: 0, q: 0, last: 0 };
  scene.add(R.world);
  R.ringG = new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2); R.sqG = new THREE.RingGeometry(0.66, 0.7071, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2); R.discG = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2);
  R.flagG = new THREE.PlaneGeometry(0.5, 0.3).translate(0.25, 0, 0);
  R.poleM = new THREE.MeshLambertMaterial({ color: '#3a2c1c' }); initSky(scene);
  R.parts = initParts(); scene.add(R.parts.pts); R.fow = initFow(); scene.add(R.fow.mesh);
  R.power = new THREE.Mesh(R.discG, new THREE.MeshBasicMaterial({ color: '#ffe680', transparent: true, opacity: 0.28, depthWrite: false })); R.power.visible = false; scene.add(R.power);
  R.range = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false })); R.range.visible = false; scene.add(R.range);
  return R;
}
export function resize3d() {
  const w = R.canvas.clientWidth, h = R.canvas.clientHeight, dpr = Math.min(R.maxDpr, window.devicePixelRatio || 1);
  if (w === R.w && h === R.h && dpr === R.dpr) return;
  R.w = w; R.h = h; R.dpr = dpr; R.renderer.setPixelRatio(dpr); R.renderer.setSize(w, h, false);
  R.ov.width = w * dpr; R.ov.height = h * dpr;
}

export function buildTerrain(g) {
  for (const o of R.ents.values()) R.world.remove(o.obj); R.ents.clear();
  if (R.ground) { R.scene.remove(R.ground, R.rim); R.ground.material.map.dispose(); R.ground.material.dispose(); }
  const gm = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: terrainTexture(g) }));
  gm.position.set(MW / 2, 0, MH / 2); gm.receiveShadow = true; R.ground = gm;
  R.rim = new THREE.Mesh(new THREE.PlaneGeometry(MW * 6, MH * 6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: theme(g).rim })); R.rim.position.set(MW / 2, -0.05, MH / 2);
  R.scene.add(gm, R.rim); R.resCopy = null;
  if (R.water) { R.scene.remove(R.water); R.water.material.map.dispose(); R.water.geometry.dispose(); } R.water = waterMesh(g); if (R.water) R.scene.add(R.water);
  R.parts.p.length = 0; R.fow.expl.fill(0); updFow(g, true); R.th = theme(g); R.thSky = new THREE.Color(R.th.sky); R.hemi.groundColor.set(R.th.ground);
  if (R.grass) { R.scene.remove(R.grass); for (const m of R.grass.children) { m.geometry.dispose(); m.dispose(); } } R.grass = groundDecor(g); R.scene.add(R.grass);
  for (const o of R.gone) R.world.remove(o.obj); R.gone.length = 0; for (const m of R.rubble) R.scene.remove(m); R.rubble.length = 0;
  if (R.decor) R.scene.remove(R.decor); R.decor = new THREE.Group(); R.scene.add(R.decor);
  if (M.ready) {
    let s = 777; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const kinds = ['trees_A_medium', 'trees_B_medium', 'tree_single_A', 'tree_single_B', 'trees_A_medium', 'rock_single_B', 'rock_single_D'];
    for (let k = 0; k < 260; k++) {
      const side = k % 4, t = rnd() * (MW + 24) - 12, off = 1.2 + rnd() * rnd() * 16, n = kinds[(rnd() * kinds.length) | 0], m = stMesh(n, 0, false, n.startsWith('rock') ? null : theme(g).tree); if (!m) continue;
      m.scale.setScalar(n.startsWith('rock') ? 3 + rnd() * 4 : n.startsWith('trees') ? 1.5 + rnd() * 0.8 : 1.3 + rnd() * 0.7); m.rotation.y = rnd() * 6.28;
      m.position.set(side === 0 ? -off : side === 1 ? MW + off : t, 0, side === 2 ? -off : side === 3 ? MH + off : t); m.receiveShadow = false; R.decor.add(m);
    }
  }
}
function syncRes(g) {
  if (R.resCopy) { let same = true; const a = g.resT, b = R.resCopy; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { same = false; break; } if (same) return; }
  R.resCopy = Uint8Array.from(g.resT);
  for (const m of R.resMesh) { R.scene.remove(m); m.dispose(); } R.resMesh = [];
  const cnt = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < g.resT.length; i++) cnt[g.resT[i]]++;
  const o = new THREE.Object3D();
  for (let t = 1; t <= 5; t++) {
    if (!cnt[t]) continue;
    const tm = t === 1 && M.ready && M.st.tree_single_A ? M.st.tree_single_A : null;
    const tt = tm && theme(g).tree ? stMesh('tree_single_A', 0, false, theme(g).tree).material : M.hexMat;
    const im = new THREE.InstancedMesh(tm ? tm.geo : R.resGeo[t], tm ? tt : R.mat, cnt[t]); let k = 0;
    for (let i = 0; i < g.resT.length; i++) if (g.resT[i] === t) {
      const v = g.tvar[i], x = i % MW, y = i / MW | 0, sc = (t === 1 ? 0.95 + (v % 7) * 0.07 : 0.9 + (v % 5) * 0.06) * (tm ? 1.35 : 1);
      o.position.set(x + 0.5 + ((v % 5) - 2) * 0.05, 0, y + 0.5 + ((v * 3 % 5) - 2) * 0.05); o.rotation.y = v * 1.7; o.scale.set(sc, sc * (t === 1 ? 0.9 + (v % 4) * 0.1 : 1), sc); o.updateMatrix(); im.setMatrixAt(k++, o.matrix);
    }
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; R.scene.add(im); R.resMesh.push(im);
  }
}

// ---------- kamera, vetítés ----------
export function setCam(cam, hudA, hudB, shake) {
  resize3d();
  const c = R.camera, w = R.w, h = R.h; R.hudA = hudA; R.hudB = hudB;
  const dist = Math.max(8, (h / (TS * cam.z)) / (2 * Math.tan(FOV * Math.PI / 360)) * 0.82); R.dist = dist;
  let tx = cam.x / TS, tz = cam.y / TS; if (shake > 0) { tx += (Math.random() - 0.5) * shake * 0.5; tz += (Math.random() - 0.5) * shake * 0.5; }
  c.aspect = w / h; c.position.set(tx, Math.sin(PITCH) * dist, tz + Math.cos(PITCH) * dist); c.lookAt(tx, 0, tz);
  c.near = Math.max(0.5, dist * 0.2); c.far = dist * 6 + 60;
  c.setViewOffset(w, h, 0, (hudB - hudA) / 2, w, h); c.updateProjectionMatrix(); c.updateMatrixWorld();
}
const _ndc = new THREE.Vector2(), _p = new THREE.Vector3();
export function groundAt(sx, sy, hgt = 0) {
  _ndc.set(sx / R.w * 2 - 1, 1 - sy / R.h * 2); R.ray.setFromCamera(_ndc, R.camera);
  const o = R.ray.ray.origin, d = R.ray.ray.direction; let t = d.y < -1e-4 ? (hgt - o.y) / d.y : 500; if (t > 500) t = 500;
  return [o.x + d.x * t, o.z + d.z * t];
}
export function project(x, y, hgt = 0) { _p.set(x, hgt, y).project(R.camera); return [(_p.x + 1) / 2 * R.w, (1 - _p.y) / 2 * R.h, _p.z < 1]; }
// képernyőn mért méret egy talajszinti csempére a kamera célpontjánál (képpont)
export function tilePx() { return R.h / (2 * Math.tan(FOV * Math.PI / 360) * R.dist); }

// ---------- entitások ----------
function ring() {
  let m = R.rings[R.ringN];
  if (!m) { m = new THREE.Mesh(R.ringG, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); m.renderOrder = 2; R.scene.add(m); R.rings.push(m); }
  R.ringN++; m.visible = true; m.geometry = R.ringG; m.material.opacity = 1; m.rotation.y = 0; return m;
}
const PT = { greek: null, norse: '#b9c6d2', egypt: '#ffdba3' };
const PROPS = { store: [['crate_A_big', -0.72, 0.82, 0.5], ['barrel', 0.78, 0.8, 0.34]], barracks: [['weaponrack', -1.15, 1.3, 0.6], ['target', 1.15, 1.3, 0.55]], smith: [['barrel', 0.8, 0.8, 0.32]], workshop: [['resource_lumber', 1.15, 1.25, 0.6], ['wheelbarrow', -1.15, 1.25, 0.55]], mill: [['sack', 0.78, 0.8, 0.36]], tavern: [['barrel', -0.78, 0.82, 0.34], ['crate_open', 0.78, 0.82, 0.42]], tower: [['bucket_arrows', 0.74, 0.82, 0.24]] };
const isWall = (g, b, x, y) => { if (x < 0 || y < 0 || x >= MW || y >= MH) return false; const o = g.byId.get(g.occ[y * MW + x]); return !!(o && o.kind === 'b' && o.owner === b.owner && (BLDS[o.type].wall || o.type === 'tower' || o.type === 'keep')); };
// 0: kelet–nyugat, 1: észak–dél, 2: sarok vagy elágazás
function wallDir(g, b) { const h = isWall(g, b, b.tx - 1, b.ty) || isWall(g, b, b.tx + 1, b.ty), v = isWall(g, b, b.tx, b.ty - 1) || isWall(g, b, b.tx, b.ty + 1); return h && v ? 2 : v ? 1 : 0; }
const bldKey = (g, b) => { const p = g.players[b.owner]; return `${b.type}|${b.owner}|${p.pantheon}|${b.built ? 1 : 0}|${b.type === 'keep' || b.type === 'house' || b.type === 'tower' ? p.age : b.type === 'swall' || b.type === 'gate' ? wallDir(g, b) : 0}`; };
function bldObj(g, b) {
  const p = g.players[b.owner], pn = p.pantheon, key = bldKey(g, b), obj = new THREE.Group();
  let mesh = null, proc = false, top = 1.6, flag = null, scaf = null;
  const bm = M.ready && bldModel(b, p.age);
  if (bm) { const n = `building_${bm[0]}_${BLUE(b.owner)}`; mesh = stMesh(n, bm[1], true, PT[pn]); if (mesh) top = stHeight(n, bm[1]); }
  if (!mesh && M.ready && (b.type === 'swall' || b.type === 'gate')) {
    const gate = b.type === 'gate', wd = wallDir(g, b); mesh = stMesh(gate ? 'wall_straight_gate' : 'wall_straight', 0, true, PT[pn]);
    if (mesh) { const hy = gate ? 1.12 : 1.2; if (wd === 2 && !gate) mesh.scale.set(0.5, hy * 1.14, 1.25); else { mesh.scale.set(0.5, hy, 0.8); if (wd === 1) mesh.rotation.y = Math.PI / 2; } top = (gate ? 1.36 : 1.1) * mesh.scale.y; }
  }
  if (!mesh && b.type === 'farm' && M.ready) { mesh = stMesh(b.built ? 'building_grain' : 'building_dirt', b.w * 0.98, false); top = 0.5; }
  if (!mesh) {
    const gk = `${b.type}|${b.owner}|${pn}|${b.built ? 1 : 0}`, geo = R.geo[gk] || (R.geo[gk] = bldGeo(b.type, b.w, b.h, PANTH[pn].pal, TEAM[b.owner], pn, b.built));
    mesh = new THREE.Mesh(geo, R.mat); mesh.castShadow = b.type !== 'farm' && b.type !== 'trap'; mesh.receiveShadow = true; proc = true;
    top = b.type === 'keep' ? 4.2 : b.type === 'tower' ? 2.7 : b.type === 'temple' ? 2.4 : 1.5;
    if (FLAG_AT[b.type]) {
      const fy = FLAG_AT[b.type]; flag = new THREE.Mesh(R.flagG, new THREE.MeshLambertMaterial({ color: TEAM[b.owner], side: THREE.DoubleSide }));
      const pole = new THREE.Mesh(cylG(0.025, 0.025, 6), new THREE.MeshLambertMaterial({ color: '#3a2c1c' })); pole.scale.y = 0.9; pole.position.set(b.type === 'temple' ? b.w / 2 - 0.3 : 0, fy - 0.3, b.type === 'temple' ? b.h / 2 - 0.3 : 0);
      flag.position.set(pole.position.x, fy, pole.position.z); obj.add(pole, flag);
    }
  }
  obj.add(mesh);
  if (!proc && b.built && (b.type === 'keep' || b.type === 'tower')) {
    const fy = top + 0.3; flag = new THREE.Mesh(R.flagG, new THREE.MeshLambertMaterial({ color: TEAM[b.owner], side: THREE.DoubleSide }));
    const pole = new THREE.Mesh(cylG(0.025, 0.025, 6), R.poleM); pole.scale.y = 0.7; pole.position.set(0, fy - 0.2, 0); flag.position.set(0, fy, 0); obj.add(pole, flag);
  }
  if (b.built && M.ready && PROPS[b.type]) for (const [pnm, dx, dz, fit] of PROPS[b.type]) { const pm = stMesh(pnm, fit, false); if (pm) { pm.position.set(dx, 0, dz); pm.rotation.y = (b.id * 1.7 + dx) % 6.28; obj.add(pm); } }
  if (!b.built && b.w > 1 && b.type !== 'farm' && M.ready) { scaf = stMesh('building_scaffolding', b.w * 0.98, false); if (scaf) obj.add(scaf); }
  obj.position.set(b.x, 0, b.y); R.world.add(obj);
  return { obj, mesh, flag, key, kind: 'b', proc, top, sy: mesh.scale.y, w: b.w, x: b.x, y: b.y, rub: !!bm };
}
function unitObj(u) {
  const def = M.ready && UDEF[u.type] && M.chars[UDEF[u.type].m] ? UDEF[u.type] : null;
  const key = `${u.type}|${u.owner}|${def ? 1 : 0}`, G = R.ugeo[key] || (R.ugeo[key] = unitGeo(u.type, TEAM[u.owner], TEAM_D[u.owner], !!def));
  const obj = new THREE.Group(), mesh = new THREE.Mesh(G.body, R.mat); mesh.castShadow = !!(def && def.ride) || !def; obj.add(mesh);
  let arm = null, ch = null;
  if (def) {
    ch = makeChar(def, TEAM[u.owner], R.unitShadows); ch.obj.rotation.y = Math.PI / 2; ch.obj.position.y = def.y || 0; obj.add(ch.obj);
    if (def.spear) attach(ch, spearMesh(ch));
    if (def.orn && ch.head) ornament(ch.head, def.orn);
    play(ch, 'Idle', { fade: 0 }); ch.mixer.update(Math.random());
  } else if (G.arm) { arm = new THREE.Mesh(G.arm, R.mat); arm.castShadow = true; arm.position.set(G.at[0], G.at[1], G.at[2]); obj.add(arm); }
  R.world.add(obj);
  return { obj, mesh, arm, ch, def, G, kind: 'u', hd: u.owner ? Math.PI : 0, lx: u.x, ly: u.y, atkT: 0, hgt: def ? 2.75 * def.s + (def.y || 0) : G.h };
}
const ARM = { mammoth: [0, -0.55], stower: [1.3, -1.3], spear: [0.1, -0.9], archer: [0, 0.25], sword: [0.5, -1.7], musket: [0, 0.12], knight: [0, -0.3], ram: [0, 0], catapult: [-0.5, 1.6], cannon: [0, 0], villager: [0.3, -1.3], pharaoh: [0, -0.25], troll: [0.4, -1.8], anubite: [0.15, -0.9] };

export function render(g, v) {
  if (!R.ground) buildTerrain(g);
  setCam(v.cam, v.hudA, v.hudB, v.shake);
  const a = v.alpha, time = v.time; R.frame++;
  if (R.frame % 12 === 1) syncRes(g);
  // nap és árnyék a nézett terület körül
  const tx = v.cam.x / TS, tz = v.cam.y / TS, sr = Math.min(34, R.dist * 0.75 + 4), sc = R.sun.shadow.camera;
  R.sun.target.position.set(tx, 0, tz - sr * 0.15); R.sun.position.set(tx - 22, 38, tz + 14 - sr * 0.15);
  if (sc.right !== sr) { sc.left = -sr; sc.right = sr; sc.top = sr; sc.bottom = -sr; sc.near = 5; sc.far = 110; sc.updateProjectionMatrix(); }
  R.scene.fog.near = R.dist * 1.6; R.scene.fog.far = R.dist * 4.5 + 40;
  // nappal–éjszaka: 6 perces kör, az első éjszaka a 4. perc táján
  const ph = (g.time % 360) / 360, nt = sstep(0.55, 0.68, ph) - sstep(0.9, 1, ph), dk = 4 * nt * (1 - nt), dt = v.dt || 0;
  R.scene.background.copy(R.thSky || C_DAY).lerp(C_NIGHT, nt).lerp(C_DUSK, dk * 0.5); R.scene.fog.color.copy(R.scene.background);
  R.sun.color.copy(S_DAY).lerp(S_NIGHT, nt).lerp(S_DUSK, dk * 0.6); R.sun.intensity = 2.1 * (1 - 0.62 * nt); R.hemi.color.copy(H_DAY).lerp(H_NIGHT, nt);
  if (R.water) R.water.material.map.offset.set(time * 0.035, Math.sin(time * 0.4) * 0.04);
  if (R.frame % 6 === 0) updFow(g, false);
  R.clouds.material.opacity = 0.2 * (1 - nt); R.clouds.material.map.offset.set(time * 0.004, time * 0.0022);
  for (let i = 0; i < R.birds.length; i++) { const m = R.birds[i], ang = time * (0.16 + i * 0.013) + i * 2.1, rad = 7 + i * 2.2; m.visible = nt < 0.4 && R.q < 3; m.position.set(tx + Math.cos(ang) * rad + Math.sin(i * 3) * 6, 6.5 + i * 0.35, tz - 4 + Math.sin(ang) * rad * 0.6); m.rotation.y = -ang - Math.PI / 2; m.scale.set(0.9, 1, 0.9 * (0.35 + 0.65 * Math.abs(Math.sin(time * 7 + i)))); }
  if (R.th && R.th.w && R.q < 2 && dt > 0) for (let i = burst((R.th.w === 'flake' ? 42 : 7) * dt); i-- > 0;) emit(R.th.w, tx + (rn() - 0.5) * sr * 2.4 - 2, R.th.w === 'flake' ? 6 + rn() * 4 : 0.3 + rn() * 1.2, tz + (rn() - 0.5) * sr * 2.2);
  const fx = R.q < 3, near = (x, y) => Math.abs(x - tx) < sr + 8 && Math.abs(y - tz) < sr + 8;
  R.ringN = 0;
  const seen = new Set();
  // épületek
  for (const b of g.blds) {
    seen.add(b.id);
    let o = R.ents.get(b.id); const key = bldKey(g, b);
    if (o && o.key !== key) { R.world.remove(o.obj); o = null; }
    if (!o) { o = bldObj(g, b); R.ents.set(b.id, o); }
    o.hid = b.owner !== 0 && (b.type === 'trap' || !explAt(b.x, b.y)); o.obj.visible = !o.hid;
    o.mesh.scale.y = o.sy * (!b.built ? 0.12 + 0.88 * b.prog : BLDS[b.type].wall ? 0.4 + 0.6 * b.hp / b.maxHp : 1);
    if (fx && b.built && !o.hid && dt > 0 && near(b.x, b.y) && (b.owner === 0 || seenAt(b.x, b.y))) {
      const bt = b.type;
      if (!BLDS[bt].wall && bt !== 'trap' && bt !== 'farm' && b.hp < b.maxHp * 0.3) { for (let i = burst(9 * dt); i-- > 0;) emit('fire', b.x + (rn() - 0.5) * b.w * 0.7, o.top * (0.25 + rn() * 0.5), b.y + (rn() - 0.5) * b.h * 0.7); for (let i = burst(3 * dt); i-- > 0;) emit('dark', b.x + (rn() - 0.5) * b.w * 0.5, o.top * 0.8, b.y); }
      else if (bt === 'house' || bt === 'smith' || bt === 'barracks') for (let i = burst((bt === 'smith' ? 4 : 2.2) * dt); i-- > 0;) emit('smoke', b.x + b.w * 0.12, o.top * 0.92, b.y - b.h * 0.1);
      if (nt > 0.2) { if (bt === 'gate' || bt === 'tower') { for (let i = burst(7 * dt); i-- > 0;) emit('torch', b.x + (rn() < 0.5 ? -0.42 : 0.42), bt === 'gate' ? 1.45 : o.top * 0.55, b.y + 0.45); } else if (bt === 'keep') for (let i = burst(12 * dt); i-- > 0;) emit('torch', b.x + (rn() < 0.5 ? -1 : 1) * b.w * 0.36, 1.3, b.y + b.h * 0.42); }
    } if (o.proc) o.mesh.material = b.built ? R.mat : R.ghostM;
    if (o.flag) { o.flag.visible = b.built; o.flag.rotation.y = Math.sin(time * 3 + b.id) * 0.35 - 0.3; }
    if (v.sel.has(b.id)) { const m = ring(); m.geometry = R.sqG; m.material.color.set(b.owner === 0 ? '#7dff8a' : '#ff7d6e'); m.position.set(b.x, 0.04, b.y); m.scale.set(b.w + 0.25, 1, b.h + 0.25); }
  }
  // egységek
  for (const u of g.units) {
    seen.add(u.id);
    let o = R.ents.get(u.id); if (!o) { o = unitObj(u); R.ents.set(u.id, o); }
    const d = UNITS[u.type], x = u.px + (u.x - u.px) * a, y = u.py + (u.y - u.py) * a, dx = x - o.lx, dy = y - o.ly, mv = Math.hypot(dx, dy);
    let want = o.hd; const t = u.tgt && u.atkAnim > 0 ? g.byId.get(u.tgt) : null;
    if (t) want = Math.atan2(t.y - y, t.x - x); else if (mv > 0.004) want = Math.atan2(dy, dx);
    let df = want - o.hd; while (df > Math.PI) df -= 6.2832; while (df < -Math.PI) df += 6.2832; o.hd += df * 0.25;
    o.lx = x; o.ly = y;
    o.hid = u.owner !== 0 && !seenAt(u.x, u.y); o.obj.visible = !o.hid; if (o.hid) continue;
    if (fx && mv > 0.004 && dt > 0 && near(x, y)) for (let i = burst((d.cls === 'cav' || d.cls === 'siege' ? 9 : 3) * dt); i-- > 0;) emit('dust', x, 0.08, y);
    const walking = mv > 0.004, bob = walking ? Math.abs(Math.sin(u.anim * 5)) * 0.05 : 0, sw = u.atkAnim > 0 ? u.atkAnim / 0.25 : 0;
    if (o.ch) {
      o.obj.position.set(x, 0, y); o.obj.rotation.y = -o.hd;
      const vis = project(x, y, 0.5), on = vis[2] && vis[0] > -60 && vis[0] < R.w + 60 && vis[1] > -80 && vis[1] < R.h + 60, ch = o.ch;
      if (u.atkAnim > 0.2 && o.atkT <= 0) { const a = play(ch, o.def.atk, { once: true, restart: true, fade: 0.08 }); if (a) { const dur = a.getClip().duration; a.timeScale = dur / 0.55; o.atkT = 0.55; } }
      if (o.atkT > 0) o.atkT -= v.dt;
      else if (u.froz > 0) { if (ch.cur) ch.cur.paused = true; }
      else {
        if (ch.cur) ch.cur.paused = false;
        if (walking && !o.def.ride) play(ch, 'Running_A', { scale: 0.55 * d.spd / 2.3 + 0.35 });
        else if ((u.order.t === 'gather' || u.order.t === 'farm' || u.order.t === 'build' || u.order.t === 'repair') && !walking && u.type === 'villager') play(ch, '1H_Melee_Attack_Chop', { scale: 1.1 });
        else play(ch, 'Idle');
      }
      if (o.def.ride) o.mesh.position.y = walking ? Math.abs(Math.sin(u.anim * 5)) * 0.05 : 0, ch.obj.position.y = o.def.y + o.mesh.position.y;
      o.obj.visible = on;
      if (on && v.dt > 0) { if (g.units.length > 24) { if ((R.frame + u.id) & 1) ch.mixer.update(v.dt * 2); } else ch.mixer.update(v.dt); }
      const r = d.r || 0.28;
      if (v.sel.has(u.id)) { const q = ring(); q.material.color.set(u.owner === 0 ? '#7dff8a' : '#ff7d6e'); q.position.set(x, 0.05, y); q.scale.setScalar(r * 1.45); }
      if (u.buff > 0) { const q = ring(); q.material.color.set('#ffdc5a'); q.material.opacity = 0.6 + 0.4 * Math.sin(time * 8); q.position.set(x, 0.06, y); q.scale.setScalar(r * 1.9); }
      if (u.froz > 0) { const q = ring(); q.geometry = R.discG; q.material.color.set('#bfe6ff'); q.material.opacity = 0.55; q.position.set(x, 0.055, y); q.scale.setScalar(r * 1.6); }
      continue;
    }
    o.obj.position.set(x, bob, y); o.obj.rotation.y = -o.hd; o.mesh.rotation.x = walking && d.cls !== 'siege' ? Math.sin(u.anim * 5) * 0.07 : 0; o.mesh.rotation.z = sw > 0 && !d.rng && d.cls !== 'siege' ? -sw * 0.18 : 0;
    if (o.arm) {
      const A = ARM[u.type] || [0.4, -1.6]; let rz = A[0] + A[1] * sw, px = o.G.at[0];
      if (u.type === 'villager') rz = (u.order.t === 'gather' || u.order.t === 'farm') && !walking ? 0.2 + Math.sin(u.anim * 6) * 0.7 : 0.5;
      if (u.type === 'ram') px += sw * 0.3; if (u.type === 'cannon') px -= sw * 0.12;
      o.arm.rotation.z = rz; o.arm.position.x = px;
    }
    const m = u.froz > 0 ? R.froz : R.mat; if (o.mesh.material !== m) { o.mesh.material = m; if (o.arm) o.arm.material = m; }
    const r = d.r || 0.28;
    if (v.sel.has(u.id)) { const q = ring(); q.material.color.set(u.owner === 0 ? '#7dff8a' : '#ff7d6e'); q.position.set(x, 0.05, y); q.scale.setScalar(r * 1.45); }
    if (u.buff > 0) { const q = ring(); q.material.color.set('#ffdc5a'); q.material.opacity = 0.6 + 0.4 * Math.sin(time * 8); q.position.set(x, 0.06, y); q.scale.setScalar(r * 1.9); }
  }
  for (const [id, o] of R.ents) if (!seen.has(id)) {
    R.ents.delete(id); if (o.flag) o.flag.material.dispose();
    if (o.ch && R.gone.length < 40) { o.obj.remove(o.mesh); play(o.ch, 'Death_A', { once: true, restart: true, fade: 0.1 }); o.t = 0; R.gone.push(o); continue; }
    R.world.remove(o.obj);
    if (o.kind === 'b' && o.rub && M.ready) { const m = stMesh('building_destroyed', o.w * 0.9, false); if (m) { m.position.set(o.x, 0, o.y); m.userData.t = 0; R.scene.add(m); R.rubble.push(m); } }
  }
  for (let i = R.gone.length - 1; i >= 0; i--) { const o = R.gone[i]; o.t += v.dt; o.ch.mixer.update(v.dt); if (o.t > 2.6) o.obj.position.y = -(o.t - 2.6) * 0.3; if (o.t > 4.2) { R.world.remove(o.obj); R.gone.splice(i, 1); } }
  for (let i = R.rubble.length - 1; i >= 0; i--) { const m = R.rubble[i]; m.userData.t += v.dt; if (m.userData.t > 25) m.position.y = -(m.userData.t - 25) * 0.15; if (m.userData.t > 32) { R.scene.remove(m); R.rubble.splice(i, 1); } }
  // lövedékek
  for (const p of g.proj) {
    let m = R.proj.get(p);
    if (!m) {
      const k = p.kind; m = new THREE.Mesh(k === 'arrow' ? BOX : SPH, new THREE.MeshBasicMaterial({ color: k === 'arrow' ? '#f1ead2' : k === 'rock' ? '#77756e' : k === 'ball' ? '#16171a' : k === 'sun' ? '#ffe680' : '#fff3c4' }));
      if (k === 'arrow') m.scale.set(0.45, 0.03, 0.03); else m.scale.setScalar(k === 'rock' ? 0.16 : k === 'ball' ? 0.14 : k === 'sun' ? 0.13 : 0.05);
      R.scene.add(m); R.proj.set(p, m);
    }
    const k = Math.min(1, p.t / p.dur), dist = Math.hypot(p.tx - p.sx, p.ty - p.sy), arc = dist * (p.kind === 'rock' ? 0.3 : p.kind === 'arrow' ? 0.12 : p.kind === 'ball' ? 0.05 : 0);
    const hy = 0.6 + Math.sin(k * Math.PI) * arc; m.position.set(p.x, hy, p.y);
    if (p.kind === 'arrow') { m.rotation.set(0, -Math.atan2(p.ty - p.sy, p.tx - p.sx), Math.cos(k * Math.PI) * arc * Math.PI / Math.max(1, dist) * 1.0, 'YZX'); }
  }
  for (const [p, m] of R.proj) if (!g.proj.includes(p)) { R.scene.remove(m); m.material.dispose(); R.proj.delete(p); }
  // effektek
  let flash = 0;
  for (const f of g.fx) {
    const k = f.t / f.life, r = f.r || 1;
    if (f.k === 'marker') { const q = ring(); q.material.color.set(f.col || '#7dff8a'); q.material.opacity = 1 - k; q.position.set(f.x, 0.06, f.y); q.scale.setScalar(0.5 * (1 - k * 0.6)); continue; }
    let m = R.fx.get(f);
    if (!m) {
      const ground = f.k === 'oil' || f.k === 'freeze' || f.k === 'bless' || f.k === 'quake' || f.k === 'lightning';
      const col = { lightning: '#d5e6ff', freeze: '#c8ecff', bless: '#ffdc64', quake: '#5a3c1e', oil: '#2a1c10', boom: '#ffa03c', puff: '#e6e6dc', rubble: '#a59c88', trap: '#dcd7c8' }[f.k] || '#fff';
      m = new THREE.Group(); const mm = new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false });
      const a0 = new THREE.Mesh(ground ? R.discG : SPH, mm); m.add(a0); m.userData = { mm, a0, ground };
      if (f.k === 'lightning') { const bm = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true }); for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(BOX, bm); s.scale.set(0.16, 2.6, 0.16); s.position.set(Math.sin(i * 12.9 + f.x) * 0.5, 1.2 + i * 2.3, Math.cos(i * 7.7) * 0.3); s.rotation.z = Math.sin(i * 5.1) * 0.5; m.add(s); } m.userData.bm = bm; }
      m.position.set(f.x, 0.07, f.y); R.scene.add(m); R.fx.set(f, m);
      if (R.q < 3 && !(R.fow.vis[(f.y | 0) * MW + (f.x | 0)] === 0)) {
        const rr = f.r || 1, at = (k2, n, hgt, c) => { for (let i = 0; i < n; i++) emit(k2, f.x + (rn() - 0.5) * rr * 1.3, hgt * (0.3 + rn()), f.y + (rn() - 0.5) * rr * 1.3, c); };
        if (f.k === 'boom') { at('fire', 9, 0.6); at('dark', 4, 0.8); at('cloud', 5, 0.3); }
        else if (f.k === 'rubble') { at('cloud', 16, 0.9); at('dark', 4, 1); }
        else if (f.k === 'quake') at('cloud', 26, 0.3);
        else if (f.k === 'freeze') at('glow', 28, 0.8, [0.72, 0.92, 1]);
        else if (f.k === 'bless') at('glow', 28, 0.6, [1, 0.84, 0.32]);
        else if (f.k === 'lightning') { at('glow', 22, 1.2, [0.86, 0.93, 1]); at('cloud', 6, 0.3); }
        else if (f.k === 'oil') { at('fire', 8, 0.5); at('dark', 5, 0.9); }
        else if (f.k === 'puff') at('cloud', 3, 0.3);
      }
    }
    const U = m.userData;
    if (U.ground) { const q = f.k === 'lightning' ? 0.6 + k * 0.6 : Math.min(1, k * 2.5); U.a0.scale.set(r * q, 1, r * q); U.mm.opacity = (f.k === 'quake' ? 0.5 : 0.45) * (1 - k); if (U.bm) { U.bm.opacity = k < 0.6 ? 1 - k / 0.6 : 0; flash = Math.max(flash, 1 - k * 2); } }
    else if (f.k === 'boom') { U.a0.scale.setScalar(r * 0.7 * (0.4 + k)); U.a0.position.y = 0.4; U.mm.opacity = 0.85 * (1 - k); }
    else if (f.k === 'rubble') { U.a0.scale.set(r * (0.5 + k * 0.6), 0.4 + k * 0.9, r * (0.5 + k * 0.6)); U.a0.position.y = 0.3 + k * 0.6; U.mm.opacity = 0.7 * (1 - k); }
    else { U.a0.scale.setScalar(0.18 + k * 0.25); U.a0.position.y = 0.5 + k * 0.7; U.mm.opacity = 0.7 * (1 - k); }
  }
  for (const [f, m] of R.fx) if (!g.fx.includes(f)) { R.scene.remove(m); m.userData.mm.dispose(); if (m.userData.bm) m.userData.bm.dispose(); R.fx.delete(f); }
  R.hemi.intensity = 1.9 - 0.6 * nt + flash * 2.5; updParts(dt);
  // építési szellemkép, erő célzása
  let gi = 0; R.range.visible = false;
  let gm = null;
  if (v.place) {
    const d = BLDS[v.place.type], bm = M.ready && v.place.tiles.length === 1 && !d.wall ? bldModel({ type: v.place.type }, g.players[0].age) : null;
    if (bm && v.place.tiles[0]) {
      const n = `building_${bm[0]}_blue`;
      if (!R.gm || R.gm.name !== n) { if (R.gm) R.scene.remove(R.gm.mesh); const m = stMesh(n, bm[1], false); if (m) { R.scene.add(m); R.gm = { name: n, mesh: m }; } else R.gm = null; }
      if (R.gm) {
        if (!R.gOk) { R.gOk = M.hexMat.clone(); R.gOk.transparent = true; R.gOk.opacity = 0.72; R.gOk.color.set('#c4ffbc'); R.gBad = R.gOk.clone(); R.gBad.color.set('#ff8a80'); }
        gm = R.gm.mesh; const [px, py, ok] = v.place.tiles[0]; gm.material = ok ? R.gOk : R.gBad; gm.position.set(px + d.w / 2, 0, py + d.h / 2); gm.visible = true;
      }
    }
    for (const [px, py, ok] of v.place.tiles) {
      let m = R.ghosts[gi]; if (!m) { m = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false })); R.scene.add(m); R.ghosts.push(m); }
      gi++; m.visible = true; m.material.color.set(ok ? '#6eff82' : '#ff5046'); const hh = gm ? 0.06 : d.wall ? 1 : 0.7; m.scale.set(d.w - 0.04, hh, d.h - 0.04); m.position.set(px + d.w / 2, hh / 2, py + d.h / 2);
    }
    if (d.rng && v.place.tiles[0]) { const [px, py] = v.place.tiles[0]; R.range.visible = true; R.range.position.set(px + d.w / 2, 0.08, py + d.h / 2); R.range.scale.setScalar(d.rng); }
  }
  for (let i = gi; i < R.ghosts.length; i++) R.ghosts[i].visible = false;
  if (R.gm && !gm) R.gm.mesh.visible = false;
  R.power.visible = !!v.power; if (v.power) { const r = POWERS[v.power.key].r; R.power.position.set(v.power.x, 0.08, v.power.y); R.power.scale.set(r, 1, r); }
  for (let i = R.ringN; i < R.rings.length; i++) R.rings[i].visible = false;
  R.renderer.render(R.scene, R.camera);
  overlay(g, v);
  // ha lassú a készülék, lépcsőzetesen visszavesz a minőségből
  const now = performance.now(); if (R.last) { R.ft += (Math.min(200, now - R.last) - R.ft) * 0.05; R.ftN++; } R.last = now;
  if (R.ftN > 120 && R.ft > 36 && R.q < 3) {
    R.q++; R.ftN = 0; R.ft = 16;
    if (R.q === 1) R.maxDpr = Math.min(R.maxDpr, 1.25);
    else if (R.q === 2) { R.unitShadows = false; for (const o of R.ents.values()) if (o.ch) o.ch.obj.traverse(m => { if (m.isMesh) m.castShadow = false; }); }
    else { R.maxDpr = 1; R.renderer.shadowMap.enabled = false; R.sun.castShadow = false; }
  }
}

// ---------- 2D réteg: életerő, gyülekezőpont, kijelölő keret ----------
function hpBar(c, x, y, w, k, own) {
  c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
  c.fillStyle = k > 0.5 ? (own ? '#5ed46a' : '#f0a23a') : k > 0.25 ? '#f0c63c' : '#f0503c'; c.fillRect(x - w / 2, y, w * Math.max(0, k), 4);
}
function overlay(g, v) {
  const c = R.octx; c.setTransform(R.dpr, 0, 0, R.dpr, 0, 0); c.clearRect(0, 0, R.w, R.h);
  const tp = tilePx();
  for (const b of g.blds) {
    if ((b.hp >= b.maxHp && !v.sel.has(b.id)) || BLDS[b.type].trap) continue;
    const eo = R.ents.get(b.id); if (eo && eo.hid) continue; const [x, y, ok] = project(b.x, b.y, (eo ? eo.top : 1.6) + 0.25); if (!ok || x < -50 || x > R.w + 50 || y < -20 || y > R.h + 20) continue;
    hpBar(c, x, y, Math.max(18, b.w * tp * 0.6), b.hp / b.maxHp, b.owner === 0);
  }
  for (const u of g.units) {
    if (u.hp >= u.maxHp && !v.sel.has(u.id)) continue;
    const o = R.ents.get(u.id); if (!o || o.hid) continue;
    const [x, y, ok] = project(o.lx, o.ly, o.hgt + 0.15); if (!ok || x < -30 || x > R.w + 30 || y < -20 || y > R.h + 20) continue;
    hpBar(c, x, y, Math.max(16, (UNITS[u.type].r || 0.28) * tp * 1.6), u.hp / u.maxHp, u.owner === 0);
  }
  c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center';
  for (const b of g.blds) if (b.owner === 0 && b.gar && b.gar.length) { const eo = R.ents.get(b.id), [x, y, ok] = project(b.x, b.y, (eo ? eo.top : 2) + 0.7); if (!ok) continue; c.fillStyle = 'rgba(10,20,40,.8)'; c.beginPath(); c.arc(x, y, 10, 0, 6.2832); c.fill(); c.strokeStyle = '#9fd0ff'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = '#fff'; c.fillText(b.gar.length, x, y + 4); }
  for (const id of v.sel) {
    const b = g.byId.get(id); if (!(b && b.kind === 'b' && b.owner === 0 && b.rally)) continue;
    const p0 = project(b.x, b.y, 0.2), p1 = project(b.rally.x, b.rally.y, 0), p2 = project(b.rally.x, b.rally.y, 0.9);
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.5; c.setLineDash([5, 5]); c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); c.setLineDash([]);
    c.lineWidth = 2; c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(p2[0], p2[1]); c.lineTo(p2[0] + 12, p2[1] + 4); c.lineTo(p2[0], p2[1] + 9); c.fill();
  }
  if (v.box) { c.fillStyle = 'rgba(125,255,138,.14)'; c.strokeStyle = '#7dff8a'; c.lineWidth = 1.5; const bx = Math.min(v.box.x0, v.box.x1), by = Math.min(v.box.y0, v.box.y1), bw = Math.abs(v.box.x1 - v.box.x0), bh = Math.abs(v.box.y1 - v.box.y0); c.fillRect(bx, by, bw, bh); c.strokeRect(bx + 0.5, by + 0.5, bw, bh); }
}

// ---------- kijelölés segédek ----------
export function pickUnit(g, sx, sy) {
  let best = null, bd = Math.max(20, tilePx() * 0.55);
  for (const u of g.units) { const o = R.ents.get(u.id); if (!o || o.hid) continue; const [x, y, ok] = project(o.lx, o.ly, o.hgt * 0.45); if (!ok) continue; const d = Math.hypot(x - sx, (y - sy) * 0.7); if (d < bd) { bd = d; best = u; } }
  return best;
}
export function pickBld(g, sx, sy) {
  for (const hgt of [2.0, 1.2, 0.5, 0]) {
    const [wx, wy] = groundAt(sx, sy, hgt), tx = Math.floor(wx), ty = Math.floor(wy); if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
    const b = g.byId.get(g.occ[ty * MW + tx]); if (!b || b.kind !== 'b' || (b.owner !== 0 && !explAt(b.x, b.y))) continue;
    const top = b.type === 'keep' ? 3 : b.type === 'tower' ? 2.3 : BLDS[b.type].wall || b.type === 'gate' ? 1.3 : b.type === 'farm' || b.type === 'trap' ? 0.2 : 1.6;
    if (hgt <= top) return b;
  }
  return null;
}

// ---------- minimap ----------
export function drawMinimap(g, mc, corners, pings, time, base) {
  const c = mc.getContext('2d'), s = mc.width / MW;
  c.drawImage(base, 0, 0);
  for (const b of g.blds) { if (b.owner !== 0 && (b.type === 'trap' || !explAt(b.x, b.y))) continue; c.fillStyle = TEAM[b.owner]; c.fillRect(b.tx * s, b.ty * s, b.w * s, b.h * s); }
  c.imageSmoothingEnabled = true; c.drawImage(R.fow.cv, 0, 0, mc.width, mc.height);
  for (const u of g.units) { if (u.owner !== 0 && !seenAt(u.x, u.y)) continue; c.fillStyle = u.owner === 0 ? '#bfe0ff' : u.owner === 2 ? '#e6dcae' : '#ffb3a8'; c.fillRect(u.x * s - 1, u.y * s - 1, 2.5, 2.5); }
  for (const p of pings) { const k = (time - p.t) / 3; if (k > 1) continue; c.strokeStyle = `rgba(255,70,50,${1 - k})`; c.lineWidth = 2; c.beginPath(); c.arc(p.x * s, p.y * s, 3 + ((k * 3) % 1) * 12, 0, 6.2832); c.stroke(); }
  c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); corners.forEach((q, i) => i ? c.lineTo(q[0] * s, q[1] * s) : c.moveTo(q[0] * s, q[1] * s)); c.closePath(); c.stroke();
}
export function buildMiniBase(g, base) {
  const c = base.getContext('2d'), s = base.width / MW;
  const col = [null, '#234d22', '#9c9c96', '#e8c33c', '#c2405a', '#c2405a'];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; c.fillStyle = g.water[i] ? '#2c6a96' : g.resT[i] ? col[g.resT[i]] : theme(g).mini; c.fillRect(x * s, y * s, s + 0.5, s + 0.5); }
}
