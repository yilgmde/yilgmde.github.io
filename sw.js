/* Yilgmdé : service worker (ouverture hors ligne, comme une application)
   À chaque mise à jour du site, changez VERSION pour que les téléphones récupèrent les nouveaux fichiers. */
const VERSION = 'yilgmde-v1.1.0';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/vitrine.css',
  'js/config.js',
  'js/app.js',
  'js/vitrine.js',
  'fonts/maven-pro.woff2',
  'assets/logo-h.png',
  'assets/logo-h-inverse.png',
  'assets/svc-collecte.jpg',
  'assets/svc-domicile.jpg',
  'assets/logo-v-inverse.png',
  'assets/symbole.png',
  'assets/symbole-blanc.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      // Google Apps Script, WhatsApp : toujours en direct

  // Pages : réseau d'abord (mises à jour immédiates), cache si pas de connexion
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put('index.html', copy));
        return res;
      }).catch(() => caches.match('index.html'))
    );
    return;
  }

  // Réglages : réseau d'abord pour prendre en compte une nouvelle adresse Google
  if (url.pathname.endsWith('/js/config.js')) {
    e.respondWith(
      fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Fichiers statiques : cache d'abord, puis mise à jour en arrière-plan
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
