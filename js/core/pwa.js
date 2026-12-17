// KrediTrack : installation sur le téléphone et mode hors ligne.

let deferred = null;
const listeners = [];

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e;
  listeners.forEach((f) => f());
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  listeners.forEach((f) => f());
});

/** Vrai si le navigateur propose d'installer l'application. */
export function canInstall() { return !!deferred; }
export async function promptInstall() {
  if (!deferred) return false;
  deferred.prompt();
  const choice = await deferred.userChoice;
  deferred = null;
  return choice.outcome === 'accepted';
}
/** Vrai si l'application est ouverte depuis l'icône (installée). */
export function isStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
/** Vrai quand l'application est prête à marcher sans internet. */
export function offlineReady() { return !!(navigator.serviceWorker && navigator.serviceWorker.controller); }

export function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  // Dans l'application des boutiques (Capacitor), les fichiers sont déjà dans l'application : pas besoin de service worker.
  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Mode hors ligne indisponible :', err));
  });
}
