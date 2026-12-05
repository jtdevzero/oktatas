/* Néma Állomás – Three.js megjelenítő.
   A játéklogika (game.js) sima adatszerkezetekkel dolgozik; ez a modul minden képkockán
   azokból frissíti a jelenetet, így a logika és a látvány külön marad. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

let renderer = null, scene, camera, composer = null, bloom, fxaa, gtao = null, coneMat = null;
let quality = 'high', touch = false, lastTime = 0;
let levelGroup = null, dynGroup = null, doors = [], robotSrc = null, robotClips = null, robotHeight = 1;
let decalMesh = null;
let flashlight, hemi, viewGun, gunModels = [], parts, tracer, blobGeo, blobMat, veraObj = null, stamp = 0;
const baseHemi = new THREE.Color(), ALARM = new THREE.Color(1, 0.12, 0.08);
const mats = {}, lightPool = [], projPool = [], vis = new Map(), cand = [];
const HIGH = 1.7, WHITE = [1, 1, 1], tmpM = new THREE.Object3D(), tmpC = new THREE.Color();

/* ---------- anyagok és felületek ---------- */
function dataTex(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
// a pálya anyagai a csúcsokba sütött fényt („bake") is hozzáadják a megvilágításhoz
function bakePatch(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 bake;\nvarying vec3 vBake;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bake;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBake;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse += vBake * diffuseColor.rgb;\n#include <aomap_fragment>');
  };
  return m;
}
// valódi (CC0, Poly Haven) PBR-felületek: szín, normal és érdesség/fémesség térkép, 512 px
const PBR_SETS = ['wall', 'tech', 'haz', 'floor', 'ceil'], PBR_SIZE = 512;
const PBR_OF = { 1: 'wall', 2: 'tech', 3: 'wall', 4: 'haz', floor: 'floor', ceil: 'ceil', lamp: 'ceil', edge: 'tech' };
function loadPixels(url) {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = PBR_SIZE;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(im, 0, 0, PBR_SIZE, PBR_SIZE);
        res(g.getImageData(0, 0, PBR_SIZE, PBR_SIZE).data);
      } catch (e) { res(null); }
    };
    im.onerror = () => res(null);
    im.src = url;
  });
}
async function loadPBR() {
  const out = {};
  await Promise.all(PBR_SETS.map(async n => {
    const [d, nr, r] = await Promise.all(['d', 'n', 'r'].map(k => loadPixels('assets/tex/' + n + '_' + k + '.jpg')));
    if (!d || !nr || !r) return;
    let ar = 0, ag = 0, ab = 0;
    for (let i = 0; i < d.length; i += 4) { ar += d[i]; ag += d[i + 1]; ab += d[i + 2]; }
    const px = d.length / 4;
    out[n] = { d, n: nr, r, avg: [ar / px, ag / px, ab / px] };
  }));
  return out;
}
// a kódból rajzolt panel adja a színt és a világító elemeket, a fénykép a felület részleteit
function pbrMaterial(k, s, P) {
  const S = PBR_SIZE, n = S * S, q = S / s.size, col = new Uint8Array(n * 4), em = new Uint8Array(n * 4), nrm = new Uint8Array(n * 4), rm = new Uint8Array(n * 4);
  const avgL = P.avg[0] * 0.3 + P.avg[1] * 0.59 + P.avg[2] * 0.11;
  let glow = false;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const j = (y * S + x) * 4, sj = (((y / q) | 0) * s.size + ((x / q) | 0)) * 4, a = s.rgba[sj + 3] / 255;
    const lum = (P.d[j] * 0.3 + P.d[j + 1] * 0.59 + P.d[j + 2] * 0.11) / avgL, keep = Math.min(1, a * 3);
    for (let c = 0; c < 3; c++) {
      const f = Math.max(0.35, Math.min(1.7, 0.65 * lum + 0.35 * P.d[j + c] / P.avg[c]));
      col[j + c] = Math.min(255, s.rgba[sj + c] * (f + (1 - f) * keep));
      em[j + c] = s.rgba[sj + c] * a;
    }
    col[j + 3] = em[j + 3] = nrm[j + 3] = rm[j + 3] = 255;
    if (a > 0.1) glow = true;
    let nx = (P.n[j] - 128) * (1 - keep) + (s.nrm[sj] - 128) * 0.8, ny = (P.n[j + 1] - 128) * (1 - keep) - (s.nrm[sj + 1] - 128) * 0.8;
    const il = 127 / Math.sqrt(nx * nx + ny * ny + 127 * 127);
    nrm[j] = 128 + nx * il; nrm[j + 1] = 128 + ny * il; nrm[j + 2] = 128 + 127 * il;
    rm[j + 1] = P.r[j + 1] * (1 - keep) + 110 * keep; rm[j + 2] = P.r[j + 2] * (1 - keep);
  }
  const m = new THREE.MeshStandardMaterial({ map: dataTex(col, S, true), normalMap: dataTex(nrm, S, false), roughnessMap: dataTex(rm, S, false), roughness: k === 'floor' ? 0.8 : 1, metalness: 0.42 });
  m.metalnessMap = m.roughnessMap;
  m.normalScale.set(1.1, 1.1);
  if (glow) { m.emissiveMap = dataTex(em, S, true); m.emissive.set(0xffffff); m.emissiveIntensity = k === 'lamp' ? 2.2 : 1.8; }
  return m;
}
async function makeMaterials() {
  const src = GFX.create();
  let pbr = {};
  try { pbr = await loadPBR(); } catch (e) { pbr = {}; }
  for (const k in src) {
    const s = src[k], P = pbr[PBR_OF[k] || 'wall'];
    if (P) { mats[k] = bakePatch(pbrMaterial(k, s, P)); continue; }
    const n = s.size * s.size, col = new Uint8Array(n * 4), em = new Uint8Array(n * 4);
    let glow = false;
    for (let i = 0; i < n; i++) {
      const j = i * 4, a = s.rgba[j + 3] / 255;
      col[j] = s.rgba[j]; col[j + 1] = s.rgba[j + 1]; col[j + 2] = s.rgba[j + 2]; col[j + 3] = 255;
      em[j] = s.rgba[j] * a; em[j + 1] = s.rgba[j + 1] * a; em[j + 2] = s.rgba[j + 2] * a; em[j + 3] = 255;
      if (a > 0.1) glow = true;
    }
    const m = new THREE.MeshStandardMaterial({ map: dataTex(col, s.size, true), normalMap: dataTex(s.nrm, s.size, false), roughness: k === 'floor' ? 0.5 : 0.62, metalness: 0.35 });
    m.normalScale.set(1, -1);
    if (glow) { m.emissiveMap = dataTex(em, s.size, true); m.emissive.set(0xffffff); m.emissiveIntensity = k === 'lamp' ? 2.2 : 1.8; }
    mats[k] = bakePatch(m);
  }
}

/* ---------- kódból épített modellek: [alak, x,y,z, a,b,c, szín, világítás, forgatásY, forgatásX, forgatásZ] ----------
   alakok: b doboz (a,b,c = teljes méret), s gömb (a = sugár), c henger (a = sugár, b = magasság),
   t tórusz (a = sugár, b = csővastagság), i ikozaéder (a = sugár). Előre: +Z, fel: +Y. */
