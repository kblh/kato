// Service worker: shell aplikace + data.json (network-first, cache jako offline záloha). Gist API se nikdy neukládá.
const CACHE = 'kato-v28';
const SHELL = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'fonts/geist-mono-latin.woff2', 'fonts/geist-mono-latin-ext.woff2',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'vendor/ts-fsrs.mjs',
  'app/main.js', 'app/router.js', 'app/store.js', 'app/srs.js', 'app/progress.js', 'app/merge.js',
  'app/gist.js', 'app/sync.js', 'app/tts.js', 'app/settings.js', 'app/overview.js',
  'app/ui/dom.js', 'app/ui/header.js', 'app/ui/lessoncard.js', 'app/ui/itemlist.js',
  'app/views/home.js', 'app/views/lessons.js', 'app/views/lesson.js', 'app/views/revision.js', 'app/views/review.js',
  'app/views/listen.js', 'app/views/stats.js', 'app/views/settings.js',
  'data.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // network-first: nové verze se projeví hned, cache slouží jen offline
    try {
      const res = await fetch(req, { cache: 'no-cache' }); // obejde i HTTP cache GitHub Pages
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      return req.mode === 'navigate' ? cache.match('index.html') : Response.error();
    }
  })());
});
