// Mise en cache pour que l'application fonctionne sans connexion.
// À chaque nouvelle version : changer CACHE et ajouter tout nouveau fichier à FILES.
const CACHE = 'tracabilite-v17';
const JS = ['utils', 'state', 'domain', 'auth', 'ui', 'views', 'views-temp', 'views-allergens', 'views-registre', 'views-sani', 'backup',
  'actions-core', 'actions-profils', 'actions-dlc', 'actions-labels', 'actions-rec', 'actions-stock', 'actions-temp', 'actions-clean',
  'actions-allergens', 'actions-sani', 'actions-registre', 'actions-settings', 'actions-backup', 'install', 'cloud', 'compta', 'main'].map(n => `./js/${n}.js`);
const FILES = ['./', './index.html', './style.css', './manifest.webmanifest', './icon-192.png', './icon-512.png', './logo.jpg', './affiche.html', './qr.svg',
  './fonts/dm-sans.woff2', './fonts/lobster.woff2', ...JS];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (pour recevoir les mises à jour), cache si hors-ligne.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;   // jamais de cache pour le serveur cloud
  e.respondWith(
    // 'no-cache' : on revalide toujours auprès du serveur (sinon GitHub Pages fait réutiliser l'ancienne copie pendant 10 min).
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
