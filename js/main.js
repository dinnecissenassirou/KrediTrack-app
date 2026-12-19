// KrediTrack : point d'entrée. Charge les données, la langue, les pages, la navigation et le mode hors ligne.

import { load, getData, recover } from './core/store.js';
import { applyTheme } from './core/theme.js';
import { setLang, detectLang } from './core/i18n.js';
import { register, start, refresh } from './core/router.js';
import { registerSW } from './core/pwa.js';
import { buildNav, setActive } from './ui/nav.js';
import modules from './modules/index.js';
import { hasPin } from './core/lock.js';
import { unlockScreen } from './ui/lock.js';
import { maybeOnboard } from './ui/onboarding.js';
import { reschedule } from './core/notify.js';
import { startSync } from './core/sync.js';
import { initInstallBanner } from './ui/install-banner.js';

await recover(); // si le téléphone a vidé la mémoire, on retrouve le cahier dans la copie de secours
load();
setLang(getData().profile.langue || detectLang());
applyTheme(getData().profile.theme);

modules.forEach(register);
const navBox = document.getElementById('tabs');
buildNav(navBox);

let started = false;
let currentTab = null;

let syncRefreshT;
window.addEventListener('kredi-sync', () => { clearTimeout(syncRefreshT); syncRefreshT = setTimeout(() => { if (started && /^#?\/?(accueil)?$/.test(location.hash)) refresh(); }, 300); });

function launch() {
  startSync();
  started = true;
  start({
    root: document.getElementById('app'),
    onRoute: (route) => { currentTab = route.tab || null; setActive(currentTab); }
  });
  reschedule(getData());
}

// Quand la langue change : on redessine la barre du bas, la page, et on reprogramme les notifications.
window.addEventListener('kredi-lang', () => {
  buildNav(navBox);
  setActive(currentTab);
  if (started) { refresh(); reschedule(getData()); }
});

// Après chaque enregistrement, on met à jour les notifications d'échéance (un peu plus tard, une seule fois).
let notifTimer;
window.addEventListener('kredi-saved', () => {
  clearTimeout(notifTimer);
  notifTimer = setTimeout(() => { if (started) reschedule(getData()); }, 1500);
});

// Si un code secret existe, on le demande avant d'afficher quoi que ce soit.
if (hasPin()) unlockScreen().then(maybeOnboard).then(launch);
else maybeOnboard().then(launch);

// Quand l'application reste plus de 30 secondes en arrière-plan, le code est redemandé.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && hasPin() && Date.now() - hiddenAt > 30000 && !document.body.classList.contains('locked')) unlockScreen();
});

registerSW();
initInstallBanner(); // bandeau « Installer l'application » (navigateur seulement)
// Demande au téléphone de ne pas effacer les données de l'application.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