const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.4 });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
function partGeo(p) {
  let g;
  if (p[0] === 'b') g = new THREE.BoxGeometry(p[4], p[5], p[6]);
  else if (p[0] === 's') g = new THREE.SphereGeometry(p[4], 16, 12);
  else if (p[0] === 'c') g = new THREE.CylinderGeometry(p[4], p[4], p[5], 14);
  else if (p[0] === 't') { g = new THREE.TorusGeometry(p[4], p[5], 8, 28); g.rotateX(Math.PI / 2); }
  else if (p[0] === 'n') g = new THREE.ConeGeometry(p[4], p[5], 12);
  else g = new THREE.IcosahedronGeometry(p[4], 1);
  if (p[0] === 's' && p[5]) g.scale(1, p[5], p[6] || 1);
  if (p[10]) g.rotateX(p[10]);
  if (p[11]) g.rotateZ(p[11]);
  if (p[9]) g.rotateY(p[9]);
  g.translate(p[1], p[2], p[3]);
  const k = p[8] ? 1 + p[8] * 0.4 : 1;
  tmpC.set(p[7]);
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = tmpC.r * k; c[i * 3 + 1] = tmpC.g * k; c[i * 3 + 2] = tmpC.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g.index ? g.toNonIndexed() : g;
}
const geoCache = {};
function model(name, list, shadow) {
  let c = geoCache[name];
  if (!c) {
    const lit = list.filter(p => !p[8]).map(partGeo), em = list.filter(p => p[8]).map(partGeo);
    c = geoCache[name] = { lit: lit.length ? mergeGeometries(lit) : null, em: em.length ? mergeGeometries(em) : null };
  }
  const g = new THREE.Group();
  if (c.lit) { const m = new THREE.Mesh(c.lit, litMat); m.castShadow = !!shadow; g.add(m); }
  if (c.em) g.add(new THREE.Mesh(c.em, glowMat));
  return g;
}
const D = 0x23272d, ST = 0x8a96a2, NV = 0x39424d, RED = 0xff3030, CY = 0x45e4ff, OR = 0xff9a2e, YE = 0xffd23a, GR = 0x39ff6e, MG = 0xff3ad0, WH = 0xf0f4f7, KB = 0x3d7bff;
const H = Math.PI / 2, PL = 0x4a2c66, SUIT = 0xd8dde2, GLOVE = 0x22262b, GM = 0x59626c, GD = 0x2e343a;
// a játékos keze: kesztyű és alkar, minden fegyver markolatához igazítva
const hand = (y, z) => [['b', 0, y, z, 0.05, 0.075, 0.06, GLOVE], ['b', 0.028, y + 0.01, z + 0.01, 0.014, 0.05, 0.05, GLOVE], ['c', 0.02, y - 0.1, z - 0.13, 0.036, 0.3, 0, SUIT, 0, 0, 0.95], ['c', 0.005, y - 0.035, z - 0.045, 0.039, 0.02, 0, CY, 1.2, 0, 0.95]];
const MODELS = {
  droneBody: [['s', 0, 0, 0, 0.13, 0.85, 1.1, 0x66717c], ['s', 0, -0.035, 0, 0.115, 0.6, 1, D], ['t', 0, 0, 0.118, 0.05, 0.012, 0, NV, 0, 0, H], ['s', 0, 0, 0.115, 0.042, 0, 0, RED, 2.2],
    ['c', 0.155, 0, -0.01, 0.034, 0.17, 0, NV, 0, 0, H], ['c', -0.155, 0, -0.01, 0.034, 0.17, 0, NV, 0, 0, H], ['c', 0.155, 0, -0.1, 0.024, 0.012, 0, OR, 2, 0, H], ['c', -0.155, 0, -0.1, 0.024, 0.012, 0, OR, 2, 0, H],
    ['b', 0.1, 0, 0, 0.07, 0.018, 0.05, D], ['b', -0.1, 0, 0, 0.07, 0.018, 0.05, D], ['c', 0.05, 0.15, -0.06, 0.004, 0.12, 0, ST], ['s', 0.05, 0.215, -0.06, 0.011, 0, 0, RED, 2],
    ['b', 0.05, -0.13, 0.07, 0.016, 0.11, 0.02, ST, 0, 0, 0.5], ['b', -0.05, -0.13, 0.07, 0.016, 0.11, 0.02, ST, 0, 0, 0.5], ['n', 0.05, -0.19, 0.1, 0.012, 0.05, 0, 0xc8d0d8, 0, 0, Math.PI], ['n', -0.05, -0.19, 0.1, 0.012, 0.05, 0, 0xc8d0d8, 0, 0, Math.PI],
    ['c', 0, 0.12, 0, 0.022, 0.07, 0, D], ['t', 0, 0.165, 0, 0.27, 0.007, 0, NV], ['b', 0, 0.165, 0, 0.54, 0.008, 0.012, NV], ['b', 0, 0.165, 0, 0.012, 0.008, 0.54, NV]],
  droneRotor: [['b', 0, 0, 0, 0.5, 0.006, 0.04, 0xb4bec8], ['b', 0, 0, 0, 0.5, 0.006, 0.04, 0xb4bec8, 0, 2.094], ['b', 0, 0, 0, 0.5, 0.006, 0.04, 0xb4bec8, 0, 4.189], ['c', 0, 0, 0, 0.03, 0.03, 0, D]],
  bossCore: [['s', 0, 0, 0, 0.165, 0, 0, MG, 1.3], ['t', 0, 0, 0, 0.19, 0.02, 0, 0x2a1838], ['t', 0, 0, 0, 0.19, 0.02, 0, 0x2a1838, 0, 0, H], ['t', 0, 0, 0, 0.19, 0.02, 0, 0x2a1838, 0, 0, 0, H], ['s', 0, 0, 0.175, 0.055, 0, 0, WH, 3], ['t', 0, 0, 0.19, 0.07, 0.012, 0, 0x2a1838, 0, 0, H]],
  bossShellA: [['b', 0.29, 0, 0, 0.05, 0.34, 0.34, PL], ['b', -0.29, 0, 0, 0.05, 0.34, 0.34, PL], ['b', 0.32, 0, 0, 0.012, 0.2, 0.04, MG, 1.4], ['b', -0.32, 0, 0, 0.012, 0.2, 0.04, MG, 1.4], ['b', 0, 0.29, 0, 0.34, 0.05, 0.34, PL], ['b', 0, 0.32, 0, 0.16, 0.012, 0.16, 0x2a1838]],
  bossShellB: [['b', 0, 0, -0.29, 0.34, 0.34, 0.05, PL], ['b', 0, -0.29, 0, 0.34, 0.05, 0.34, PL], ['b', 0.13, 0, 0.29, 0.1, 0.34, 0.05, PL], ['b', -0.13, 0, 0.29, 0.1, 0.34, 0.05, PL], ['b', 0, 0, -0.32, 0.2, 0.04, 0.012, CY, 1.4], ['n', 0, -0.37, 0, 0.06, 0.12, 0, 0x2a1838, 0, 0, Math.PI]],
  bossRing: [['t', 0, 0, 0, 0.46, 0.02, 0, ST], ['t', 0, 0, 0, 0.46, 0.008, 0, MG, 1.2], ['s', 0.46, 0, 0, 0.045, 0, 0, MG, 2], ['s', -0.46, 0, 0, 0.045, 0, 0, MG, 2], ['s', 0, 0, 0.46, 0.045, 0, 0, CY, 2], ['s', 0, 0, -0.46, 0.045, 0, 0, CY, 2], ['b', 0.46, 0, 0, 0.07, 0.07, 0.07, D], ['b', -0.46, 0, 0, 0.07, 0.07, 0.07, D]],
  bossCable: [['c', 0, 0.3, 0, 0.025, 0.6, 0, D], ['c', 0.12, 0.33, -0.1, 0.015, 0.54, 0, D], ['c', -0.12, 0.33, -0.1, 0.015, 0.54, 0, D], ['c', 0, 0.58, 0, 0.14, 0.04, 0, NV]],
  spiderBody: [['s', 0, 0.03, -0.09, 0.12, 0.75, 1.3, 0x2b3038], ['b', 0, 0.115, -0.09, 0.03, 0.012, 0.2, OR, 1.2], ['b', 0.05, 0.1, -0.09, 0.012, 0.012, 0.14, OR, 1], ['b', -0.05, 0.1, -0.09, 0.012, 0.012, 0.14, OR, 1],
    ['s', 0, 0.02, 0.09, 0.075, 0.8, 1, 0x3a4250], ['s', 0.028, 0.05, 0.15, 0.017, 0, 0, RED, 2.5], ['s', -0.028, 0.05, 0.15, 0.017, 0, 0, RED, 2.5], ['s', 0.055, 0.035, 0.13, 0.012, 0, 0, RED, 2.5], ['s', -0.055, 0.035, 0.13, 0.012, 0, 0, RED, 2.5], ['s', 0.012, 0.075, 0.13, 0.009, 0, 0, RED, 2.5], ['s', -0.012, 0.075, 0.13, 0.009, 0, 0, RED, 2.5],
    ['n', 0.025, -0.03, 0.16, 0.012, 0.06, 0, 0xc8d0d8, 0, 0, 2.6], ['n', -0.025, -0.03, 0.16, 0.012, 0.06, 0, 0xc8d0d8, 0, 0, 2.6], ['n', 0, 0.02, -0.25, 0.025, 0.06, 0, D, 0, 0, -H]],
  spiderLegU: [['b', 0.09, 0, 0, 0.18, 0.024, 0.024, 0x3a4250], ['s', 0.18, 0, 0, 0.02, 0, 0, D]],
  spiderLegL: [['b', 0.11, 0, 0, 0.22, 0.018, 0.018, D], ['n', 0.235, 0, 0, 0.012, 0.04, 0, 0xc8d0d8, 0, 0, 0, -H]],
  turretBase: [['b', 0.13, 0.07, 0, 0.26, 0.03, 0.05, NV, 0, 0, 0, -0.35], ['b', 0.13, 0.07, 0, 0.26, 0.03, 0.05, NV, 0, 2.094, 0, -0.35], ['b', 0.13, 0.07, 0, 0.26, 0.03, 0.05, NV, 0, 4.189, 0, -0.35],
    ['c', 0, 0.2, 0, 0.05, 0.3, 0, D], ['c', 0, 0.13, 0, 0.09, 0.05, 0, NV], ['t', 0, 0.16, 0, 0.09, 0.012, 0, YE, 0.5], ['c', 0, 0.34, 0, 0.08, 0.03, 0, NV]],
  turretHead: [['b', 0, 0, -0.01, 0.2, 0.13, 0.24, 0x6a7480], ['b', 0, 0.075, -0.03, 0.16, 0.03, 0.18, 0x59626c], ['c', 0.055, -0.01, 0.2, 0.02, 0.22, 0, D, 0, 0, H], ['c', -0.055, -0.01, 0.2, 0.02, 0.22, 0, D, 0, 0, H],
    ['c', 0.055, -0.01, 0.315, 0.024, 0.02, 0, 0x101214, 0, 0, H], ['c', -0.055, -0.01, 0.315, 0.024, 0.02, 0, 0x101214, 0, 0, H], ['c', 0.135, -0.01, -0.03, 0.06, 0.06, 0, 0x4a5058, 0, 0, 0, H], ['s', 0, 0.045, 0.115, 0.022, 0, 0, RED, 2.4],
    ['b', -0.11, 0.02, -0.02, 0.02, 0.07, 0.12, YE, 0.3], ['c', -0.07, 0.15, -0.09, 0.004, 0.14, 0, ST]],
  turretLaser: [['b', 0, 0.045, 1.7, 0.004, 0.004, 3.1, RED, 1.6]],
  wardenPods: [['b', 0.44, 1.26, -0.02, 0.2, 0.2, 0.3, D], ['b', -0.44, 1.26, -0.02, 0.2, 0.2, 0.3, D], ['b', 0.44, 1.26, 0.135, 0.15, 0.15, 0.01, OR, 1.5], ['b', -0.44, 1.26, 0.135, 0.15, 0.15, 0.01, OR, 1.5], ['b', 0.33, 1.2, -0.02, 0.06, 0.06, 0.1, NV], ['b', -0.33, 1.2, -0.02, 0.06, 0.06, 0.1, NV]],
  vera: [['c', 0.05, 0.19, 0, 0.04, 0.38, 0, SUIT], ['c', -0.05, 0.19, 0, 0.04, 0.38, 0, SUIT], ['b', 0.05, 0.02, 0.02, 0.07, 0.04, 0.12, GLOVE], ['b', -0.05, 0.02, 0.02, 0.07, 0.04, 0.12, GLOVE],
    ['b', 0, 0.5, 0, 0.2, 0.26, 0.12, SUIT], ['b', 0, 0.5, -0.09, 0.16, 0.24, 0.08, 0x8a96a2], ['b', 0, 0.54, 0.062, 0.07, 0.05, 0.01, CY, 1.5], ['b', 0, 0.4, 0, 0.21, 0.03, 0.13, OR, 0.3],
    ['c', 0.135, 0.47, 0, 0.032, 0.28, 0, SUIT, 0, 0, 0, 0.12], ['c', -0.135, 0.47, 0, 0.032, 0.28, 0, SUIT, 0, 0, 0, -0.12], ['s', 0.15, 0.32, 0, 0.035, 0, 0, GLOVE], ['s', -0.15, 0.32, 0, 0.035, 0, 0, GLOVE],
    ['s', 0, 0.72, 0, 0.095, 0, 0, WH], ['s', 0, 0.72, 0.035, 0.075, 0.85, 0.9, OR, 0.9], ['t', 0, 0.635, 0, 0.07, 0.015, 0, 0x8a96a2]],
  wreckS: [['b', 0.05, 0.03, 0, 0.16, 0.06, 0.1, ST, 0, 0.5], ['b', -0.1, 0.03, 0.08, 0.1, 0.05, 0.12, D, 0, 1.2], ['b', 0.02, 0.025, -0.12, 0.09, 0.04, 0.07, NV, 0, 2], ['b', 0, 0.05, 0, 0.05, 0.03, 0.05, OR, 1.2]],
  wreckL: [['b', 0.1, 0.05, 0, 0.3, 0.1, 0.22, PL, 0, 0.4], ['b', -0.22, 0.04, 0.15, 0.2, 0.08, 0.2, D, 0, 1.1], ['b', 0.05, 0.04, -0.25, 0.18, 0.07, 0.14, ST, 0, 2.2], ['b', 0.25, 0.03, 0.2, 0.12, 0.05, 0.1, NV, 0, 0.9], ['b', 0, 0.09, 0, 0.08, 0.04, 0.08, MG, 1.6]],
  medkit: [['b', 0, 0, 0, 0.22, 0.16, 0.15, WH], ['b', 0, 0, 0, 0.226, 0.11, 0.04, RED, 0.5], ['b', 0, 0, 0, 0.226, 0.04, 0.11, RED, 0.5], ['b', 0, 0.085, 0, 0.08, 0.02, 0.03, D]],
  ammo: [['c', 0, 0, 0, 0.07, 0.2, 0, D], ['c', 0, 0, 0, 0.074, 0.11, 0, YE, 1.4], ['c', 0, 0.115, 0, 0.03, 0.03, 0, CY, 1.6], ['t', 0, 0.09, 0, 0.07, 0.008, 0, ST], ['t', 0, -0.09, 0, 0.07, 0.008, 0, ST]],
  armor: [['b', 0, 0.02, 0, 0.2, 0.22, 0.05, KB, 0.4], ['b', 0, 0.03, 0, 0.12, 0.14, 0.06, CY, 1.3], ['b', 0, -0.12, 0, 0.1, 0.06, 0.05, KB, 0.4]],
  keyR: [['b', 0, 0, 0, 0.2, 0.13, 0.024, RED, 1.5], ['b', -0.04, 0.02, 0, 0.07, 0.04, 0.03, WH, 1.2]],
  keyB: [['b', 0, 0, 0, 0.2, 0.13, 0.024, KB, 1.5], ['b', -0.04, 0.02, 0, 0.07, 0.04, 0.03, WH, 1.2]],
  rifle: [['b', 0, 0, 0, 0.06, 0.07, 0.4, ST], ['b', 0, 0, 0.1, 0.066, 0.04, 0.16, CY, 1.6], ['b', 0, -0.06, -0.12, 0.05, 0.1, 0.06, D]],
  plasma: [['b', 0, 0, 0, 0.12, 0.12, 0.36, 0x46544a], ['b', 0, 0, 0.05, 0.126, 0.126, 0.12, GR, 1.6], ['c', 0, 0, 0.19, 0.045, 0.04, 0, D, 0, 0, H]],
  scatter: [['b', 0, 0, -0.04, 0.07, 0.07, 0.2, 0x4a4038], ['c', 0.018, 0.01, 0.14, 0.017, 0.22, 0, GD, 0, 0, H], ['c', -0.018, 0.01, 0.14, 0.017, 0.22, 0, GD, 0, 0, H], ['b', 0, 0.04, -0.04, 0.03, 0.012, 0.1, OR, 1.5], ['b', 0, -0.06, -0.12, 0.045, 0.09, 0.05, D]],
  grenade: [['s', 0, 0, 0, 0.065, 0, 0, 0x3c5a3a], ['t', 0, 0, 0, 0.065, 0.01, 0, OR, 1.6], ['c', 0, 0.07, 0, 0.022, 0.035, 0, ST], ['b', 0.03, 0.08, 0, 0.05, 0.01, 0.015, ST]],
  chip: [['b', 0, 0, 0, 0.14, 0.14, 0.024, GR, 1.3], ['b', 0, 0, 0, 0.07, 0.07, 0.03, YE, 1.2]],
  canister: [['c', 0, 0.25, 0, 0.14, 0.5, 0, 0xc22a22], ['c', 0, 0.28, 0, 0.145, 0.1, 0, YE, 0.25], ['c', 0, 0.52, 0, 0.08, 0.04, 0, D], ['t', 0, 0.08, 0, 0.14, 0.012, 0, D], ['t', 0, 0.44, 0, 0.14, 0.012, 0, D]],
  crate: [['b', 0, 0.26, 0, 0.6, 0.52, 0.6, 0x4d5a66], ['b', 0, 0.26, 0, 0.61, 0.08, 0.61, OR, 0.2], ['b', 0, 0.525, 0, 0.54, 0.02, 0.54, D], ['b', 0.28, 0.26, 0.28, 0.06, 0.53, 0.06, NV], ['b', -0.28, 0.26, 0.28, 0.06, 0.53, 0.06, NV], ['b', 0.28, 0.26, -0.28, 0.06, 0.53, 0.06, NV], ['b', -0.28, 0.26, -0.28, 0.06, 0.53, 0.06, NV]],
  terminal: [['b', 0, 0.3, 0, 0.5, 0.6, 0.34, NV], ['b', 0, 0.7, -0.05, 0.46, 0.3, 0.06, D], ['b', 0, 0.7, -0.015, 0.4, 0.24, 0.01, CY, 1.6], ['b', 0, 0.61, 0.08, 0.36, 0.02, 0.14, ST], ['b', 0.12, 0.625, 0.08, 0.05, 0.012, 0.05, GR, 1.8], ['b', -0.1, 0.625, 0.08, 0.05, 0.012, 0.05, YE, 1.5]],
  console: [['b', 0, 0.22, 0, 0.84, 0.44, 0.4, 0x3a424c], ['b', 0, 0.46, 0.03, 0.84, 0.04, 0.46, D], ['b', 0, 0.6, -0.12, 0.74, 0.3, 0.03, D, 0, 0, -0.35], ['b', 0, 0.605, -0.1, 0.66, 0.24, 0.01, CY, 1.1, 0, -0.35],
    ['b', -0.24, 0.487, 0.12, 0.2, 0.012, 0.12, ST], ['b', 0.1, 0.487, 0.12, 0.05, 0.012, 0.05, RED, 1.6], ['b', 0.2, 0.487, 0.12, 0.05, 0.012, 0.05, GR, 1.6], ['b', 0.3, 0.487, 0.12, 0.05, 0.012, 0.05, YE, 1.6], ['b', 0, 0.06, 0.205, 0.7, 0.03, 0.01, CY, 0.6]],
  plant: [['b', 0, 0.16, 0, 0.62, 0.32, 0.62, 0x4a525c], ['b', 0, 0.3, 0, 0.56, 0.04, 0.56, 0x2a1c12], ['b', 0, 0.1, 0.312, 0.5, 0.02, 0.01, GR, 1.2], ['b', 0, 0.1, -0.312, 0.5, 0.02, 0.01, GR, 1.2],
    ['c', 0, 0.45, 0, 0.018, 0.3, 0, 0x2f6a2a], ['i', 0, 0.66, 0, 0.17, 0, 0, 0x2f8a3a], ['i', 0.14, 0.52, 0.08, 0.12, 0, 0, 0x3fae4a], ['i', -0.13, 0.55, -0.06, 0.13, 0, 0, 0x2a7a36], ['i', 0.02, 0.5, -0.16, 0.1, 0, 0, 0x4abf52], ['i', -0.06, 0.5, 0.16, 0.1, 0, 0, 0x3a9a44], ['s', 0.1, 0.7, 0.1, 0.025, 0, 0, RED, 0.5]],
  bunk: [['b', 0, 0.1, 0, 0.56, 0.2, 0.92, 0x4a525c], ['b', 0, 0.23, 0, 0.52, 0.07, 0.88, 0xc8ced6], ['b', 0, 0.275, 0.1, 0.53, 0.03, 0.62, 0x35508a], ['b', 0, 0.29, -0.33, 0.36, 0.05, 0.18, WH], ['b', 0, 0.3, -0.455, 0.56, 0.6, 0.03, 0x3a424c], ['b', 0.2, 0.52, -0.435, 0.08, 0.04, 0.012, YE, 1.3]],
  locker: [['b', 0, 0.47, 0, 0.5, 0.94, 0.36, 0x5b6874], ['b', 0, 0.47, 0.182, 0.012, 0.9, 0.006, D], ['b', -0.125, 0.75, 0.182, 0.16, 0.012, 0.006, D], ['b', -0.125, 0.71, 0.182, 0.16, 0.012, 0.006, D], ['b', 0.125, 0.75, 0.182, 0.16, 0.012, 0.006, D], ['b', 0.125, 0.71, 0.182, 0.16, 0.012, 0.006, D],
    ['b', -0.04, 0.45, 0.19, 0.016, 0.08, 0.016, ST], ['b', 0.04, 0.45, 0.19, 0.016, 0.08, 0.016, ST], ['b', 0.2, 0.86, 0.182, 0.03, 0.03, 0.006, GR, 1.8], ['b', 0, 0.95, 0, 0.52, 0.02, 0.38, NV]],
  pillar: [['c', 0, 0.5, 0, 0.065, 0.84, 0, CY, 2.2], ['c', 0, 0.04, 0, 0.17, 0.08, 0, D], ['c', 0, 0.96, 0, 0.17, 0.08, 0, D], ['b', 0.11, 0.5, 0.11, 0.03, 0.84, 0.03, D], ['b', -0.11, 0.5, 0.11, 0.03, 0.84, 0.03, D], ['b', 0.11, 0.5, -0.11, 0.03, 0.84, 0.03, D], ['b', -0.11, 0.5, -0.11, 0.03, 0.84, 0.03, D], ['t', 0, 0.3, 0, 0.16, 0.01, 0, NV], ['t', 0, 0.7, 0, 0.16, 0.01, 0, NV]],
  pipe: [['c', 0, 0, 0, 0.045, 1, 0, 0x5a646e], ['c', 0, 0.3, 0, 0.055, 0.05, 0, 0x8a6a2a], ['c', 0, -0.3, 0, 0.055, 0.05, 0, 0x8a6a2a]],
  // kézben tartott fegyverek (előre: +Z), kézzel együtt
  gun0: [['b', 0, -0.03, -0.02, 0.044, 0.05, 0.15, GD], ['c', 0, -0.012, 0.13, 0.012, 0.16, 0, GM, 0, 0, H], ['c', 0, -0.012, 0.2, 0.02, 0.012, 0, GD, 0, 0, H], ['n', 0.018, -0.012, 0.235, 0.006, 0.06, 0, CY, 1.6, 0, H], ['n', -0.018, -0.012, 0.235, 0.006, 0.06, 0, CY, 1.6, 0, H],
    ['b', 0, 0.002, 0.0, 0.03, 0.012, 0.08, CY, 1.2], ['b', 0, -0.075, -0.05, 0.036, 0.07, 0.04, GD]].concat(hand(-0.075, -0.05)),
  gun1: [['b', 0, 0, 0.04, 0.042, 0.058, 0.18, GM], ['b', 0, 0.005, 0.045, 0.046, 0.02, 0.12, GD], ['b', 0, -0.058, -0.02, 0.038, 0.085, 0.044, GD, 0, 0, 0.18], ['b', 0, 0.036, 0.075, 0.01, 0.008, 0.08, RED, 1.5], ['c', 0, 0.002, 0.14, 0.013, 0.03, 0, GD, 0, 0, H],
    ['b', 0, 0.036, -0.035, 0.014, 0.012, 0.014, GD], ['b', 0, -0.026, 0.02, 0.012, 0.03, 0.05, GD], ['c', 0, 0.002, 0.157, 0.008, 0.006, 0, RED, 2, 0, H]].concat(hand(-0.065, -0.025)),
  gun2: [['b', 0, -0.008, 0.05, 0.056, 0.075, 0.3, GM], ['b', 0, -0.07, -0.04, 0.042, 0.085, 0.048, GD, 0, 0, 0.15], ['c', 0, -0.002, 0.26, 0.014, 0.14, 0, GD, 0, 0, H], ['b', 0, -0.002, 0.2, 0.062, 0.05, 0.06, GD], ['b', 0, 0.034, 0.05, 0.03, 0.01, 0.16, CY, 1.4],
    ['b', 0, -0.07, 0.09, 0.03, 0.09, 0.04, GD, 0, 0, -0.12], ['b', 0, 0.045, -0.06, 0.02, 0.022, 0.03, GD], ['b', 0, 0.045, 0.15, 0.012, 0.022, 0.012, GD], ['b', 0, -0.01, -0.14, 0.05, 0.06, 0.1, GD], ['b', 0.03, -0.008, 0.02, 0.004, 0.03, 0.1, CY, 1]].concat(hand(-0.075, -0.045)),
  gun3: [['b', 0, -0.02, 0.05, 0.1, 0.11, 0.26, 0x46544a], ['b', 0, -0.1, -0.04, 0.046, 0.085, 0.055, GD, 0, 0, 0.15], ['c', 0, -0.02, 0.21, 0.045, 0.08, 0, GD, 0, 0, H], ['c', 0, -0.02, 0.252, 0.03, 0.012, 0, GR, 2, 0, H],
    ['c', 0.058, -0.02, 0.05, 0.022, 0.16, 0, GR, 1.3, 0, H], ['c', -0.058, -0.02, 0.05, 0.022, 0.16, 0, GR, 1.3, 0, H], ['b', 0, 0.04, 0.03, 0.05, 0.014, 0.16, GD], ['t', 0, -0.02, 0.15, 0.052, 0.008, 0, GM, 0, 0, H], ['b', 0, -0.02, -0.11, 0.08, 0.08, 0.06, GD]].concat(hand(-0.105, -0.05)),
  gun4: [['b', 0, -0.012, 0.01, 0.07, 0.07, 0.2, 0x4a4038], ['c', 0.019, 0, 0.2, 0.017, 0.22, 0, GD, 0, 0, H], ['c', -0.019, 0, 0.2, 0.017, 0.22, 0, GD, 0, 0, H], ['b', 0, -0.045, 0.16, 0.055, 0.03, 0.1, 0x7a5a3a], ['b', 0, -0.075, -0.06, 0.04, 0.085, 0.046, GD, 0, 0, 0.2],
    ['b', 0, 0.028, 0.0, 0.03, 0.01, 0.12, OR, 1.4], ['b', 0, -0.012, -0.13, 0.05, 0.055, 0.1, 0x7a5a3a], ['c', 0.019, 0, 0.312, 0.012, 0.006, 0, OR, 1.6, 0, H], ['c', -0.019, 0, 0.312, 0.012, 0.006, 0, OR, 1.6, 0, H]].concat(hand(-0.08, -0.065)),
  flash: [['i', 0, 0, 0, 0.035, 0, 0, WH, 3]]
};
Object.assign(MODELS, {
  log: [['b', 0, 0, 0, 0.16, 0.11, 0.015, 0x1c2028], ['b', 0, 0, 0.009, 0.14, 0.09, 0.004, 0x7dffb0, 1.8]],
  flame: [['b', 0, 0, 0, 0.06, 0.07, 0.34, 0x4a4038], ['c', 0, -0.07, -0.02, 0.045, 0.2, 0, 0xd9541e, 0, 0, H], ['b', 0, 0.01, 0.2, 0.03, 0.03, 0.08, 0xff8a2a, 1.6]],
  gun6: [['b', 0, -0.005, 0.03, 0.06, 0.07, 0.3, 0x4a4038], ['c', 0, -0.075, 0.02, 0.04, 0.22, 0, 0xd9541e, 0, 0, H], ['c', 0, 0, 0.24, 0.022, 0.14, 0, 0x1c2028, 0, 0, H], ['b', 0, 0.0, 0.315, 0.02, 0.02, 0.012, 0xff8a2a, 2.2], ['b', 0, -0.075, -0.07, 0.04, 0.085, 0.046, 0x1c2028, 0, 0, 0.2]],
  kamiCore: [['s', 0, 0, 0, 0.05, 0, 0, 0xff3a2a, 2.4]],
  elite1: [['b', 0, 0, 0, 0.09, 0.09, 0.09, 0x4de8ff, 2.5]], elite2: [['b', 0, 0, 0, 0.09, 0.09, 0.09, 0xffd23a, 2.5]], elite3: [['b', 0, 0, 0, 0.09, 0.09, 0.09, 0xff5a2a, 2.5]],
  switch: [['b', 0, 0.35, 0, 0.3, 0.7, 0.24, 0x39424d], ['b', 0, 0.78, 0.02, 0.22, 0.18, 0.2, 0x1c2028], ['b', 0, 0.78, 0.125, 0.14, 0.1, 0.01, 0xffd23a, 2.2], ['b', 0, 0.5, 0.125, 0.05, 0.16, 0.02, 0xffd23a, 1.2]],
  shieldPlate: [['b', 0, 0.46, 0.36, 0.56, 0.7, 0.02, 0x3fbf8c, 0.45], ['b', 0, 0.46, 0.35, 0.64, 0.78, 0.02, 0x1d3a30], ['b', 0, 0.46, 0.372, 0.06, 0.44, 0.005, 0xbfffe2, 1.4]],
  sniperLaser: [['b', 0, 0.62, 5.2, 0.006, 0.006, 10, RED, 2.2]],
  gate: [['b', -0.46, 0.5, 0, 0.07, 1, 0.1, 0x39424d], ['b', 0.46, 0.5, 0, 0.07, 1, 0.1, 0x39424d], ['b', 0, 0.5, -0.46, 0.1, 1, 0.07, 0x39424d], ['b', 0, 0.5, 0.46, 0.1, 1, 0.07, 0x39424d]],
  gateBeams: [['b', 0, 0.2, 0, 0.9, 0.035, 0.035, RED, 2.4], ['b', 0, 0.5, 0, 0.9, 0.035, 0.035, RED, 2.4], ['b', 0, 0.8, 0, 0.9, 0.035, 0.035, RED, 2.4], ['b', 0, 0.2, 0, 0.035, 0.035, 0.9, RED, 2.4], ['b', 0, 0.5, 0, 0.035, 0.035, 0.9, RED, 2.4], ['b', 0, 0.8, 0, 0.035, 0.035, 0.9, RED, 2.4]],
  rail: [['b', 0, 0, 0, 0.05, 0.06, 0.46, 0x2a2f3a], ['b', 0, 0.03, 0.06, 0.02, 0.02, 0.4, 0xb38cff, 1.8], ['b', 0, -0.05, -0.14, 0.045, 0.1, 0.06, 0x1c2028]],
  gun5: [['b', 0, -0.01, 0.03, 0.058, 0.07, 0.28, 0x2a2f3a], ['b', 0.03, 0.012, 0.13, 0.01, 0.018, 0.3, 0x8a96a2], ['b', -0.03, 0.012, 0.13, 0.01, 0.018, 0.3, 0x8a96a2], ['b', 0, 0.012, 0.12, 0.018, 0.012, 0.27, 0xb38cff, 2], ['b', 0, -0.075, -0.06, 0.04, 0.085, 0.046, 0x1c2028, 0, 0, 0.2]]
});
function mk(name, shadow) { return model(name, MODELS[name], shadow); }

