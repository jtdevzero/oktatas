// Istenek Ostroma – kész 3D modellek (KayKit, CC0) betöltése és példányosítása
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const M = { chars: {}, st: {}, ready: false, hexMat: null };
const CHARS = ['knight', 'barbarian', 'rogue', 'rogue_hooded', 'mage', 'skeleton'];
const TEAMS = ['blue', 'red'];
const STATIC = [];
for (const c of TEAMS) for (const n of ['castle', 'home_A', 'home_B', 'barracks', 'market', 'blacksmith', 'tower_A', 'tower_B', 'lumbermill', 'archeryrange', 'windmill', 'tavern', 'tower_catapult', 'well']) STATIC.push(`building_${n}_${c}`);
STATIC.push('building_scaffolding', 'building_destroyed', 'building_grain', 'building_dirt', 'tree_single_A', 'tree_single_B', 'trees_A_medium', 'trees_B_medium', 'rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D',
  'wall_straight', 'wall_straight_gate', 'trees_A_large', 'trees_B_large', 'trees_A_small', 'trees_B_small', 'rock_single_E', 'bucket_arrows', 'crate_open', 'pallet', 'barrel', 'crate_A_big', 'crate_B_small', 'resource_lumber', 'resource_stone', 'sack', 'tent', 'weaponrack', 'wheelbarrow', 'target');

const lamb = new Map();
function lambert(src) {
  const k = src.map ? src.map.uuid : src.color.getHexString();
  if (!lamb.has(k)) lamb.set(k, new THREE.MeshLambertMaterial({ map: src.map || null, color: src.map ? 0xffffff : src.color }));
  return lamb.get(k);
}
// vékony fényszegély a figurák körvonalán: kiemeli őket a terepből
function rim(m) {
  m.userData.rim = 1;
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float rimK = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.2);\n outgoingLight += vec3(1.0, 0.93, 0.78) * rimK * 0.3;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'rim'; return m;
}
export async function loadModels(onProg) {
  THREE.Cache.enabled = true;
  const L = new GLTFLoader(), total = CHARS.length + STATIC.length; let done = 0;
  const tick = () => { done++; if (onProg) onProg(done / total); };
  const jobs = [];
  for (const n of CHARS) jobs.push(L.loadAsync(`assets/chars/${n}.glb`).then(g => {
    g.scene.traverse(o => { if (o.isMesh) { o.material = lambert(o.material); if (!o.material.userData.rim) rim(o.material); if (o.material.map) o.material.map.anisotropy = 4; o.frustumCulled = false; } });
    const clips = {}; for (const c of g.animations) { c.tracks = c.tracks.filter(t => !/\.scale$/.test(t.name)); clips[c.name] = c; }
    M.chars[n] = { scene: g.scene, clips };
  }).catch(e => console.warn('modell kimaradt:', n, e && e.message)).finally(tick));
  for (const n of STATIC) jobs.push(L.loadAsync(`assets/bld/${n}.gltf`).then(g => {
    g.scene.updateMatrixWorld(true); const parts = []; let mat = null;
    g.scene.traverse(o => { if (o.isMesh) { const q = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const a of Object.keys(q.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') q.deleteAttribute(a); parts.push(q); mat = mat || o.material; } });
    const geo = parts.length > 1 ? mergeGeometries(parts) : parts[0]; geo.computeBoundingBox();
    if (!M.hexMat) M.hexMat = lambert(mat);
    M.st[n] = { geo, box: geo.boundingBox };
  }).catch(e => console.warn('modell kimaradt:', n, e && e.message)).finally(tick));
  await Promise.all(jobs); M.ready = true;
}

// ---------- karakterek ----------
const tintMat = new Map();
function tinted(base, hex) {
  const k = base.uuid + hex; if (!tintMat.has(k)) { const m = base.clone(); m.color.set(hex); if (base.userData.rim) rim(m); tintMat.set(k, m); } return tintMat.get(k);
}
const flat = new Map();
const flatMat = hex => flat.get(hex) || (flat.set(hex, rim(new THREE.MeshLambertMaterial({ color: hex }))), flat.get(hex));
const isBody = n => /(_Arm|_Body|_Head|_Leg|_Jaw|_Eyes)/.test(n);
// def: { m, show:[], team:[], tint, s }
export function makeChar(def, teamHex, shadows) {
  const src = M.chars[def.m]; if (!src) return null;
  const obj = skClone(src.scene); let hand = null, sword = null, head = null;
  obj.traverse(o => {
    if (/^handslot\.?r$/.test(o.name)) hand = o;
    if (o.name === 'head' && o.isBone) { o.scale.setScalar(0.7); head = o; }
    if (!o.isMesh) return;
    o.castShadow = shadows; o.frustumCulled = false;
    if (!isBody(o.name)) o.visible = (def.show || []).some(s => o.name === s || o.name.endsWith(s));
    if (/1H_Sword$|1H_Axe$|Knife$/.test(o.name)) sword = o;
    if ((def.team || []).some(s => o.name.endsWith(s))) o.material = flatMat(teamHex);
    else if (def.tint) o.material = tinted(o.material, def.tint);
  });
  obj.scale.set(def.s * 1.06, def.s * 1.3, def.s * 1.06);
  const mixer = new THREE.AnimationMixer(obj), acts = {};
  const act = n => { if (!acts[n] && src.clips[n]) acts[n] = mixer.clipAction(src.clips[n]); return acts[n]; };
  return { obj, mixer, act, hand, sword, head, cur: null };
}
export function play(ch, name, opts = {}) {
  const a = ch.act(name); if (!a) return null;
  if (ch.cur === a && !opts.restart) { if (opts.scale) a.timeScale = opts.scale; return a; }
  a.reset(); a.timeScale = opts.scale || 1; a.setLoop(opts.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!opts.once;
  if (ch.cur && ch.cur !== a) a.crossFadeFrom(ch.cur, opts.fade == null ? 0.15 : opts.fade, false);
  a.play(); ch.cur = a; return a;
}
// saját kellék (pl. lándzsa) a jobb kézbe, a kard helyzetéhez igazítva
export function attach(ch, mesh) {
  if (!ch.hand) return;
  if (ch.sword) { mesh.position.copy(ch.sword.position); mesh.quaternion.copy(ch.sword.quaternion); }
  ch.hand.add(mesh);
}

// ---------- álló modellek ----------
export function stMesh(name, fit, shadows = true, tint = null) {
  const s = M.st[name]; if (!s) return null;
  const m = new THREE.Mesh(s.geo, tint ? tinted(M.hexMat, tint) : M.hexMat); m.castShadow = shadows; m.receiveShadow = true;
  if (fit) { const b = s.box, k = fit / Math.max(b.max.x - b.min.x, b.max.z - b.min.z); m.scale.setScalar(k); }
  return m;
}
export const stHeight = (name, fit) => { const s = M.st[name]; if (!s) return 1.5; const b = s.box; return b.max.y * (fit / Math.max(b.max.x - b.min.x, b.max.z - b.min.z)); };
