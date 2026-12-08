/* Our Memories service worker: instant start + offline viewing. */
const VERSION = 'v1';
const SHELL = `om-shell-${VERSION}`;
const STATIC = `om-static-${VERSION}`;
const PHOTOS = `om-photos-${VERSION}`;
const MAX_PHOTOS = 300;

self.addEventListener('install', (event) => {
  // Save the app shell plus the scripts it starts with, so the app can open with no connection.
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll(['/', '/manifest.json']);
      const html = await (await shell.match('/')).text();
      await shell.put('/index.html', new Response(html, { headers: { 'Content-Type': 'text/html' } }));
      const files = [...html.matchAll(/(?:src|href)="(\/(?:_expo|assets)\/[^"]+)"/g)].map((m) => m[1]);
      await (await caches.open(STATIC)).addAll(files);
    })().catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('om-') && ![SHELL, STATIC, PHOTOS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page tells us which files it already loaded before we were in control, so we can save them too.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'precache' || !Array.isArray(event.data.urls)) return;
  const urls = event.data.urls.filter((u) => typeof u === 'string' && u.startsWith(self.location.origin) && !u.endsWith('/sw.js'));
  event.waitUntil(
    caches.open(STATIC).then((cache) =>
      Promise.all(urls.map(async (u) => (await cache.match(u)) || cache.add(u).catch(() => {}))),
    ),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request, cacheName, limit) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') {
    cache.put(request, res.clone());
    if (limit) trim(cacheName, limit);
  }
  return res;
}

async function networkFirstPage(request) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put('/index.html', res.clone());
    return res;
  } catch {
    return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Pages: try the network, fall back to the saved app shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(networkFirstPage(req));
    return;
  }

  // Photos from Supabase Storage (signed links are reused for days, so cache by full URL).
  if (url.pathname.includes('/storage/v1/object/sign/')) {
    event.respondWith(cacheFirst(req, PHOTOS, MAX_PHOTOS));
    return;
  }

  // Never cache Supabase data, auth or realtime.
  if (url.origin !== self.location.origin) {
    if (url.hostname.endsWith('fonts.gstatic.com') || url.hostname.endsWith('fonts.googleapis.com')) {
      event.respondWith(cacheFirst(req, STATIC));
    }
    return;
  }

  // App code, fonts, icons: file names change on every build, so cache-first is safe.
  if (url.pathname.startsWith('/_expo/') || url.pathname.startsWith('/assets/') || /\.(js|css|woff2?|ttf|png|jpg|svg|ico)$/.test(url.pathname)) {
    if (url.pathname === '/sw.js') return;
    event.respondWith(cacheFirst(req, STATIC));
  }
});

// ---------- Push notifications ----------
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Our Memories';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag || undefined,
      renotify: !!data.tag,
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of wins) {
        if (w.url.startsWith(self.location.origin)) {
          await w.focus();
          if ('navigate' in w) await w.navigate(url).catch(() => {});
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
