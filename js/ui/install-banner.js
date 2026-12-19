// KrediTrack : bandeau « Installer l'application ».
// Il s'affiche à chaque ouverture dans un navigateur (pas dans l'application installée).
// Android : bouton « Installer » (vraie installation). iPhone : les 3 gestes à faire (Apple n'offre pas d'autre voie).
// La croix le cache jusqu'à la prochaine ouverture.

import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { t } from '../core/i18n.js';
import { canInstall, promptInstall, isStandalone } from '../core/pwa.js';

const FLAG = 'kt-ib-ferme';

function isNative() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
function isIos() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isAndroid() { return /Android/i.test(navigator.userAgent || ''); }
function closedThisVisit() { try { return sessionStorage.getItem(FLAG) === '1'; } catch (e) { return false; } }
function rememberClosed() { try { sessionStorage.setItem(FLAG, '1'); } catch (e) { /* tant pis */ } }

export function initInstallBanner() {
  if (isNative() || isStandalone() || closedThisVisit()) return;

  let box = null;
  let open = false;
  let installed = false;

  function visible() {
    if (installed) return false;
    // Sur ordinateur, on ne montre le bandeau que si le navigateur propose vraiment l'installation.
    return isIos() || isAndroid() || canInstall();
  }

  function stepsList() {
    const items = isIos()
      ? [t('Touche le bouton Partager, en bas de l’écran.'), t('Fais défiler et touche « Sur l’écran d’accueil ».'), t('Touche « Ajouter », puis ouvre KrediTrack depuis son icône.')]
      : [t('Touche les trois points ⋮ en haut du navigateur.'), t('Touche « Installer l’application » (ou « Ajouter à l’écran d’accueil »).'), t('Confirme, puis ouvre KrediTrack depuis son icône.')];
    const ol = h('ol', { class: 'ib-steps' }, items.map((s, i) => h('li', null, h('span', { class: 'ib-n' }, String(i + 1)), h('span', null, s))));
    const kids = [ol];
    if (isIos()) {
      kids.push(h('p', { class: 'ib-note' }, icon('share'), h('span', null, t('Si tu ne vois pas l’option, ouvre cette page avec Safari.'))));
    }
    return h('div', { class: 'ib-help' }, kids);
  }

  function render() {
    if (!box) return;
    box.textContent = '';
    if (!visible()) { box.hidden = true; document.documentElement.classList.remove('has-ib'); document.documentElement.style.removeProperty('--ib-h'); return; }
    box.hidden = false;
    document.documentElement.classList.add('has-ib');

    const direct = canInstall();
    const action = direct
      ? h('button', { type: 'button', class: 'ib-btn', onclick: async () => { const ok = await promptInstall(); if (ok) { installed = true; } render(); } }, t('Installer'))
      : h('button', { type: 'button', class: 'ib-btn', 'aria-expanded': open ? 'true' : 'false', onclick: () => { open = !open; render(); } }, t('Comment faire ?'));

    const row = h('div', { class: 'ib-row' },
      h('img', { class: 'ib-logo', src: 'icons/icon-192.png', alt: '', width: '36', height: '36' }),
      h('div', { class: 'ib-txt' },
        h('strong', null, t('Installer KrediTrack')),
        h('span', null, t('Marche aussi sans internet.'))),
      action,
      h('button', { type: 'button', class: 'ib-x', 'aria-label': t('Fermer'), onclick: () => { rememberClosed(); box.remove(); box = null; document.documentElement.classList.remove('has-ib'); document.documentElement.style.removeProperty('--ib-h'); } }, icon('x')));
    box.append(row);
    if (!direct && open) box.append(stepsList());
    measure();
  }

  function measure() {
    if (!box || box.hidden) return;
    document.documentElement.style.setProperty('--ib-h', box.offsetHeight + 'px');
  }

  box = h('div', { class: 'ib', role: 'region', 'aria-label': t('Installer KrediTrack') });
  document.body.prepend(box);
  render();

  if (window.ResizeObserver) new ResizeObserver(measure).observe(box);
  window.addEventListener('resize', measure);
  window.addEventListener('kredi-lang', render);
  window.addEventListener('appinstalled', () => { installed = true; render(); });
  // Le navigateur annonce parfois l'installation possible après le chargement : on remet à jour le bouton.
  window.addEventListener('beforeinstallprompt', () => setTimeout(render, 0));
}
