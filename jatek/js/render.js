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

let renderer = null, scene, camera, composer = null, bloom, fxaa;
let quality = 'high', touch = false, W = 2, H = 2, lastTime = 0;
let levelGroup = null, dynGroup = null, doors = [], robotSrc = null, robotClips = null, robotHeight = 1;
let flashlight, hemi, viewGun, gunModels = [], parts, tracer, blobGeo, blobMat;
const mats = {}, lightPool = [], projPool = [], vis = new Map(), cand = [];
const HIGH = 1.7, tmpM = new THREE.Object3D(), tmpC = new THREE.Color();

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
function makeMaterials() {
  const src = GFX.create();
  for (const k in src) {
    const s = src[k], n = s.size * s.size, col = new Uint8Array(n * 4), em = new Uint8Array(n * 4);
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

/* ---------- kódból épített modellek: [alak, x,y,z, a,b,c, szín, világítás, forgatásY] ----------
   alakok: b doboz (a,b,c = teljes méret), s gömb (a = sugár), c henger (a = sugár, b = magasság),
   t tórusz (a = sugár, b = csővastagság), i ikozaéder (a = sugár). Előre: +Z, fel: +Y. */
const litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.12 });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
function partGeo(p) {
  let g;
  if (p[0] === 'b') g = new THREE.BoxGeometry(p[4], p[5], p[6]);
  else if (p[0] === 's') g = new THREE.SphereGeometry(p[4], 16, 12);
  else if (p[0] === 'c') g = new THREE.CylinderGeometry(p[4], p[4], p[5], 14);
  else if (p[0] === 't') { g = new THREE.TorusGeometry(p[4], p[5], 8, 28); g.rotateX(Math.PI / 2); }
  else g = new THREE.IcosahedronGeometry(p[4], 1);
  if (p[0] === 's' && p[5]) g.scale(1, p[5], p[6] || 1);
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
const MODELS = {
  droneBody: [['s', 0, 0, 0, 0.14, 0, 0, 0x59636e], ['c', 0, 0.12, 0, 0.09, 0.04, 0, NV], ['s', 0, 0, 0.11, 0.055, 0, 0, RED, 2.2], ['b', -0.07, -0.16, 0.05, 0.03, 0.12, 0.03, D], ['b', 0.07, -0.16, 0.05, 0.03, 0.12, 0.03, D], ['t', 0, 0.02, 0, 0.15, 0.012, 0, NV]],
  droneRotor: [['b', 0, 0, 0, 0.56, 0.012, 0.05, 0xb4bec8], ['b', 0, 0, 0, 0.05, 0.012, 0.56, 0xb4bec8], ['c', 0, 0, 0, 0.03, 0.04, 0, D]],
  bossCore: [['i', 0, 0, 0, 0.27, 0, 0, 0x4a2c66], ['s', 0, 0, 0.21, 0.1, 0, 0, MG, 2.6], ['s', 0, 0, 0.29, 0.04, 0, 0, WH, 3]],
  bossRing: [['t', 0, 0, 0, 0.42, 0.022, 0, ST], ['s', 0.42, 0, 0, 0.045, 0, 0, MG, 2], ['s', -0.42, 0, 0, 0.045, 0, 0, MG, 2], ['s', 0, 0, 0.42, 0.045, 0, 0, CY, 2], ['s', 0, 0, -0.42, 0.045, 0, 0, CY, 2]],
  bossCable: [['c', 0, 0.3, 0, 0.025, 0.6, 0, D], ['c', 0.12, 0.33, -0.1, 0.015, 0.54, 0, D], ['c', -0.12, 0.33, -0.1, 0.015, 0.54, 0, D]],
  spiderBody: [['s', 0, 0.02, -0.04, 0.13, 0.7, 1.2, 0x2b3038], ['s', 0, 0.02, 0.12, 0.075, 0, 0, 0x3a4250], ['s', 0.03, 0.05, 0.18, 0.018, 0, 0, RED, 2.5], ['s', -0.03, 0.05, 0.18, 0.018, 0, 0, RED, 2.5], ['s', 0.055, 0.03, 0.16, 0.012, 0, 0, RED, 2.5], ['s', -0.055, 0.03, 0.16, 0.012, 0, 0, RED, 2.5], ['b', 0, 0.09, -0.06, 0.05, 0.02, 0.16, OR, 0.8]],
  spiderLeg: [['b', 0.1, 0.06, 0, 0.2, 0.025, 0.025, 0x3a4250], ['b', 0.21, -0.04, 0, 0.025, 0.2, 0.025, D]],
  turretBase: [['c', 0, 0.06, 0, 0.2, 0.12, 0, NV], ['c', 0, 0.22, 0, 0.06, 0.24, 0, D], ['t', 0, 0.12, 0, 0.17, 0.015, 0, YE, 0.4]],
  turretHead: [['b', 0, 0, 0, 0.22, 0.15, 0.26, 0x6a7480], ['c', 0.06, 0, 0.2, 0.025, 0.02, 0, D], ['b', 0.06, 0, 0.22, 0.045, 0.045, 0.2, D], ['b', -0.06, 0, 0.22, 0.045, 0.045, 0.2, D], ['b', 0, 0.05, 0.132, 0.12, 0.025, 0.01, RED, 2.2]],
  wreckS: [['b', 0.05, 0.03, 0, 0.16, 0.06, 0.1, ST, 0, 0.5], ['b', -0.1, 0.03, 0.08, 0.1, 0.05, 0.12, D, 0, 1.2], ['b', 0.02, 0.025, -0.12, 0.09, 0.04, 0.07, NV, 0, 2], ['b', 0, 0.05, 0, 0.05, 0.03, 0.05, OR, 1.2]],
  wreckL: [['b', 0.1, 0.05, 0, 0.3, 0.1, 0.22, 0x4a2c66, 0, 0.4], ['b', -0.22, 0.04, 0.15, 0.2, 0.08, 0.2, D, 0, 1.1], ['b', 0.05, 0.04, -0.25, 0.18, 0.07, 0.14, ST, 0, 2.2], ['b', 0.25, 0.03, 0.2, 0.12, 0.05, 0.1, NV, 0, 0.9], ['b', 0, 0.09, 0, 0.08, 0.04, 0.08, MG, 1.6]],
  medkit: [['b', 0, 0, 0, 0.22, 0.16, 0.15, WH], ['b', 0, 0, 0, 0.226, 0.11, 0.04, RED, 0.5], ['b', 0, 0, 0, 0.226, 0.04, 0.11, RED, 0.5]],
  ammo: [['c', 0, 0, 0, 0.07, 0.2, 0, D], ['c', 0, 0, 0, 0.074, 0.11, 0, YE, 1.4], ['c', 0, 0.115, 0, 0.03, 0.03, 0, CY, 1.6]],
  armor: [['b', 0, 0.02, 0, 0.2, 0.22, 0.05, KB, 0.4], ['b', 0, 0.03, 0, 0.12, 0.14, 0.06, CY, 1.3], ['b', 0, -0.12, 0, 0.1, 0.06, 0.05, KB, 0.4]],
  keyR: [['b', 0, 0, 0, 0.2, 0.13, 0.024, RED, 1.5], ['b', -0.04, 0.02, 0, 0.07, 0.04, 0.03, WH, 1.2]],
  keyB: [['b', 0, 0, 0, 0.2, 0.13, 0.024, KB, 1.5], ['b', -0.04, 0.02, 0, 0.07, 0.04, 0.03, WH, 1.2]],
  rifle: [['b', 0, 0, 0, 0.06, 0.07, 0.4, ST], ['b', 0, 0, 0.1, 0.066, 0.04, 0.16, CY, 1.6], ['b', 0, -0.06, -0.12, 0.05, 0.1, 0.06, D]],
  plasma: [['b', 0, 0, 0, 0.12, 0.12, 0.36, 0x46544a], ['b', 0, 0, 0.05, 0.126, 0.126, 0.12, GR, 1.6], ['c', 0, 0, 0.19, 0.045, 0.04, 0, D]],
  chip: [['b', 0, 0, 0, 0.14, 0.14, 0.024, GR, 1.3], ['b', 0, 0, 0, 0.07, 0.07, 0.03, YE, 1.2]],
  canister: [['c', 0, 0.25, 0, 0.14, 0.5, 0, 0xc22a22], ['c', 0, 0.28, 0, 0.145, 0.1, 0, YE, 0.25], ['c', 0, 0.52, 0, 0.08, 0.04, 0, D]],
  crate: [['b', 0, 0.26, 0, 0.6, 0.52, 0.6, 0x4d5a66], ['b', 0, 0.26, 0, 0.61, 0.08, 0.61, OR, 0.2], ['b', 0, 0.525, 0, 0.54, 0.02, 0.54, D]],
  terminal: [['b', 0, 0.3, 0, 0.5, 0.6, 0.34, NV], ['b', 0, 0.7, -0.05, 0.46, 0.3, 0.06, D], ['b', 0, 0.7, -0.015, 0.4, 0.24, 0.01, CY, 1.6], ['b', 0, 0.61, 0.08, 0.36, 0.02, 0.14, ST], ['b', 0.12, 0.625, 0.08, 0.05, 0.012, 0.05, GR, 1.8], ['b', -0.1, 0.625, 0.08, 0.05, 0.012, 0.05, YE, 1.5]],
  pillar: [['c', 0, 0.5, 0, 0.065, 0.84, 0, CY, 2.2], ['c', 0, 0.04, 0, 0.17, 0.08, 0, D], ['c', 0, 0.96, 0, 0.17, 0.08, 0, D], ['b', 0.11, 0.5, 0.11, 0.03, 0.84, 0.03, D], ['b', -0.11, 0.5, 0.11, 0.03, 0.84, 0.03, D], ['b', 0.11, 0.5, -0.11, 0.03, 0.84, 0.03, D], ['b', -0.11, 0.5, -0.11, 0.03, 0.84, 0.03, D]],
  pipe: [['c', 0, 0, 0, 0.045, 1, 0, 0x5a646e], ['c', 0, 0.3, 0, 0.055, 0.05, 0, 0x8a6a2a], ['c', 0, -0.3, 0, 0.055, 0.05, 0, 0x8a6a2a]],
  gun0: [['b', 0, -0.03, -0.02, 0.044, 0.044, 0.14, 0x2e343a], ['c', 0, -0.01, 0.11, 0.012, 0.01, 0, 0x59626c], ['b', 0, -0.01, 0.13, 0.024, 0.024, 0.16, 0x59626c], ['b', 0, -0.01, 0.22, 0.04, 0.04, 0.05, CY, 1.4]],
  gun1: [['b', 0, 0, 0.04, 0.044, 0.06, 0.17, 0x59626c], ['b', 0, -0.055, -0.02, 0.04, 0.08, 0.044, 0x2e343a], ['b', 0, 0.034, 0.07, 0.012, 0.01, 0.07, RED, 1.4], ['b', 0, 0, 0.13, 0.024, 0.032, 0.016, 0x2e343a]],
  gun2: [['b', 0, -0.01, 0.06, 0.06, 0.08, 0.28, 0x59626c], ['b', 0, -0.07, -0.03, 0.044, 0.08, 0.05, 0x2e343a], ['b', -0.013, 0, 0.23, 0.018, 0.022, 0.1, 0x2e343a], ['b', 0.013, 0, 0.23, 0.018, 0.022, 0.1, 0x2e343a], ['b', 0, 0.034, 0.05, 0.028, 0.012, 0.14, CY, 1.3]],
  gun3: [['b', 0, -0.02, 0.06, 0.11, 0.12, 0.28, 0x46544a], ['b', 0, -0.1, -0.03, 0.05, 0.08, 0.06, 0x2e343a], ['c', 0, -0.02, 0.22, 0.045, 0.06, 0, 0x2e343a], ['b', 0, 0.044, 0.08, 0.06, 0.012, 0.12, GR, 1.4], ['s', 0, -0.02, 0.255, 0.028, 0, 0, GR, 1.6]],
  flash: [['i', 0, 0, 0, 0.035, 0, 0, WH, 3]]
};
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
  makeMaterials();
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
  for (let i = 0; i < 4; i++) { const g = mk('gun' + i); g.visible = false; g.rotation.y = Math.PI; viewGun.add(g); gunModels.push(g); }
  const mf = mk('flash'); mf.visible = false; viewGun.add(mf); viewGun.userData.flash = mf;

  // szikrák és lövedékek egyetlen példányosított hálóban
  parts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 300);
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parts.setColorAt(0, tmpC.set(0xffffff));
  parts.frustumCulled = false;
  scene.add(parts);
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
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  fxaa = new ShaderPass(FXAAShader);
  composer.addPass(fxaa);
  if (onProgress) onProgress(1);
  return true;
}
function setQuality(q) {
  quality = q === 'low' ? 'low' : 'high';
  if (!renderer) return;
  flashlight.castShadow = quality === 'high';
  resize();
}
function resize() {
  if (!renderer) return;
  const cv = renderer.domElement, cap = quality === 'low' ? 1 : (touch ? 1.5 : 2);
  const dpr = Math.min(window.devicePixelRatio || 1, cap);
  const w = Math.max(2, cv.clientWidth), h = Math.max(2, cv.clientHeight);
  W = w; H = h;
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
  composer.setPixelRatio(dpr); composer.setSize(w, h);
  fxaa.material.uniforms.resolution.value.set(1 / (w * dpr), 1 / (h * dpr));
  const asp = w / h;
  camera.aspect = asp;
  camera.fov = asp < 1.2 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(0.6) * 1.2 / asp)) : 68;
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
  vis.clear(); doors = [];
  levelGroup = new THREE.Group(); dynGroup = new THREE.Group();
  scene.add(levelGroup); scene.add(dynGroup);
  theme = theme || { amb: [0.18, 0.2, 0.24], lamp: [0.8, 0.9, 1], fog: [0.02, 0.03, 0.045] };
  scene.fog.color.setRGB(theme.fog[0] * 0.6, theme.fog[1] * 0.6, theme.fog[2] * 0.6);
  scene.background = scene.fog.color;
  hemi.color.setRGB(theme.lamp[0], theme.lamp[1], theme.lamp[2]);
  hemi.groundColor.setRGB(theme.amb[0] * 0.5, theme.amb[1] * 0.5, theme.amb[2] * 0.5);
  hemi.intensity = 0.55;

  const w = L.w, h = L.h, map = L.map;
  const solid = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return true; const t = map[y * w + x]; return t >= 1 && t <= T_EXIT; };
  // a nagy termek belseje magasabb: ahol a csempe körül mind a 8 szomszéd nyitott padló
  const hgt = (x, y) => {
    if (solid(x, y) || map[y * w + x] !== 0) return 1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (solid(x + dx, y + dy) || map[(y + dy) * w + x + dx] !== 0) return 1;
    return HIGH;
  };

  const lights = [], lamp = new Uint8Array(w * h), LI = 0.5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, t = map[i];
    if (t === 0 && x % 3 === 1 && y % 3 === 1) { lamp[i] = 1; lights.push([x + 0.5, hgt(x, y) - 0.1, y + 0.5, theme.lamp[0] * LI, theme.lamp[1] * LI, theme.lamp[2] * LI, 5]); }
    else if (t === T_DOOR_R) lights.push([x + 0.5, 0.5, y + 0.5, 0.6, 0.08, 0.06, 2.8]);
    else if (t === T_DOOR_B) lights.push([x + 0.5, 0.5, y + 0.5, 0.08, 0.22, 0.7, 2.8]);
    else if (t === T_EXIT) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!solid(x + dx, y + dy)) lights.push([x + 0.5 + dx * 0.8, 0.5, y + 0.5 + dy * 0.8, 0.1, 0.65, 0.22, 3.6]);
  }
  for (const it of L.items) if (it.type === 'pillar') lights.push([it.x, 0.5, it.y, 0.18, 0.6, 0.75, 4.2]);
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
  mech: { h: 0.98, wide: 1.28, tint: 0xa8452f, eye: 0xff9a2e }
};
function makeRobot(type) {
  const cfg = ROBOT[type], g = new THREE.Group();
  if (!robotSrc) { // tartalék, ha a modellfájl nem érhető el
    const b = model('fallback_' + type, [['b', 0, cfg.h * 0.45, 0, 0.3 * cfg.wide, cfg.h * 0.9, 0.22, cfg.tint], ['b', 0, cfg.h * 0.82, 0.1, 0.16, 0.04, 0.04, cfg.eye, 2]], true);
    g.add(b); g.userData = { robot: false }; return g;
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
  for (const name of ['Idle', 'Walking', 'Running', 'Punch', 'Death', 'No']) {
    const clip = THREE.AnimationClip.findByName(robotClips, name);
    if (!clip) continue;
    const a = mixer.clipAction(clip);
    if (name === 'Punch' || name === 'Death' || name === 'No') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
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
  if (e.type === 'guard' || e.type === 'mech') { body = makeRobot(e.type); g.add(body); g.add(blob(e.type === 'mech' ? 0.95 : 0.7)); }
  else if (e.type === 'drone') { body = new THREE.Group(); body.add(mk('droneBody', true)); const r = mk('droneRotor'); r.position.y = 0.17; body.add(r); body.userData.rotor = r; g.add(body); g.add(blob(0.5)); }
  else if (e.type === 'boss') {
    body = new THREE.Group(); body.add(mk('bossCore', true));
    const r1 = mk('bossRing'), r2 = mk('bossRing'); r2.rotation.z = 1.1; r2.scale.setScalar(0.82);
    body.add(r1); body.add(r2); body.userData.rings = [r1, r2];
    g.add(body); const cb = mk('bossCable'); cb.position.y = 0.72; g.add(cb); g.userData.cable = cb; g.add(blob(1.1));
  } else if (e.type === 'spider') {
    body = new THREE.Group(); body.add(mk('spiderBody', true));
    const legs = [];
    for (let k = 0; k < 8; k++) { const side = k < 4 ? 1 : -1, l = mk('spiderLeg'); l.scale.x = side; l.rotation.y = side * (0.75 - (k % 4) * 0.5); l.userData.base = l.rotation.y; body.add(l); legs.push(l); }
    body.userData.legs = legs; g.add(body); g.add(blob(0.6));
  } else { // torony
    body = mk('turretHead', true); body.position.y = 0.4;
    g.add(mk('turretBase', true)); g.add(body); g.add(blob(0.6));
  }
  g.userData.body = body; g.userData.dead = false;
  dynGroup.add(g);
  return g;
}
function syncEnemy(e, g, t, dt, px, pz) {
  const u = g.userData, body = u.body, ry = Math.PI / 2 - e.face;
  g.position.set(e.x, 0, e.y);
  const dead = e.state === 'dead';
  if (body.userData.robot) {
    const b = body.userData;
    g.rotation.y = ry;
    if (dead) play(b, 'Death', 0.1, 1.3);
    else if (e.state === 'atk') play(b, 'Punch', 0.08, 1 / Math.max(0.2, ENEMIES[e.type].atk) * 0.6);
    else if (e.state === 'pain') play(b, 'No', 0.05, 3);
    else if (e.moving) play(b, e.type === 'mech' ? 'Walking' : 'Running', 0.2, e.type === 'mech' ? 0.9 : 0.75);
    else play(b, 'Idle', 0.25, 1);
    b.mixer.update(dt);
    const hot = e.hitT > 0 ? 2 : e.type === 'mech' && e.state === 'atk' ? 1 : 0;
    if (b.hot !== hot) { b.hot = hot; for (const m of b.own) if (m.name !== 'Black') { if (hot === 1) m.emissive.setRGB(0.45, 0.14, 0.02); else m.emissive.setScalar(hot ? 0.55 : 0); } }
    return;
  }
  if (dead) {
    if (!u.dead) { u.dead = true; g.remove(body); if (u.cable) g.remove(u.cable); const wr = mk(e.type === 'boss' ? 'wreckL' : 'wreckS', true); wr.rotation.y = e.seed; g.add(wr); }
    return;
  }
  const pulse = 1 + Math.max(0, e.hitT) * 1.6;
  if (e.type !== 'boss') body.scale.setScalar(pulse);
  if (e.type === 'drone') {
    body.position.y = 0.52 + Math.sin(t * 3 + e.seed) * 0.04;
    body.rotation.set(e.moving ? 0.25 : 0, ry, 0);
    body.userData.rotor.rotation.y = t * 30;
  } else if (e.type === 'boss') {
    body.position.y = 0.52 + Math.sin(t * 2) * 0.03;
    body.rotation.y = ry;
    const r = body.userData.rings;
    r[0].rotation.y = t * 1.6; r[1].rotation.y = -t * 2.2; r[1].rotation.x = Math.sin(t) * 0.6;
    body.scale.setScalar((e.state === 'atk' ? 1.12 : 1) * pulse * (e.phase === 3 ? 0.85 : 1));
    r[0].visible = e.phase < 3; r[1].visible = e.phase < 2;
  } else if (e.type === 'spider') {
    const hang = e.hang || 0; // 1: a mennyezeten lóg, 0: a földön
    body.position.y = 0.12 + hang * 0.78;
    body.rotation.set(0, ry, hang * Math.PI);
    const sp = e.moving ? 14 : 2;
    body.userData.legs.forEach((l, k) => { l.rotation.y = l.userData.base + Math.sin(t * sp + k * 1.7) * (e.moving ? 0.35 : 0.06); });
  } else { body.rotation.y = ry; body.rotation.x = G.L.turretsOff ? 0.5 : 0; }
}
const SPIN = { medkit: 1, ammo: 1, armor: 1, keyR: 1, keyB: 1, rifle: 1, plasma: 1, chip: 1 };
function makeItem(it) {
  const g = new THREE.Group(), m = mk(it.type, !SPIN[it.type]);
  if (it.small) m.scale.setScalar(0.65);
  g.add(m); g.userData.m = m;
  if (SPIN[it.type]) g.add(blob(0.35)); else g.add(blob(it.type === 'crate' ? 0.95 : 0.55));
  g.position.set(it.x, 0, it.y);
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
  camera.rotation.set((G.kick || 0) * 0.05 + (Math.random() - 0.5) * sh * 0.03, -p.a - Math.PI / 2, dead ? 0.5 : (Math.random() - 0.5) * sh * 0.03);

  for (const d of doors) {
    const op = L.door[d.i] * 0.97;
    d.m.position.set(d.x + 0.5 + (d.alongX ? op : 0), 0.5, d.y + 0.5 + (d.alongX ? 0 : op));
  }
  for (const e of L.enemies) {
    let g = vis.get(e);
    if (!g) { g = makeEnemy(e); vis.set(e, g); }
    syncEnemy(e, g, t, dt, p.x, p.y);
  }
  for (const it of L.items) {
    let g = vis.get(it);
    if (it.gone) { if (g) { dynGroup.remove(g); vis.delete(it); } continue; }
    if (!g) { g = makeItem(it); vis.set(it, g); }
    if (SPIN[it.type]) { g.userData.m.position.y = 0.22 + Math.sin(t * 2.4 + it.x + it.y) * 0.03; g.userData.m.rotation.y = t * 1.8 + it.x * 3; }
    else if (it.type === 'canister') g.userData.m.scale.setScalar(it.fuse >= 0 ? 1.08 : 1);
  }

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
  for (const pr of L.proj) { const c = FX_COL[pr.kind]; put(pr.x, 0.5, pr.y, 0.13, t * 7, c, 3.5); put(pr.x, 0.5, pr.y, 0.08, -t * 9, [1, 1, 1], 3.5); }
  parts.count = n;
  parts.instanceMatrix.needsUpdate = true;
  if (parts.instanceColor) parts.instanceColor.needsUpdate = true;

  // lövésnyom
  if (G.tracerT > 0) {
    const len = Math.max(0.2, G.tracerDist - 0.8), c = Math.cos(G.tracerAng), s = Math.sin(G.tracerAng), col = FX_COL['w' + p.cur];
    tracer.visible = true;
    tracer.position.set(p.x + c * (0.8 + len / 2) - s * 0.06, 0.49, p.y + s * (0.8 + len / 2) + c * 0.06);
    tracer.rotation.y = -G.tracerAng; tracer.scale.set(len, 0.008, 0.008);
    tracer.material.color.setRGB(col[0] * 4, col[1] * 4, col[2] * 4);
  } else tracer.visible = false;

  // fegyver a kézben: lengés, visszarúgás, váltás
  const w = WEAPONS[p.cur], firing = p.fireT > 0;
  for (let i = 0; i < 4; i++) gunModels[i].visible = i === p.cur && !dead;
  const sw = Math.min(1, (G.swapT || 0) * 5), swing = w.kind === 'melee' && p.cool > w.rate - 0.16 ? 1 : 0;
  viewGun.position.set(0.085 + Math.sin(p.bob) * 0.004 - swing * 0.04, -0.072 - Math.abs(Math.cos(p.bob)) * 0.003 - sw * 0.1, -0.17 + (firing && !swing ? 0.015 : 0) + (G.kick || 0) * 0.012 - swing * 0.06);
  viewGun.rotation.set((firing && !swing ? 0.06 : 0) - sw * 0.6, swing * 0.5, 0);
  const mf = viewGun.userData.flash;
  mf.visible = firing && w.kind !== 'melee' && !dead;
  if (mf.visible) { mf.position.set(0, w.kind === 'proj' ? -0.02 : 0, -0.34); mf.rotation.z = t * 40; mf.scale.setScalar(0.7 + Math.random() * 0.6); }

  // dinamikus fények: a legközelebbi hat kap lámpát
  cand.length = 0;
  if (firing) addLight(p.x + Math.cos(p.a) * 0.5, 0.5, p.y + Math.sin(p.a) * 0.5, FX_COL['w' + p.cur], w.kind === 'melee' ? 3 : 7, 6);
  for (const pr of L.proj) addLight(pr.x, 0.5, pr.y, FX_COL[pr.kind], 5, 4);
  for (const f of L.fx) addLight(f.x, 0.5, f.y, f.col, Math.max(0, 1 - f.t / f.dur) * (f.small ? 5 : 12), f.small ? 3 : 7);
  for (const e of L.enemies) if (e.state === 'atk' && (e.type === 'mech' || e.type === 'turret')) addLight(e.x, 0.6, e.y, FX_COL.E, e.type === 'mech' ? 4 : 2, 4);
  const b = L.boss;
  if (b && b.state !== 'dead') addLight(b.x, 0.55, b.y, FX_COL.B, 3.5, 5);
  for (const l of cand) l[7] = (l[0] - p.x) * (l[0] - p.x) + (l[2] - p.y) * (l[2] - p.y);
  if (cand.length > lightPool.length) cand.sort((a, c) => a[7] - c[7]);
  for (let i = 0; i < lightPool.length; i++) {
    const l = cand[i], pl = lightPool[i];
    if (!l) { pl.intensity = 0; continue; }
    pl.position.set(l[0], l[1], l[2]); pl.color.setRGB(l[3], l[4], l[5]); pl.intensity = 1; pl.distance = l[6];
  }
  flashlight.intensity = dead ? 0 : 3.2;
}
function draw() {
  if (!renderer || !levelGroup || !G.L) return;
  const dt = Math.max(0, Math.min(0.05, G.time - lastTime));
  lastTime = G.time;
  sync(dt);
  if (quality === 'high') composer.render(); else renderer.render(scene, camera);
}

window.Render = { init, resize, setQuality, buildLevel, draw, get quality() { return quality; }, get ok() { return !!renderer; } };
window.dispatchEvent(new Event('render-ready'));
