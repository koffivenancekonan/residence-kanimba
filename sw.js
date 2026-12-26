/* Résidence Kanimba — service worker minimal (rend l'application installable).
   Aucune page, réponse d'API ni donnée client n'est mise en cache : tout vient toujours du serveur. */
const CACHE = 'kanimba-pwa-v2';
const ICONES = ['./manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ICONES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