/* ---------- betöltés ---------- */
async function init(canvas, isTouch, onProgress) {
  touch = isTouch;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { renderer = null; return false; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05080c, 0.07);
  camera = new THREE.PerspectiveCamera(68, 1, 0.02, 80);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  hemi = new THREE.HemisphereLight(0xffffff, 0x202020, 0.5);
  scene.add(hemi);

  // zseblámpa a játékos kezében: ez vet árnyékot
  flashlight = new THREE.SpotLight(0xfff0dd, 3.2, 14, 0.6, 0.6, 1.2);
  flashlight.shadow.mapSize.set(1024, 1024);
  flashlight.shadow.camera.near = 0.1; flashlight.shadow.camera.far = 14;
  flashlight.shadow.bias = -0.003;
  flashlight.position.set(0.1, -0.04, -0.45);
  camera.add(flashlight); camera.add(flashlight.target);
  flashlight.target.position.set(0.06, 0, -2);
  for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffffff, 0, 6, 1.4); lightPool.push(l); scene.add(l); }

  if (onProgress) onProgress(0.15);
  await makeMaterials();
  if (onProgress) onProgress(0.4);
  // környezeti térkép (CC0, Poly Haven): ettől tükröződnek a fémes felületek
  try {
    const hdr = await new RGBELoader().loadAsync('assets/env.hdr');
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = 0.32;
    hdr.dispose(); pm.dispose();
  } catch (e) { console.warn('A környezeti térkép nem töltődött be.', e); }
  coneMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  if (onProgress) onProgress(0.45);

  // animált robot (CC0, Quaternius): őrrobot és nehézgép alapja
  try {
    const gltf = await new GLTFLoader().loadAsync('assets/robot.glb', ev => { if (onProgress && ev.total) onProgress(0.45 + 0.45 * ev.loaded / ev.total); });
    robotSrc = gltf.scene; robotClips = gltf.animations;
    const box = new THREE.Box3().setFromObject(robotSrc);
    robotHeight = Math.max(0.001, box.max.y - box.min.y);
  } catch (e) { console.warn('A robotmodell nem töltődött be, egyszerű modell lesz helyette.', e); robotSrc = null; }

  // kézben tartott fegyverek
  viewGun = new THREE.Group();
  viewGun.scale.setScalar(0.36);
  camera.add(viewGun);
  const fill = new THREE.PointLight(0xdfe8ff, 0.35, 3, 1.2); // halvány derítés a kéz és a közeli tárgyak miatt
  fill.position.set(0, 0.1, 0.1); camera.add(fill);
  for (let i = 0; i < 7; i++) { const g = mk('gun' + i); g.visible = false; g.rotation.y = Math.PI; viewGun.add(g); gunModels.push(g); }
  const mf = mk('flash'); mf.visible = false; viewGun.add(mf); viewGun.userData.flash = mf;

  // szikrák és lövedékek egyetlen példányosított hálóban
  parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 300);
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parts.setColorAt(0, tmpC.set(0xffffff));
  parts.frustumCulled = false;
  scene.add(parts);
  // lövésnyomok a falakon
  {
    const dc = document.createElement('canvas'); dc.width = dc.height = 64;
    const dg = dc.getContext('2d'), gr2 = dg.createRadialGradient(32, 32, 1, 32, 32, 31);
    gr2.addColorStop(0, 'rgba(0,0,0,0.95)'); gr2.addColorStop(0.25, 'rgba(8,6,5,0.85)'); gr2.addColorStop(0.6, 'rgba(20,16,14,0.35)'); gr2.addColorStop(1, 'rgba(0,0,0,0)');
    dg.fillStyle = gr2; dg.fillRect(0, 0, 64, 64);
    decalMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 80);
    decalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); decalMesh.frustumCulled = false; decalMesh.count = 0;
    scene.add(decalMesh);
  }
  tracer = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  tracer.visible = false; scene.add(tracer);

  // puha árnyékfolt a szereplők alá
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  blobGeo = new THREE.PlaneGeometry(1, 1); blobGeo.rotateX(-Math.PI / 2);
  blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false });

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  try { gtao = new GTAOPass(scene, camera, 256, 256); gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12 }); gtao.enabled = false; composer.addPass(gtao); } catch (e) { gtao = null; }
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  fxaa = new ShaderPass(FXAAShader);
  composer.addPass(fxaa);
  if (onProgress) onProgress(1);
  return true;
}
function setQuality(q) {
  quality = q === 'low' ? 'low' : q === 'ultra' ? 'ultra' : 'high';
  if (!renderer) return;
  flashlight.castShadow = quality !== 'low';
  if (gtao) gtao.enabled = quality === 'ultra';
  resize();
}
let resScale = 1, fovSet = 68, fovBase = 68, fovKick = 0;
function setFov(v) { fovSet = Math.max(55, Math.min(95, +v || 68)); resize(); }
function setScale(s) { s = Math.max(0.55, Math.min(1, s)); if (s === resScale) return; resScale = s; resize(); }
function resize() {
  if (!renderer) return;
  const cv = renderer.domElement, cap = quality === 'low' ? 1 : (touch ? 1.5 : 2);
  const dpr = Math.min(window.devicePixelRatio || 1, cap) * resScale;
  const w = Math.max(2, cv.clientWidth), h = Math.max(2, cv.clientHeight);

  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
  composer.setPixelRatio(dpr); composer.setSize(w, h);
  fxaa.material.uniforms.resolution.value.set(1 / (w * dpr), 1 / (h * dpr));
  const asp = w / h;
  camera.aspect = asp;
  fovBase = asp < 1.2 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(fovSet * Math.PI / 360) * 1.2 / asp)) : fovSet;
  camera.fov = fovBase + fovKick;
  camera.updateProjectionMatrix();
}

