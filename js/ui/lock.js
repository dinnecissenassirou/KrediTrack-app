// KrediTrack : écran du code secret (clavier à chiffres).
//   unlockScreen()          demande le code ; rend une promesse finie quand le bon code est entré
//   pinDialog({mode,...})   'create' (choisir + confirmer), 'verify' (redemander le code actuel)

import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { PIN_LENGTH, checkPin, setPin, removePin, waitSeconds } from '../core/lock.js';
import { clearClients, getData } from '../core/store.js';
import { t } from '../core/i18n.js';
import { biometricAvailable, biometricCheck } from '../core/native.js';
import { twoStep } from './components.js';

let current = null; // un seul écran de code à la fois

function close() {
  if (!current) return;
  document.removeEventListener('keydown', current.onKey, true);
  current.el.remove();
  document.body.classList.remove('locked');
  current = null;
}

/**
 * Ouvre le clavier. `onPin(pin)` est appelé quand 4 chiffres sont saisis ; il rend
 * null (c'est bon, on ferme), ou un texte d'erreur (on secoue et on recommence).
 */
function openPad({ title, sub, cancelable, onCancel, onPin, extra }) {
  close();
  let pin = '';
  let busy = false;
  const dots = Array.from({ length: PIN_LENGTH }, () => h('i'));
  const dotsBox = h('div', { class: 'lock-dots', 'aria-hidden': 'true' }, dots);
  const msg = h('p', { class: 'lock-msg', role: 'alert' }, '');
  const titleEl = h('h1', {}, title);
  const subEl = h('p', { class: 'lock-sub' }, sub || '');

  function paint() { dots.forEach((d, i) => d.classList.toggle('on', i < pin.length)); }
  async function push(d) {
    if (busy || pin.length >= PIN_LENGTH) return;
    const w = waitSeconds();
    if (w > 0) { msg.textContent = t('Trop d’erreurs. Attends {n} secondes.', { n: w }); return; }
    pin += d; paint(); msg.textContent = '';
    if (pin.length === PIN_LENGTH) {
      busy = true;
      const entered = pin;
      const err = await onPin(entered, api);
      busy = false;
      if (err === 'continue') { pin = ''; paint(); return; }
      if (err) {
        msg.textContent = err;
        dotsBox.classList.remove('shake'); void dotsBox.offsetWidth; dotsBox.classList.add('shake');
        if (navigator.vibrate) navigator.vibrate(80);
        pin = ''; paint();
      }
    }
  }
  function back() { if (!busy) { pin = pin.slice(0, -1); paint(); } }

  const keys = [];
  ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach((d) => keys.push(h('button', { type: 'button', class: 'key', onclick: () => push(d) }, d)));
  keys.push(h('span'));
  keys.push(h('button', { type: 'button', class: 'key', onclick: () => push('0') }, '0'));
  keys.push(h('button', { type: 'button', class: 'key ghost', 'aria-label': t('Effacer un chiffre'), onclick: back }, icon('backspace')));

  const onKey = (e) => {
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); push(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); back(); }
    else if (e.key === 'Escape' && cancelable) { e.preventDefault(); close(); if (onCancel) onCancel(); }
  };
  document.addEventListener('keydown', onKey, true);

  const api = {
    setTitle: (t, s) => { titleEl.textContent = t; subEl.textContent = s || ''; },
    close
  };
  const el = h('div', { class: 'lock', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'lock-box' },
      h('div', { class: 'lock-ico' }, icon('lock')),
      titleEl, subEl, dotsBox, msg,
      h('div', { class: 'keypad' }, keys),
      cancelable ? h('button', { type: 'button', class: 'linkbtn', onclick: () => { close(); if (onCancel) onCancel(); } }, t('Annuler')) : null,
      extra || null));
  document.body.classList.add('locked');
  document.body.append(el);
  current = { el, onKey };
  return api;
}

/** Écran de démarrage : on ne passe que avec le bon code. */
export function unlockScreen() {
  return new Promise((resolve) => {
    const forgot = h('div', { class: 'lock-forgot' });
    const showForgot = () => forgot.replaceChildren(
      h('p', { class: 'lock-sub' }, t('Sans le code, la seule solution est d’effacer le cahier de ce téléphone. Tu pourras ensuite restaurer ta dernière sauvegarde.')),
      twoStep(t('Effacer et entrer'), t('Confirmer : tout effacer'), () => { clearClients(); removePin(); close(); resolve(); }, 'btn danger small'));
    const useBio = async () => { if (await biometricCheck(t('Ouvrir KrediTrack'))) { close(); resolve(); } };
    const bioBtn = h('button', { type: 'button', class: 'linkbtn small', hidden: true, onclick: useBio }, t('Utiliser l’empreinte'));
    openPad({
      title: t('Code secret'), sub: t('Entre ton code pour ouvrir KrediTrack'),
      extra: h('div', {}, bioBtn, h('br'), h('button', { type: 'button', class: 'linkbtn small', onclick: showForgot }, t('Code oublié ?')), forgot),
      onPin: async (pin) => {
        if (await checkPin(pin)) { close(); resolve(); return null; }
        const w = waitSeconds();
        return w > 0 ? t('Trop d’erreurs. Attends {n} secondes.', { n: w }) : t('Code incorrect');
      }
    });
    if (getData().profile.biometrie) {
      biometricAvailable().then((ok) => { if (ok) { bioBtn.hidden = false; useBio(); } });
    }
  });
}

/** Choisir un nouveau code (2 saisies). `done(true)` si le code est enregistré. */
export function createPin(done) {
  let first = '';
  openPad({
    title: t('Nouveau code'), sub: t('Choisis un code de {n} chiffres', { n: PIN_LENGTH }), cancelable: true, onCancel: () => done(false),
    onPin: async (pin, api) => {
      if (!first) { first = pin; api.setTitle(t('Confirme le code'), t('Entre le même code encore une fois')); return 'continue'; }
      if (pin !== first) { first = ''; api.setTitle(t('Nouveau code'), t('Les deux codes ne sont pas pareils. Recommence.')); return t('Codes différents'); }
      await setPin(pin); close(); done(true); return null;
    }
  });
}

/** Redemander le code actuel (avant de le retirer ou de le changer). */
export function verifyPin(done) {
  openPad({
    title: t('Code actuel'), sub: t('Entre ton code pour continuer'), cancelable: true, onCancel: () => done(false),
    onPin: async (pin) => {
      if (await checkPin(pin)) { close(); done(true); return null; }
      return t('Code incorrect');
    }
  });
}
