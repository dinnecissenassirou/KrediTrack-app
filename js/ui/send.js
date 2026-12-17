// KrediTrack : fenêtre « Envoyer un message au client » (rappel ou reçu) par WhatsApp, SMS ou partage.

import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { t } from '../core/i18n.js';
import { whatsapp, sms, shareText } from '../core/native.js';
import { clientNumber } from '../core/contact.js';
import { openSheet, toast, copyText } from './components.js';

/** Ouvre la fenêtre. `text` est le message de départ ; le commerçant peut le changer avant d'envoyer. */
export function sendSheet(client, title, text) {
  const num = clientNumber(client);
  const box = h('textarea', { id: 'msg-text', class: 'msgbox', 'aria-label': t('Message'), rows: '7' });
  box.value = text;
  let sheet;
  const act = (fn) => async () => { const ok = await fn(); if (ok === false) toast(t('Impossible d’ouvrir l’application')); else sheet.close(); };
  sheet = openSheet(title,
    h('p', { class: 'muted small' }, num ? t('Pour {nom} · +{tel}', { nom: client.nom, tel: num }) : t('Ce client n’a pas de numéro de téléphone.')),
    box,
    h('div', { class: 'sendgrid' },
      num ? h('button', { type: 'button', class: 'btn wa', onclick: act(() => whatsapp(num, box.value)) }, icon('chat'), 'WhatsApp') : null,
      num ? h('button', { type: 'button', class: 'btn ghost', onclick: act(() => sms(num, box.value)) }, icon('sms'), t('SMS')) : null,
      h('button', { type: 'button', class: 'btn ghost', onclick: async () => { const r = await shareText(title, box.value); if (r === 'copied') toast(t('Message copié')); else if (r === 'failed') toast(t('Partage impossible')); else sheet.close(); } }, icon('share'), t('Partager')),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => copyText(box.value, t('Message copié')) }, icon('copy'), t('Copier'))));
  return sheet;
}