/* ---------- pálya: geometria, sütött fények, díszletek ---------- */
function disposeGroup(g) {
  g.traverse(o => { if (o.geometry && o.userData.own) o.geometry.dispose(); });
  scene.remove(g);
}
function buildLevel(L, theme) {
  if (!renderer) return;
  if (levelGroup) disposeGroup(levelGroup);
  if (dynGroup) scene.remove(dynGroup);
  vis.clear(); doors = []; veraObj = null;
  levelGroup = new THREE.Group(); dynGroup = new THREE.Group();
  scene.add(levelGroup); scene.add(dynGroup);
  theme = theme || { amb: [0.18, 0.2, 0.24], lamp: [0.8, 0.9, 1], fog: [0.02, 0.03, 0.045] };
  scene.fog.color.setRGB(theme.fog[0] * 0.6, theme.fog[1] * 0.6, theme.fog[2] * 0.6);
  scene.background = scene.fog.color;
  hemi.color.setRGB(theme.lamp[0], theme.lamp[1], theme.lamp[2]); baseHemi.copy(hemi.color);
  hemi.groundColor.setRGB(theme.amb[0] * 0.5, theme.amb[1] * 0.5, theme.amb[2] * 0.5);
  hemi.intensity = 0.55;

  const w = L.w, h = L.h, map = L.map;
  const solid = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return true; const t = map[y * w + x]; return t >= 1 && t <= T_EXIT; };
  // a nagy termek belseje magasabb (a játék számolja ki: L.hi)
  const HI = theme.high || HIGH;
  const hgt = (x, y) => (x > 0 && y > 0 && x < w && y < h && L.hi && L.hi[y * w + x]) ? HI : 1;

  const lights = [], lamp = new Uint8Array(w * h), LI = 0.5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, t = map[i];
    if (t === 0 && x % 3 === 1 && y % 3 === 1) { lamp[i] = 1; lights.push([x + 0.5, hgt(x, y) - 0.1, y + 0.5, theme.lamp[0] * LI, theme.lamp[1] * LI, theme.lamp[2] * LI, 5 + (hgt(x, y) - 1) * 2.2]); }
    else if (t === T_DOOR_R) lights.push([x + 0.5, 0.5, y + 0.5, 0.6, 0.08, 0.06, 2.8]);
    else if (t === T_DOOR_B) lights.push([x + 0.5, 0.5, y + 0.5, 0.08, 0.22, 0.7, 2.8]);
    else if (t === T_DOOR_T) lights.push([x + 0.5, 0.5, y + 0.5, 0.6, 0.45, 0.06, 2.8]);
    else if (t === T_EXIT) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!solid(x + dx, y + dy)) lights.push([x + 0.5 + dx * 0.8, 0.5, y + 0.5 + dy * 0.8, 0.1, 0.65, 0.22, 3.6]);
  }
  for (const it of L.items) if (it.type === 'pillar') lights.push([it.x, 0.5, it.y, 0.18, 0.6, 0.75, 4.2]);
  for (const it of L.items) if (it.type === 'switch') lights.push([it.x, 0.7, it.y, 0.6, 0.45, 0.08, 2.4]);
  for (const it of L.items) if (it.type === 'terminal') lights.push([it.x, 0.7, it.y, 0.12, 0.45, 0.55, 2.6]);
  const clear = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.hypot(dx, dz) / 0.15);
    for (let i = 1; i < n; i++) if (solid(Math.floor(x0 + dx * i / n), Math.floor(z0 + dz * i / n))) return false;
    return true;
  };
  const out = [0, 0, 0], AMB = 0.35;
  const bake = (px, py, pz, nx, ny, nz, tx, tz) => {
    let r = theme.amb[0] * AMB, g = theme.amb[1] * AMB, b = theme.amb[2] * AMB;
    const sx = px * 0.8 + tx * 0.2, sz = pz * 0.8 + tz * 0.2;
    for (const l of lights) {
      const dx = l[0] - px, dy = l[1] - py, dz = l[2] - pz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= l[6] || !clear(l[0], l[2], sx, sz)) continue;
      let a = 1 - d / l[6];
      a *= a * Math.max(0.3, (dx * nx + dy * ny + dz * nz) / Math.max(d, 0.001));
      r += l[3] * a; g += l[4] * a; b += l[5] * a;
    }
    out[0] = r; out[1] = g; out[2] = b;
  };
  const groups = {};
  const arr = k => groups[k] || (groups[k] = { p: [], n: [], u: [], b: [] });
  const corner = (cx, cz) => (solid(cx - 1, cz - 1) ? 1 : 0) + (solid(cx, cz - 1) ? 1 : 0) + (solid(cx - 1, cz) ? 1 : 0) + (solid(cx, cz) ? 1 : 0);
  const V = (a, x, y, z, nx, ny, nz, u, v, ao, tx, tz) => {
    bake(x, y, z, nx, ny, nz, tx, tz);
    a.p.push(x, y, z); a.n.push(nx, ny, nz); a.u.push(u, v); a.b.push(out[0] * ao, out[1] * ao, out[2] * ao);
  };
  // függőleges négyszög az (ax,az)–(bx,bz) él mentén, y0-tól y1-ig, n normálissal
  const wall = (a, ax, az, bx, bz, y0, y1, nx, nz, aoA, aoB, tx, tz) => {
    const q = [[ax, y1, az, 0, 1 - y1, aoA * 0.9], [bx, y1, bz, 1, 1 - y1, aoB * 0.9], [bx, y0, bz, 1, 1 - y0, aoB * 0.8], [ax, y0, az, 0, 1 - y0, aoA * 0.8]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const p = q[k]; V(a, p[0], p[1], p[2], nx, 0, nz, p[3], p[4], p[5], tx, tz); }
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (solid(x, y)) continue;
    const i = y * w + x, tx = x + 0.5, tz = y + 0.5, ch = hgt(x, y);
    const cs = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
    const fl = arr('floor'), ce = arr(lamp[i] ? 'lamp' : 'ceil');
    for (const k of [0, 2, 1, 0, 3, 2]) { const cx = cs[k][0], cz = cs[k][1]; V(fl, cx, 0, cz, 0, 1, 0, cx, -cz, 1 - 0.19 * corner(cx, cz), tx, tz); }
    for (const k of [0, 1, 2, 0, 2, 3]) { const cx = cs[k][0], cz = cs[k][1]; V(ce, cx, ch, cz, 0, -1, 0, cx, cz, ch > 1 ? 1 : 1 - 0.19 * corner(cx, cz), tx, tz); }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = -dx, nz = -dz, Tx = -nz, Tz = nx, cx = tx + dx * 0.5, cz = tz + dz * 0.5;
      const ax = cx - Tx * 0.5, az = cz - Tz * 0.5, bx = cx + Tx * 0.5, bz = cz + Tz * 0.5;
      if (solid(x + dx, y + dz)) {
        const inb = x + dx >= 0 && y + dz >= 0 && x + dx < w && y + dz < h;
        const aoA = corner(Math.round(ax), Math.round(az)) >= 3 ? 0.6 : 1, aoB = corner(Math.round(bx), Math.round(bz)) >= 3 ? 0.6 : 1;
        wall(arr(inb ? map[(y + dz) * w + x + dx] : 1), ax, az, bx, bz, 0, 1, nx, nz, aoA, aoB, tx, tz);
      } else if (hgt(x + dx, y + dz) < ch) wall(arr('edge'), ax, az, bx, bz, 1, ch, nx, nz, 0.8, 0.8, tx, tz);
    }
  }
  for (const k in groups) {
    const a = groups[k], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(a.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(a.u, 2));
    g.setAttribute('bake', new THREE.Float32BufferAttribute(a.b, 3));
    const m = new THREE.Mesh(g, mats[k] || mats[1]);
    m.userData.own = true; m.castShadow = true; m.receiveShadow = true;
    levelGroup.add(m);
  }

  // halvány fénykúp a mennyezeti lámpák alatt
  if (coneMat) {
    const cones = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!lamp[y * w + x]) continue;
      const ch = hgt(x, y), cg = new THREE.CylinderGeometry(0.1, 0.5 + (ch - 1) * 0.25, ch - 0.04, 14, 1, true);
      const pos = cg.attributes.position, cc = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { const k = pos.getY(i) > 0 ? 0.06 : 0; cc[i * 3] = theme.lamp[0] * k; cc[i * 3 + 1] = theme.lamp[1] * k; cc[i * 3 + 2] = theme.lamp[2] * k; }
      cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      cg.translate(x + 0.5, ch / 2 - 0.01, y + 0.5);
      cones.push(cg);
    }
    if (cones.length) { const cm = new THREE.Mesh(mergeGeometries(cones), coneMat); cm.userData.own = true; cm.renderOrder = 2; levelGroup.add(cm); }
  }

  // ajtók: saját, csúszó lapok
  const dGeo = new THREE.BoxGeometry(1, 1, 0.14);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (map[i] < 10) continue;
    const alongX = (solid(x - 1, y) ? 1 : 0) + (solid(x + 1, y) ? 1 : 0) >= (solid(x, y - 1) ? 1 : 0) + (solid(x, y + 1) ? 1 : 0);
    const dm = mats[map[i]], em = mats.edge;
    const m = new THREE.Mesh(dGeo, [em, em, em, em, dm, dm]);
    m.castShadow = true; m.receiveShadow = true;
    if (!alongX) m.rotation.y = Math.PI / 2;
    levelGroup.add(m);
    doors.push({ i, x, y, alongX, m });
  }

  // díszlet: csövek a folyosók mennyezetén (a pálya adataiból, mindig ugyanoda)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (map[y * w + x] !== 0 || hgt(x, y) > 1) continue;
    const ns = solid(x, y - 1) && solid(x, y + 1), ew = solid(x - 1, y) && solid(x + 1, y);
    if (ns === ew) continue;
    const p = mk('pipe');
    p.rotation.set(ew ? Math.PI / 2 : 0, 0, ew ? 0 : Math.PI / 2);
    p.position.set(x + 0.5 + (ew ? 0.32 : 0), 0.92, y + 0.5 + (ew ? 0 : 0.32));
    levelGroup.add(p);
  }
}

