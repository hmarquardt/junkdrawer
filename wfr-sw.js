// File-scoped Service Worker for Wildlife Field Recorder.
// Caches only the WFR app shell and pinned runtime libraries so offline reload works
// without interfering with other Junkdrawer apps on the shared GitHub Pages origin.
const WFR_CACHE_VERSION = '2026.12.13.2';
const SHELL_CACHE = 'junkdrawer-wfr-shell-' + WFR_CACHE_VERSION;
const SHELL_FILES = [
  './wildlife-field-recorder.html',
  './wfr-quick-markers-catalog.js?v=' + WFR_CACHE_VERSION,
  './wfr-quick-markers-engine.js?v=' + WFR_CACHE_VERSION
];
const CDN_LIBS = [
  'https://cdn.jsdelivr.net/npm/dexie@4.0.11/dist/dexie.min.js',
  'https://cdn.jsdelivr.net/npm/exifr@6.3.0/dist/full.umd.js',
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.min.js',
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'
];

const SHELL_URLS = new Set(SHELL_FILES.map(path => new URL(path, self.location.href).href));
const PAGE_URL = new URL('./wildlife-field-recorder.html', self.location.href).href;
const CDN_URLS = new Set(CDN_LIBS);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL_FILES.map(path => new Request(path, { cache: 'reload' })));
    // Best-effort precache of pinned CDN libraries so offline reload works even if a CDN is unreachable later.
    await Promise.allSettled(
      CDN_LIBS.map(async url => {
        const res = await fetch(url, { mode: 'cors' });
        if (res && res.ok) await cache.put(url, res);
      })
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name === SHELL_CACHE || !name.startsWith('junkdrawer-wfr-shell-')) continue;
      await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  if (event.request.mode === 'navigate') {
    const cleanUrl = new URL(url.href);
    cleanUrl.search = '';
    cleanUrl.hash = '';
    if (cleanUrl.href === PAGE_URL) {
      event.respondWith((async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const response = await fetch(event.request);
          if (response && response.ok && response.type === 'basic') {
            await cache.put(PAGE_URL, response.clone());
          }
          return response;
        } catch (err) {
          const cached = await cache.match(PAGE_URL);
          if (cached) return cached;
          throw err;
        }
      })());
      return;
    }
  }

  if (SHELL_URLS.has(url.href) || (url.origin === self.location.origin && (url.pathname.endsWith('/wfr-quick-markers-catalog.js') || url.pathname.endsWith('/wfr-quick-markers-engine.js')))) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      try {
        const response = await fetch(event.request);
        if (response && response.ok && response.type === 'basic') {
          await cache.put(url.href, response.clone());
        }
        return response;
      } catch (err) {
        const exact = await cache.match(url.href);
        if (exact) return exact;
        const loose = await cache.match(url.href, { ignoreSearch: true });
        if (loose) return loose;
        throw err;
      }
    })());
    return;
  }

  if (CDN_URLS.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cached = await cache.match(url.href);
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response && response.ok) {
        await cache.put(url.href, response.clone());
      }
      return response;
    })());
  }
});
