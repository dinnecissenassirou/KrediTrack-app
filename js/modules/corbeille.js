// KrediTrack : corbeille (les clients et dettes supprimés restent 30 jours avant d'être effacés pour de bon).

import { h } from '../core/dom.js';
import { go, refresh } from '../core/router.js';
import { t, tn } from '../core/i18n.js';
import { getData, restoreTrash, deleteTrash, emptyTrash, trashDaysLeft } from '../core/store.js';
import { debtTotal } from '../core/domain.js';
import { money, fmtDate } from '../core/utils.js';
import { toast, twoStep, subbar, emptyBox } from '../ui/components.js';

function render() {
  const list = getData().trash;
  if (!list.length) {
    return [subbar(t('Corbeille'), 'profil'), emptyBox(h('p', {}, t('La corbeille est vide.')), h('p', { class: 'muted small' }, t('Ce que tu supprimes reste ici 30 jours.')))];
  }
  return [
    subbar(t('Corbeille'), 'profil'),
    h('p', { class: 'muted small' }, t('Ce que tu supprimes reste ici 30 jours, puis il est effacé pour de bon.')),
    h('ul', { class: 'clist' }, list.map((e) => {
      const isClient = e.kind === 'client';
      const title = isClient ? e.client.nom : t('Dette de {nom}', { nom: e.clientSnap.nom || '?' });
      const detail = isClient
        ? tn(e.client.debts.length, '{n} dette|{n} dettes')
        : t('Dette du {date} · {total}', { date: fmtDate(e.debt.date), total: money(debtTotal(e.debt)) });
      return h('li', {}, h('div', { class: 'glass trashitem' },
        h('strong', {}, title),
        h('span', { class: 'meta' }, (isClient ? t('Client') : t('Dette')) + ' · ' + detail),
        h('span', { class: 'meta' }, t('Supprimé le {date}', { date: fmtDate(e.at) }) + ' · ' + tn(trashDaysLeft(e), '{n} jour restant|{n} jours restants')),
        h('div', { class: 'rowactions' },
          h('button', { type: 'button', class: 'btn small', onclick: () => { restoreTrash(e.id); toast(t('Restauré')); if (isClient) go('client/' + e.client.id); else refresh(); } }, t('Restaurer')),
          twoStep(t('Effacer pour de bon'), t('Confirmer'), () => { deleteTrash(e.id); toast(t('Effacé')); refresh(); }))));
    })),
    h('div', { class: 'actions' }, twoStep(t('Vider la corbeille'), t('Confirmer : tout effacer'), () => { emptyTrash(); toast(t('Corbeille vidée')); refresh(); }))
  ];
}

export default {
  id: 'corbeille',
  routes: [{ path: 'corbeille', tab: 'profil', render }]
};