/* ---------- szereplők és tárgyak ---------- */
const ROBOT = {
  guard: { h: 0.82, wide: 1, tint: 0x3f6ea8, eye: 0xff3030 },
  mech: { h: 0.98, wide: 1.28, tint: 0xa8452f, eye: 0xff9a2e },
  warden: { h: 1.5, wide: 1.2, tint: 0x3a3f4a, eye: 0xffd23a },
  shield: { h: 0.9, wide: 1.2, tint: 0x2f7a5c, eye: 0x7affc1 },
  sniper: { h: 0.88, wide: 0.82, tint: 0x6a3f8f, eye: 0xff2a6a },
  healer: { h: 0.8, wide: 0.95, tint: 0xcfe8dc, eye: 0x3dff9a },
  mate: { h: 0.84, wide: 0.9, tint: 0x18c9b0, eye: 0x9affff } // a társ (kétjátékos mód)
};
function makeRobot(type) {
  const cfg = ROBOT[type], g = new THREE.Group();
  if (!robotSrc) { // tartalék, ha a modellfájl nem érhető el
    const W = 0.3 * cfg.wide, Hh = cfg.h;
    g.add(model('fallback_' + type, [['b', 0, Hh * 0.58, 0, W, Hh * 0.4, 0.2, cfg.tint], ['b', 0, Hh * 0.88, 0, W * 0.6, Hh * 0.2, 0.18, 0x8a96a2], ['b', 0, Hh * 0.9, 0.095, W * 0.4, 0.03, 0.01, cfg.eye, 2],
      ['b', W * 0.3, Hh * 0.19, 0, W * 0.3, Hh * 0.38, 0.12, 0x39424d], ['b', -W * 0.3, Hh * 0.19, 0, W * 0.3, Hh * 0.38, 0.12, 0x39424d], ['b', W * 0.7, Hh * 0.55, 0, W * 0.25, Hh * 0.4, 0.1, 0x39424d], ['b', -W * 0.7, Hh * 0.55, 0, W * 0.25, Hh * 0.4, 0.1, 0x39424d]], true));
    g.userData = { robot: false }; return g;
  }
  const r = cloneSkinned(robotSrc), s = cfg.h / robotHeight, own = [];
  r.scale.set(s * cfg.wide, s, s * cfg.wide);
  r.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    o.material = o.material.clone(); own.push(o.material);
    if (o.material.name === 'Main') o.material.color.set(cfg.tint);
    else if (o.material.name === 'Black') { o.material.emissive.set(cfg.eye); o.material.emissiveIntensity = 0.8; }
    o.material.roughness = 0.55; o.material.metalness = 0.2;
    if (o.morphTargetDictionary && o.morphTargetDictionary.Angry !== undefined) o.morphTargetInfluences[o.morphTargetDictionary.Angry] = 1;
  });
  g.add(r);
  const mixer = new THREE.AnimationMixer(r), acts = {};
  for (const name of ['Idle', 'Walking', 'Running', 'Punch', 'Jump', 'Death', 'No']) {
    const clip = THREE.AnimationClip.findByName(robotClips, name);
    if (!clip) continue;
    const a = mixer.clipAction(clip);
    if (name !== 'Idle' && name !== 'Walking' && name !== 'Running') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    acts[name] = a;
  }
  g.userData = { robot: true, mixer, acts, cur: null, own };
  return g;
}
function play(u, name, fade, speed) {
  const a = u.acts[name];
  if (!a || u.cur === name) return;
  const prev = u.acts[u.cur];
  a.reset(); a.timeScale = speed || 1; a.play();
  if (prev) prev.crossFadeTo(a, fade, false); else a.fadeIn(fade);
  u.cur = name;
}
function blob(size) { const b = new THREE.Mesh(blobGeo, blobMat); b.scale.set(size, 1, size); b.position.y = 0.012; b.renderOrder = 1; return b; }
function makeEnemy(e) {
  const g = new THREE.Group();
  let body;
  if (ROBOT[e.type]) {
    body = makeRobot(e.type); g.add(body); g.add(blob(e.type === 'warden' ? 1.5 : e.type === 'mech' ? 0.95 : 0.7));
    if (e.type === 'warden') body.add(mk('wardenPods', true));
    if (e.type === 'shield') { const pl = mk('shieldPlate'); body.add(pl); body.userData.plate = pl; }
    if (e.type === 'sniper') { const ls = mk('sniperLaser'); ls.visible = false; body.add(ls); body.userData.sl = ls; }
  } else if (e.type === 'drone' || e.type === 'kami') {
    body = new THREE.Group(); body.add(mk('droneBody', true));
    if (e.type === 'kami') { body.add(mk('kamiCore')); body.scale.setScalar(0.62); }
    const r = mk('droneRotor'); r.position.y = 0.165; body.add(r); body.userData.rotor = r;
    g.add(body); g.add(blob(0.5));
  } else if (e.type === 'boss') {
    body = new THREE.Group(); body.add(mk('bossCore', true));
    const a = mk('bossShellA', true), b = mk('bossShellB', true), r1 = mk('bossRing'), r2 = mk('bossRing');
    r2.rotation.z = 1.1; r2.scale.setScalar(0.86);
    body.add(a); body.add(b); body.add(r1); body.add(r2);
    body.userData.rings = [r1, r2]; body.userData.shA = a; body.userData.shB = b;
    g.add(body); const cb = mk('bossCable'); cb.position.y = 0.72; g.add(cb); g.userData.cable = cb; g.add(blob(1.1));
  } else if (e.type === 'spider') {
    body = new THREE.Group(); body.add(mk('spiderBody', true));
    const legs = [];
    for (let k = 0; k < 8; k++) { // ízelt lábak: comb + térdtől lefelé külön forog
      const side = k < 4 ? 1 : -1, leg = new THREE.Group(), knee = new THREE.Group();
      leg.add(mk('spiderLegU')); knee.position.x = 0.18; knee.add(mk('spiderLegL')); leg.add(knee);
      leg.position.set(side * 0.05, 0.03, 0.06 - (k % 4) * 0.035);
      leg.userData = { base: side > 0 ? 0.85 - (k % 4) * 0.55 : Math.PI - 0.85 + (k % 4) * 0.55, knee, ph: (k % 2) * Math.PI + (k % 4) * 0.4 };
      body.add(leg); legs.push(leg);
    }
    body.userData.legs = legs; g.add(body); g.add(blob(0.6));
  } else { // torony
    body = mk('turretHead', true); body.position.y = 0.42;
    const laser = mk('turretLaser'); body.add(laser); body.userData.laser = laser;
    g.add(mk('turretBase', true)); g.add(body); g.add(blob(0.6));
  }
  g.userData.body = body; g.userData.dead = false;
  dynGroup.add(g);
  if (e.elite) { const mkr = mk('elite' + e.elite); mkr.position.y = enemySpan(e)[1] + 0.22; mkr.rotation.set(0.6, 0.6, 0); g.add(mkr); g.userData.elite = mkr; if (e.elite === 2) body.scale.multiplyScalar(1.15); }
  return g;
}
function syncEnemy(e, g, t, dt) {
  const u = g.userData, body = u.body, ry = Math.PI / 2 - e.face;
  g.position.set(e.x, 0, e.y);
  const dead = e.state === 'dead';
  if (u.elite) { u.elite.visible = !dead; u.elite.rotation.y = t * 2; }
  if (body.userData.plate) body.userData.plate.visible = !dead && e.state !== 'atk' && e.state !== 'pain';
  if (body.userData.sl) body.userData.sl.visible = !dead && e.state === 'atk';
  if (body.userData.robot) {
    const b = body.userData, heavy = e.type === 'mech' || e.type === 'warden';
    g.rotation.y = ry;
    if (dead) play(b, 'Death', 0.1, e.type === 'warden' ? 0.8 : 1.3);
    else if (e.state === 'atk') play(b, e.type === 'warden' && e.stomp ? 'Jump' : 'Punch', 0.08, 1 / Math.max(0.2, ENEMIES[e.type].atk) * 0.6);
    else if (e.state === 'pain') play(b, 'No', 0.05, 3);
    else if (e.moving) play(b, heavy ? 'Walking' : 'Running', 0.2, heavy ? 0.9 : 0.75);
    else play(b, 'Idle', 0.25, 1);
    b.mixer.update(dt);
    const hot = e.hitT > 0 ? 2 : heavy && e.state === 'atk' ? 1 : 0;
    if (b.hot !== hot) { b.hot = hot; for (const m of b.own) if (m.name !== 'Black') { if (hot === 1) m.emissive.setRGB(0.45, 0.14, 0.02); else m.emissive.setScalar(hot ? 0.55 : 0); } }
    return;
  }
  if (dead) {
    if (!u.dead) { u.dead = true; g.remove(body); if (u.cable) g.remove(u.cable); const wr = mk(e.type === 'boss' ? 'wreckL' : 'wreckS', true); wr.rotation.y = e.seed; g.add(wr); }
    return;
  }
  const pulse = 1 + Math.max(0, e.hitT) * 1.6;
  if (e.type !== 'boss') body.scale.setScalar(pulse);
  if (ROBOT[e.type]) { g.rotation.y = ry; return; } // tartalék robot (ha a modellfájl nem töltődött be)
  if (e.type === 'drone' || e.type === 'kami') {
    body.position.y = 0.52 + Math.sin(t * 3 + e.seed) * 0.04;
    body.rotation.set(e.moving ? 0.28 : 0, ry, Math.sin(t * 2 + e.seed) * 0.08 + (e.state === 'atk' ? 0.3 : 0));
    body.userData.rotor.rotation.y = t * 34;
  } else if (e.type === 'boss') {
    body.position.y = 0.52 + Math.sin(t * 2) * 0.03;
    body.rotation.y = ry;
    const r = body.userData.rings, sp = e.phase;
    r[0].rotation.y = t * 1.6 * sp; r[1].rotation.y = -t * 2.2 * sp; r[1].rotation.x = Math.sin(t) * 0.6;
    body.userData.shA.visible = e.phase < 3; body.userData.shB.visible = e.phase < 2;
    body.userData.shA.rotation.y = Math.sin(t * 0.7) * 0.08;
    body.scale.setScalar((e.state === 'atk' ? 1.12 : 1) * pulse);
  } else if (e.type === 'spider') {
    const hang = e.hang || 0, run = e.moving ? 1 : 0, sp = e.moving ? 16 : 2; // hang 1: a mennyezeten lóg, 0: a földön
    body.position.y = 0.13 + hang * 0.74 + Math.sin(t * sp) * 0.006 * run;
    body.rotation.set(e.state === 'atk' ? -0.5 : 0, ry, hang * Math.PI);
    for (const l of body.userData.legs) {
      const d = l.userData, w = Math.sin(t * sp + d.ph);
      l.rotation.set(0, d.base + w * (run ? 0.3 : 0.04), 0.45 + Math.max(0, Math.cos(t * sp + d.ph)) * 0.35 * run);
      d.knee.rotation.z = -1.75 - Math.max(0, Math.cos(t * sp + d.ph)) * 0.3 * run;
    }
  } else {
    const off = G.L.turretsOff;
    body.rotation.set(off ? 0.5 : 0, ry + (e.alert || off ? 0 : Math.sin(t * 0.8 + e.seed) * 0.9), 0);
    body.position.z = 0; body.userData.laser.visible = !off && e.alert;
  }
}
const SPIN = { medkit: 1, ammo: 1, armor: 1, keyR: 1, keyB: 1, rifle: 1, plasma: 1, scatter: 1, grenade: 1, rail: 1, flame: 1, log: 1, chip: 1 };
const FACING = { console: 0.26, locker: 0.3, bunk: 0, terminal: 0.2, switch: 0.2 };
function makeItem(it) {
  const g = new THREE.Group(), m = mk(it.type, !SPIN[it.type]);
  if (it.type === 'gate') { const bm = mk('gateBeams'); g.add(bm); g.userData.beams = bm; }
  if (it.small) m.scale.setScalar(0.65);
  g.add(m); g.userData.m = m;
  g.add(blob(SPIN[it.type] ? 0.35 : it.type === 'crate' || it.type === 'console' || it.type === 'bunk' ? 0.95 : 0.6));
  g.position.set(it.x, 0, it.y);
  if (it.type in FACING) { // a bútor háttal áll a legközelebbi falnak, és hozzá is húzódik
    const L = G.L, x = it.x | 0, y = it.y | 0, wl = (dx, dy) => { const v = L.map[(y + dy) * L.w + x + dx]; return v >= 1 && v <= T_EXIT; }, o = FACING[it.type];
    if (wl(0, -1)) g.position.z -= o;
    else if (wl(0, 1)) { g.rotation.y = Math.PI; g.position.z += o; }
    else if (wl(-1, 0)) { g.rotation.y = Math.PI / 2; g.position.x -= o; }
    else if (wl(1, 0)) { g.rotation.y = -Math.PI / 2; g.position.x += o; }
  } else if (it.type === 'plant' || it.type === 'crate') g.rotation.y = ((it.x * 7 + it.y * 13) | 0) % 4 * Math.PI / 2;
  dynGroup.add(g);
  return g;
}

