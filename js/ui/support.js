// KrediTrack : messages à l'assistance (page Aide), seulement si la synchronisation est configurée.

import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { enabled, syncState, sendTicket, replyTicket, myTickets } from '../core/sync.js';
import { fmtDate } from '../core/utils.js';
import { toast } from './components.js';

export function supportBlock() {
  if (!enabled() || !syncState().merchantId) return null;
  const box = h('section', { class: 'glass panel' });
  const list = h('div', { class: 'stack' });
  const txt = h('textarea', { id: 'sp-txt', rows: '3', maxlength: '2000', placeholder: t('Écris ta question ici') });
  const err = h('p', { class: 'err', role: 'alert' });

  async function load() {
    try {
      const rows = await myTickets();
      list.replaceChildren(...rows.map((tk) => h('div', { class: 'ticket' },
        h('strong', {}, tk.sujet), h('span', { class: 'muted small' }, ' · ' + fmtDate(String(tk.date).slice(0, 10))),
        (tk.msgs || []).map((m) => h('p', { class: 'bubble ' + (m.de === 'a' ? 'team' : 'me') }, (m.de === 'a' ? t('Assistance') + ' : ' : '') + m.texte)),
        h('button', { type: 'button', class: 'btn ghost small', onclick: async () => {
          txt.value = ''; txt.dataset.reply = tk.id; txt.placeholder = t('Ta réponse'); txt.focus();
        } }, t('Répondre')))));
    } catch (e) { list.replaceChildren(h('p', { class: 'muted small' }, e.offline ? t('Pas de connexion internet.') : '')); }
  }

  box.append(h('h3', {}, t('Écrire à l’assistance')),
    txt, err,
    h('div', { class: 'formactions' }, h('button', {
      type: 'button', class: 'btn', onclick: async (e) => {
        err.textContent = '';
        const v = txt.value.trim();
        if (v.length < 2) { err.textContent = t('Écris ton message.'); return; }
        e.target.disabled = true;
        try {
          if (txt.dataset.reply) { await replyTicket(txt.dataset.reply, v); delete txt.dataset.reply; txt.placeholder = t('Écris ta question ici'); }
          else await sendTicket('', v);
          txt.value = ''; toast(t('Message envoyé')); await load();
        } catch (x) { err.textContent = x.offline ? t('Pas de connexion internet.') : t('Envoi impossible pour le moment.'); }
        e.target.disabled = false;
      }
    }, t('Envoyer'))),
    list);
  load();
  return box;
}
