/* AJ Games service worker: makes the app installable and playable offline.
 * Pages and code: network first (always fresh when online), cached copy when offline.
 * Google Fonts: cache first.
 * Bump VERSION when adding or renaming files.
 */
const VERSION = 'aj-v7';
const FILES = [
    './',
    'index.html',
    'about.html',
    'style.css',
    'themes/themes.css',
    'app.js',
    'manifest.webmanifest',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/maskable-512.png',
    'icons/apple-touch-icon.png',
    'play/higher-or-lower.html',
    'play/higher-or-lower.js',
    'play/kings-cup.html',
    'play/kings-cup.js',
    'play/liars-dice.html',
    'play/liars-dice.js',
    'play/mia.html',
    'play/mia.js',
    'play/most-likely-to.html',
    'play/most-likely-to.js',
    'play/never-have-i-ever.html',
    'play/never-have-i-ever.js',
    'play/opus.html',
    'play/party.html',
    'play/party.js',
    'play/party-cards.js',
    'play/more-prompts.js',
    'play/truth-or-drink.html',
    'play/truth-or-drink.js',
    'play/paranoia.html',
    'play/paranoia.js',
    'play/screw-the-dealer.html',
    'play/screw-the-dealer.js',
    'play/beer-pong.html',
    'play/beer-pong.js',
    'play/packs.html',
    'play/packs.js',
    'play/opus.js',
    'play/play.css',
    'play/prompts.js',
    'play/pyramid.html',
    'play/pyramid.js',
    'play/ride-the-bus.html',
    'play/ride-the-bus.js',
    'play/shared.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'aj-fonts').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('aj-fonts').then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(async () => (await caches.match(req, { ignoreSearch: true }))
    || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