/* ---------- képkocka ---------- */
function addLight(x, y, z, col, k, rad) { cand.push([x, y, z, col[0] * k, col[1] * k, col[2] * k, rad, 0]); }
function sync(dt) {
  const L = G.L, p = G.p, t = G.time;
  const dead = G.state === 'dead';
  // kamera: rázkódás és visszarúgás
  const sh = G.shake || 0;
  camera.position.set(p.x + (Math.random() - 0.5) * sh * 0.05, (dead ? 0.18 : 0.56 + Math.sin(p.bob * 2) * 0.012) + (Math.random() - 0.5) * sh * 0.05, p.y);
  camera.rotation.set((p.pitch || 0) + (G.kick || 0) * 0.05 + (Math.random() - 0.5) * sh * 0.03, -p.a - Math.PI / 2, dead ? 0.5 : (Math.random() - 0.5) * sh * 0.03);

  for (const d of doors) {
    const op = L.door[d.i] * 0.97;
    d.m.position.set(d.x + 0.5 + (d.alongX ? op : 0), 0.5, d.y + 0.5 + (d.alongX ? 0 : op));
  }
  stamp++;
  for (const e of L.enemies) {
    let g = vis.get(e);
    if (!g) { g = makeEnemy(e); vis.set(e, g); }
    g.userData.stamp = stamp;
    syncEnemy(e, g, t, dt);
  }
  if (L.mates) for (const e of L.mates) {
    let g = vis.get(e);
    if (!g) { g = makeEnemy(e); vis.set(e, g); }
    g.userData.stamp = stamp;
    syncEnemy(e, g, t, dt);
  }
  for (const it of L.items) {
    let g = vis.get(it);
    if (it.gone) { if (g) { dynGroup.remove(g); vis.delete(it); } continue; }
    if (!g) { g = makeItem(it); vis.set(it, g); }
    if (g.userData.beams) g.userData.beams.visible = !!it.on;
    g.userData.stamp = stamp;
    if (SPIN[it.type]) { g.userData.m.position.y = 0.22 + Math.sin(t * 2.4 + it.x + it.y) * 0.03; g.userData.m.rotation.y = t * 1.8 + it.x * 3; }
    else if (it.type === 'canister') g.userData.m.scale.setScalar(it.fuse >= 0 ? 1.08 : 1);
  }

  // ami kikerült a játék listáiból (túlélő mód hullámai), annak a modelljét is eltávolítjuk
  if (stamp % 40 === 0) for (const [k, g] of vis) if (g.userData.stamp !== stamp) { dynGroup.remove(g); vis.delete(k); }
  if (L.vera && !veraObj) { veraObj = mk('vera', true); veraObj.add(blob(0.5)); veraObj.position.set(L.vera.x, 0, L.vera.y); dynGroup.add(veraObj); }
  if (veraObj) veraObj.rotation.y = Math.atan2(p.x - veraObj.position.x, p.y - veraObj.position.z);
  // szikrák és lövedékek
  let n = 0;
  const put = (x, y, z, s, rot, col, k) => {
    if (n >= 300) return;
    tmpM.position.set(x, y, z); tmpM.rotation.set(rot, rot * 1.3, 0); tmpM.scale.setScalar(s); tmpM.updateMatrix();
    parts.setMatrixAt(n, tmpM.matrix);
    parts.setColorAt(n, tmpC.setRGB(col[0] * k, col[1] * k, col[2] * k));
    n++;
  };
  for (const q of L.parts) put(q.x, q.y, q.z, q.size * 2 * Math.min(1, q.life / q.max * 1.6), q.rot + t * 3, q.col, 1 + q.em);
  const gp = typeof grenPath === 'function' ? grenPath() : null;
  if (gp) { // gránátív: pontsor, a végén nagyobb jel
    const GC = [1, 0.62, 0.2];
    for (let d = 0.7; d < gp.dist; d += 0.45) put(gp.x + gp.c * d, 0.42 + Math.sin(Math.PI * d / gp.dist) * 0.28 - 0.3 * d / gp.dist, gp.y + gp.s * d, 0.055, 0, GC, 3);
    put(gp.x + gp.c * (gp.dist - 0.15), 0.1, gp.y + gp.s * (gp.dist - 0.15), 0.12, t * 2, GC, 3);
  }
  for (const pr of L.proj) {
    const c = FX_COL[pr.kind], py = pr.gren ? 0.2 + Math.sin(Math.PI * (1 - pr.life / pr.max)) * 0.42 : 0.5, sz = pr.gren ? 0.07 : pr.big ? 0.24 : 0.13;
    put(pr.x, py, pr.y, sz, t * 7, c, pr.gren ? 1.2 : 3.5); put(pr.x, py, pr.y, sz * 0.6, -t * 9, WHITE, pr.gren ? 0.6 : 3.5);
  }
  parts.count = n;
  parts.instanceMatrix.needsUpdate = true;
  if (parts.instanceColor) parts.instanceColor.needsUpdate = true;

  // lövésnyom
  if (G.tracerT > 0) {
    const len = Math.max(0.2, G.tracerDist - 0.8), c = Math.cos(G.tracerAng), s = Math.sin(G.tracerAng), col = FX_COL['w' + p.cur];
    tracer.visible = true;
    tracer.position.set(p.x + c * (0.8 + len / 2) - s * 0.06, 0.49 + Math.tan(p.pitch || 0) * (0.8 + len / 2), p.y + s * (0.8 + len / 2) + c * 0.06);
    const tw = p.cur === 5 ? 0.035 : 0.008;
    tracer.rotation.set(0, -G.tracerAng, p.pitch || 0); tracer.scale.set(len, tw, tw);
    tracer.material.color.setRGB(col[0] * 4, col[1] * 4, col[2] * 4);
  } else tracer.visible = false;

  // fegyver a kézben: lengés, visszarúgás, váltás
  const w = WEAPONS[p.cur], firing = p.fireT > 0;
  for (let i = 0; i < 7; i++) gunModels[i].visible = i === p.cur && !dead && G.state !== 'menu';
  const sw = Math.min(1, (G.swapT || 0) * 5), swing = w.kind === 'melee' && p.cool > w.rate - 0.16 ? 1 : 0;
  viewGun.position.set(0.085 + Math.sin(p.bob) * 0.004 - swing * 0.04, -0.058 - Math.abs(Math.cos(p.bob)) * 0.003 - sw * 0.1, -0.17 + (firing && !swing ? 0.015 : 0) + (G.kick || 0) * 0.012 - swing * 0.06);
  viewGun.rotation.set((firing && !swing ? 0.06 : 0) + (G.kick || 0) * 0.03 - sw * 0.6, 0.07 + swing * 0.5, 0);
  const mf = viewGun.userData.flash;
  mf.visible = firing && w.kind !== 'melee' && !dead;
  if (mf.visible) { mf.position.set(0, w.kind === 'proj' ? -0.02 : 0, p.cur === 2 || p.cur === 4 ? -0.36 : -0.28); mf.rotation.z = t * 40; mf.scale.setScalar(0.7 + Math.random() * 0.6); }

  // dinamikus fények: a legközelebbi hat kap lámpát
  cand.length = 0;
  if (firing) addLight(p.x + Math.cos(p.a) * 0.5, 0.5, p.y + Math.sin(p.a) * 0.5, FX_COL['w' + p.cur], w.kind === 'melee' ? 3 : 7, 6);
  for (const pr of L.proj) addLight(pr.x, 0.5, pr.y, FX_COL[pr.kind], 5, 4);
  if (decalMesh) {
    const D = L.decals || [], n = Math.min(D.length, 80);
    for (let i = 0; i < n; i++) {
      const d = D[i];
      tmpM.position.set(d.x, d.y, d.z); tmpM.rotation.set(0, Math.atan2(d.nx, d.nz), d.rot, 'YXZ'); tmpM.scale.setScalar(d.size); tmpM.updateMatrix();
      decalMesh.setMatrixAt(i, tmpM.matrix);
    }
    tmpM.rotation.set(0, 0, 0, 'XYZ');
    decalMesh.count = n; decalMesh.instanceMatrix.needsUpdate = true;
  }
  for (const f of L.fx) addLight(f.x, 0.5, f.y, f.col, Math.max(0, 1 - f.t / f.dur) * (f.small ? 5 : 12), f.small ? 3 : 7);
  for (const e of L.enemies) if (e.state === 'atk' && (e.type === 'mech' || e.type === 'turret' || e.type === 'warden')) addLight(e.x, 0.6, e.y, FX_COL.E, e.type === 'turret' ? 2 : 4, 4);
  const b = L.boss;
  if (b && b.state !== 'dead') addLight(b.x, 0.55, b.y, FX_COL.B, 3.5, 5);
  for (const l of cand) l[7] = (l[0] - p.x) * (l[0] - p.x) + (l[2] - p.y) * (l[2] - p.y);
  if (cand.length > lightPool.length) cand.sort((a, c) => a[7] - c[7]);
  for (let i = 0; i < lightPool.length; i++) {
    const l = cand[i], pl = lightPool[i];
    if (!l) { pl.intensity = 0; continue; }
    pl.position.set(l[0], l[1], l[2]); pl.color.setRGB(l[3], l[4], l[5]); pl.intensity = 1; pl.distance = l[6];
  }
  flashlight.intensity = dead || G.state === 'menu' ? 0 : 3.2 + (p.fireT > 0 && p.cur > 0 ? 3 : 0); // torkolattűz fénye
  // vészvilágítás: a főellenség utolsó fázisában vörösen lüktet a terem
  hemi.color.copy(baseHemi);
  if (b && b.phase === 3 && b.state !== 'dead') hemi.color.lerp(ALARM, 0.45 + 0.4 * Math.sin(t * 5));
}
function draw() {
  if (!renderer || !levelGroup || !G.L) return;
  const dt = Math.max(0, Math.min(0.05, G.time - lastTime));
  lastTime = G.time;
  renderer.toneMappingExposure = 1.05 * (G.flickT > 0 && G.state === 'play' ? 0.5 + 0.5 * Math.abs(Math.sin(G.time * 38)) : 1);
  { // kitéréskor rövid időre kitágul a látószög: sebességérzet
    const want = G.p && G.p.dashT > 0 && G.state === 'play' ? 8 : 0, k = fovKick + (want - fovKick) * Math.min(1, dt * 12);
    if (Math.abs(k - fovKick) > 0.02) { fovKick = k; camera.fov = fovBase + fovKick; camera.updateProjectionMatrix(); }
  }
  sync(dt);
  if (quality !== 'low') composer.render(); else renderer.render(scene, camera);
}

window.Render = { init, resize, setQuality, setScale, setFov, get scale() { return resScale; }, buildLevel, draw, get quality() { return quality; }, get ok() { return !!renderer; } };
window.dispatchEvent(new Event('render-ready'));
