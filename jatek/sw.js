/* Néma Állomás – szolgáltatási munkás: a játék fájljait gyorsítótárazza, hogy hálózat nélkül is induljon.
   Frissítés: először a gyorsítótárból válaszol, közben a háttérben letölti az új változatot (a következő indításkor már az fut). */
const CACHE = 'nema-allomas-v19';
const FILES = [
  "./",
  "./assets/env.hdr",
  "./assets/robot.glb",
  "./assets/snd/blaster.mp3",
  "./assets/snd/blaster_repeater.mp3",
  "./assets/snd/enemy_attack.mp3",
  "./assets/snd/enemy_destroy.mp3",
  "./assets/snd/enemy_hurt.mp3",
  "./assets/snd/land.mp3",
  "./assets/snd/weapon_change.mp3",
  "./assets/tex/ceil_d.jpg",
  "./assets/tex/ceil_n.jpg",
  "./assets/tex/ceil_r.jpg",
  "./assets/tex/floor_d.jpg",
  "./assets/tex/floor_n.jpg",
  "./assets/tex/floor_r.jpg",
  "./assets/tex/haz_d.jpg",
  "./assets/tex/haz_n.jpg",
  "./assets/tex/haz_r.jpg",
  "./assets/tex/tech_d.jpg",
  "./assets/tex/tech_n.jpg",
  "./assets/tex/tech_r.jpg",
  "./assets/tex/wall_d.jpg",
  "./assets/tex/wall_n.jpg",
  "./assets/tex/wall_r.jpg",
  "./css/style.css",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg",
  "./index.html",
  "./js/audio.js",
  "./js/data.js",
  "./js/editor.js",
  "./js/game.js",
  "./js/gfx.js",
  "./js/net.js",
  "./js/render.js",
  "./lib/addons/loaders/GLTFLoader.js",
  "./lib/addons/loaders/RGBELoader.js",
  "./lib/addons/math/SimplexNoise.js",
  "./lib/addons/postprocessing/EffectComposer.js",
  "./lib/addons/postprocessing/GTAOPass.js",
  "./lib/addons/postprocessing/MaskPass.js",
  "./lib/addons/postprocessing/OutputPass.js",
  "./lib/addons/postprocessing/Pass.js",
  "./lib/addons/postprocessing/RenderPass.js",
  "./lib/addons/postprocessing/ShaderPass.js",
  "./lib/addons/postprocessing/UnrealBloomPass.js",
  "./lib/addons/shaders/CopyShader.js",
  "./lib/addons/shaders/FXAAShader.js",
  "./lib/addons/shaders/GTAOShader.js",
  "./lib/addons/shaders/LuminosityHighPassShader.js",
  "./lib/addons/shaders/OutputShader.js",
  "./lib/addons/shaders/PoissonDenoiseShader.js",
  "./lib/addons/utils/BufferGeometryUtils.js",
  "./lib/addons/utils/SkeletonUtils.js",
  "./lib/peerjs.min.js",
  "./lib/three.module.min.js",
  "./manifest.webmanifest",
  "./szerver/worker.js"
];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r && r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
