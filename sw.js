// CourtStat Service Worker v13
// Caches the app shell for full offline operation

const CACHE_NAME = 'courtstat-v13';

// Hostnames that should always go straight to network — never intercept
const PASSTHROUGH_HOSTS = [
  'script.google.com',
  'sheets.googleapis.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

// Install — cache core app shell
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.addAll([
        new Request('/courtstat/index.html',{cache:'reload'}),
        '/courtstat/manifest.json'
      ])
    )
  );
  self.skipWaiting();
});

// Activate — clean up old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k.startsWith('courtstat-v') && k !== CACHE_NAME).map(k => caches.delete(k))
      )
    )
  );
  event.waitUntil(self.clients.claim());
});

// Fetch — let external/API calls pass through, cache-first for app shell
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Let the browser handle all external API calls natively — no interception
  if (PASSTHROUGH_HOSTS.some(h => url.hostname.includes(h))) {
    return;
  }

  // Only cache GET requests
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith('/courtstat/')) {
    return;
  }

  // Look for updates on each app launch. Only store a valid CourtStat page.
  if (event.request.mode === 'navigate') {
    if (url.origin !== self.location.origin || !['/courtstat/', '/courtstat/index.html'].includes(url.pathname)) return;
    event.respondWith((async () => {
      let response;
      try {
        response = await fetch(event.request, {cache:'reload'});
      } catch {
        return (await caches.match('/courtstat/index.html', {cacheName:CACHE_NAME})) || Response.error();
      }
      if (response.ok && !response.redirected && response.headers.get('content-type')?.includes('text/html')) {
        try {
          const html = await response.clone().text();
          if (html.includes('id="view-game"')) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put('/courtstat/index.html', response.clone());
          }
        } catch { /* A cache write failure should never block the page. */ }
      }
      return response;
    })());
    return;
  }
  // Cache-first for static assets
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;

      return fetch(event.request).then(response => {
        // Only cache valid same-origin responses
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Offline fallback for page navigation
        if (event.request.mode === 'navigate') {
          return caches.match('/courtstat/index.html');
        }
        // Return a valid empty response for everything else
        return new Response('', { status: 408, statusText: 'Offline' });
      });
    })
  );
});
