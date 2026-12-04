/* Néma Állomás – szolgáltatási munkás: a játék fájljait gyorsítótárazza, hogy hálózat nélkül is induljon.
   Frissítés: először a gyorsítótárból válaszol, közben a háttérben letölti az új változatot (a következő indításkor már az fut). */
const CACHE = 'nema-allomas-v5';
const FILES = [
  "./",
  "./assets/robot.glb",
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
  "./js/render.js",
  "./lib/addons/loaders/GLTFLoader.js",
  "./lib/addons/postprocessing/EffectComposer.js",
  "./lib/addons/postprocessing/MaskPass.js",
  "./lib/addons/postprocessing/OutputPass.js",
  "./lib/addons/postprocessing/Pass.js",
  "./lib/addons/postprocessing/RenderPass.js",
  "./lib/addons/postprocessing/ShaderPass.js",
  "./lib/addons/postprocessing/UnrealBloomPass.js",
  "./lib/addons/shaders/CopyShader.js",
  "./lib/addons/shaders/FXAAShader.js",
  "./lib/addons/shaders/LuminosityHighPassShader.js",
  "./lib/addons/shaders/OutputShader.js",
  "./lib/addons/utils/BufferGeometryUtils.js",
  "./lib/addons/utils/SkeletonUtils.js",
  "./lib/three.module.min.js",
  "./manifest.webmanifest"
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
