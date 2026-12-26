// Enregistre le service worker (actif seulement sur HTTPS ou sur localhost)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((e) => console.warn('Service worker non enregistré', e));
  });
}
