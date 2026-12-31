// KrediTrack : fenêtre « Télécharger KrediTrack » (installation de l'application).
// Elle s'affiche au milieu de l'écran à chaque ouverture dans un navigateur (jamais dans l'application installée).
// Android : un bouton lance la vraie installation. iPhone : les 3 gestes à faire (Apple n'offre pas d'autre voie).
// « Plus tard » la ferme jusqu'à la prochaine ouverture.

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
  let lastFocus = null;

  function wanted() {
    if (installed) return false;
    // Sur ordinateur, on ne montre la fenêtre que si le navigateur propose vraiment l'installation.
    return isIos() || isAndroid() || canInstall();
  }

  function close() {
    rememberClosed();
    document.removeEventListener('keydown', onKey);
    if (box) { box.remove(); box = null; }
    document.documentElement.classList.remove('has-ib');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* tant pis */ } }
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  function stepsList() {
    const items = isIos()
      ? [t('Touche le bouton Partager, en bas de l’écran.'), t('Fais défiler et touche « Sur l’écran d’accueil ».'), t('Touche « Ajouter », puis ouvre KrediTrack depuis son icône.')]
      : [t('Touche les trois points ⋮ en haut du navigateur.'), t('Touche « Installer l’application » (ou « Ajouter à l’écran d’accueil »).'), t('Confirme, puis ouvre KrediTrack depuis son icône.')];
    const ol = h('ol', { class: 'ib-steps' }, items.map((s, i) => h('li', null, h('span', { class: 'ib-n' }, String(i + 1)), h('span', null, s))));
    const kids = [ol];
    if (isIos()) kids.push(h('p', { class: 'ib-note' }, icon('share'), h('span', null, t('Si tu ne vois pas l’option, ouvre cette page avec Safari.'))));
    return h('div', { class: 'ib-help' }, kids);
  }

  function render() {
    if (!box) return;
    if (!wanted()) { close(); return; }
    box.textContent = '';
    document.documentElement.classList.add('has-ib');

    const direct = canInstall();
    const action = direct
      ? h('button', { type: 'button', class: 'ib-btn', onclick: async () => { const ok = await promptInstall(); if (ok) installed = true; render(); } }, t('Télécharger l’application'))
      : h('button', { type: 'button', class: 'ib-btn', 'aria-expanded': open ? 'true' : 'false', onclick: () => { open = !open; render(); } }, t('Comment faire ?'));

    const card = h('div', { class: 'ib-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ib-titre' },
      h('button', { type: 'button', class: 'ib-x', 'aria-label': t('Fermer'), onclick: close }, icon('x')),
      h('img', { class: 'ib-logo', src: 'icons/icon-192.png', alt: '', width: '84', height: '84' }),
      h('h2', { id: 'ib-titre', class: 'ib-titre' }, t('Télécharger KrediTrack')),
      h('p', { class: 'ib-sous' }, t('Installe l’application sur ton téléphone. Gratuit, et elle marche sans internet.')),
      action,
      (!direct && open) ? stepsList() : null,
      h('button', { type: 'button', class: 'ib-later', onclick: close }, t('Plus tard')));
    box.append(card);
  }

  box = h('div', { class: 'ib', onclick: (e) => { if (e.target === box) close(); } });
  lastFocus = document.activeElement;
  // Un court instant d'attente : la page se dessine d'abord, puis la fenêtre apparaît.
  setTimeout(() => {
    if (!box) return;
    document.body.append(box);
    document.addEventListener('keydown', onKey);
    render();
    const b = box && box.querySelector('.ib-btn');
    if (b) b.focus({ preventScroll: true });
  }, 500);

  window.addEventListener('kredi-lang', render);
  window.addEventListener('appinstalled', () => { installed = true; render(); });
  // Le navigateur annonce parfois l'installation possible après le chargement : on met le bouton à jour.
  window.addEventListener('beforeinstallprompt', () => setTimeout(render, 0));
}
