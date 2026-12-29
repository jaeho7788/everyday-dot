// 앱 파일을 한 벌로 저장해 두고 인터넷 없이도 연다.
// 파일을 고치면 VERSION이 바뀌어야 휴대폰이 새 한 벌을 받는다(sw.test.mjs가 확인한다).
const VERSION = 'bb755831';
const FILES = ['./', 'style.css', 'app.js', 'stats.js', 'pdf.js', 'sync.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
const CACHE = `everyday-dot-${VERSION}`;

self.addEventListener('install', e => e.waitUntil((async () => {
  await (await caches.open(CACHE)).addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('everyday-dot-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => await (await caches.open(CACHE)).match(e.request.url) ?? fetch(e.request))());
});
