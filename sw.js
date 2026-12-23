// Keeps the app on the phone, so it also opens without internet.
const NAME = 'business-trouble-v00-2';
const FILES = [
  "./",
  "./icons/coin.webp",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-192.png",
  "./icons/maskable-512.png",
  "./index.html",
  "./lib/libs/meshopt_decoder.module.js",
  "./lib/loaders/GLTFLoader.js",
  "./lib/three.core.min.js",
  "./lib/three.module.min.js",
  "./lib/utils/BufferGeometryUtils.js",
  "./licenses.txt",
  "./main.js",
  "./manifest.webmanifest",
  "./models/Business_Female_02.glb",
  "./models/Cat.glb",
  "./models/Chef_Female_01.glb",
  "./models/Delivery_Male_01.glb",
  "./models/Female_Adult_08.glb",
  "./models/Male_Adult_03.glb",
  "./models/Male_Adult_12.glb",
  "./models/Shield.glb",
  "./street/depth.png",
  "./street/leaves.webp",
  "./street/night.webp",
  "./street/noon.webp",
  "./street/street.json",
  "./street/sun.bin",
  "./street/sunrise.webp",
  "./street/sunset.webp",
  "./walks.js"
];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('business-trouble-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request).catch(() => e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
