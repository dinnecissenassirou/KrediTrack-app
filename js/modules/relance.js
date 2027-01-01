// KrediTrack : page « À relancer » (clients en retard et échéances proches, avec bouton de rappel).

import { h, avatarEl } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { go } from '../core/router.js';
import { t, tn } from '../core/i18n.js';
import { getData } from '../core/store.js';
import { overview, balance, nextDue } from '../core/domain.js';
import { money, dayDiff, fmtDate, lateText, relDays } from '../core/utils.js';
import { call } from '../core/native.js';
import { clientNumber, reminderText } from '../core/contact.js';
import { subbar, sectionTitle, emptyBox } from '../ui/components.js';
import { sendSheet } from '../ui/send.js';

/** Une carte de client à relancer (utilisée ici et sur l'accueil). */
export function row(c) {
  const due = nextDue(c);
  const diff = due ? dayDiff(due) : null;
  const late = diff !== null && diff < 0;
  return h('li', {}, h('div', { class: 'glass relrow' + (late ? ' late' : '') },
    h('button', { type: 'button', class: 'relhead', onclick: () => go('client/' + c.id) },
      avatarEl(c.nom),
      h('span', { class: 'name' }, c.nom),
      h('span', { class: 'amount' }, money(Math.max(balance(c), 0))),
      h('span', { class: 'sub' }, due ? (late ? lateText(diff) : t('Échéance {quand}', { quand: relDays(due) })) + ' · ' + fmtDate(due) : t('Sans échéance'))),
    h('div', { class: 'rowactions' },
      h('button', { type: 'button', class: 'btn small', onclick: () => sendSheet(c, t('Rappel pour {nom}', { nom: c.nom }), reminderText(c)) }, icon('chat'), t('Rappeler')),
      c.tel ? h('button', { type: 'button', class: 'btn ghost small', onclick: () => call(clientNumber(c)) }, icon('phone'), t('Appeler')) : null)));
}

function render() {
  const data = getData();
  const soonDays = Number(data.profile.alerte) || 3;
  const ov = overview(data, soonDays);
  if (!ov.lateClients.length && !ov.soon.length) {
    return [subbar(t('À relancer'), 'accueil'),
      emptyBox(h('p', {}, ov.debtors.length ? t('Aucun client n’a dépassé son échéance.') : t('Aucune dette en cours dans ton cahier.')),
        h('button', { type: 'button', class: 'btn', onclick: () => go('clients') }, t('Voir les clients')))];
  }
  return [
    subbar(t('À relancer'), 'accueil'),
    ov.lateClients.length ? sectionTitle(tn(ov.lateClients.length, '{n} client en retard|{n} clients en retard')) : null,
    ov.lateClients.length ? h('ul', { class: 'clist' }, ov.lateClients.map(row)) : null,
    ov.soon.length ? sectionTitle(t('Échéances proches')) : null,
    ov.soon.length ? h('ul', { class: 'clist' }, ov.soon.map(row)) : null
  ];
}

export default {
  id: 'relance',
  routes: [{ path: 'relancer', tab: 'accueil', render }]
};
