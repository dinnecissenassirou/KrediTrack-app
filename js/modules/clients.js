// KrediTrack : liste des clients (onglets Tous / Soldé / Partiel / Non payé, recherche) et modification d'un client.

import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { go } from '../core/router.js';
import { t } from '../core/i18n.js';
import { getData, save } from '../core/store.js';
import { statusOf, balance, isLate, matches, statusCounts, findByTel } from '../core/domain.js';
import { canAddClient } from '../core/plan.js';
import { toast, subbar, roundButton, field, clientCard, storageWarning, dupClientBox } from '../ui/components.js';

let query = '';
let filter = 'all';

function renderList() {
  const data = getData();
  const counts = statusCounts(data);
  const listBox = h('div');

  function fill() {
    const list = data.clients
      .filter((c) => (filter === 'all' || statusOf(c) === filter) && matches(c, query))
      .sort((a, b) => {
        const la = isLate(a) ? 1 : 0;
        const lb = isLate(b) ? 1 : 0;
        if (la !== lb) return lb - la;
        if (balance(a) !== balance(b)) return balance(b) - balance(a);
        return a.nom.localeCompare(b.nom);
      });
    let msg = null;
    if (!list.length) {
      if (query.trim()) msg = t('Aucun client ne correspond à « {texte} ».', { texte: query.trim() });
      else if (filter !== 'all') msg = t('Aucun client dans cette catégorie.');
      else msg = t('Ton cahier est vide. Ajoute ton premier client.');
    }
    listBox.replaceChildren(...(list.length ? [h('ul', { class: 'clist' }, list.map(clientCard))]
      : [h('div', { class: 'glass empty' }, h('p', {}, msg),
        !data.clients.length ? h('button', { type: 'button', class: 'btn', onclick: () => go('nouveau-client') }, t('+ Nouveau client')) : null)]));
  }

  const searchIn = h('input', {
    id: 'recherche', type: 'search', placeholder: t('Nom ou numéro de téléphone'), value: query,
    'aria-label': t('Chercher un client par nom ou numéro de téléphone'), autocomplete: 'off', enterkeyhint: 'search',
    oninput: (e) => { query = e.target.value; fill(); }
  });

  const tabs = [['all', t('Tous')], ['solde', t('Soldé')], ['partiel', t('Partiel')], ['impaye', t('Non payé')]];
  const btns = {};
  const seg = h('div', { class: 'seg glass', role: 'group', 'aria-label': t('Filtrer les clients') }, tabs.map((tb) => {
    const b = h('button', {
      type: 'button', 'aria-pressed': filter === tb[0] ? 'true' : 'false',
      onclick: () => {
        filter = tb[0];
        Object.keys(btns).forEach((k) => btns[k].setAttribute('aria-pressed', k === filter ? 'true' : 'false'));
        fill();
      }
    }, h('span', { class: 'n' }, String(counts[tb[0]])), h('span', { class: 'l' }, tb[1]));
    btns[tb[0]] = b;
    return b;
  }));

  fill();
  return [
    subbar(t('Clients'), 'accueil', roundButton(t('Nouveau client'), 'plus', () => go('nouveau-client'))),
    storageWarning(),
    h('label', { class: 'search', for: 'recherche' }, icon('search'), searchIn),
    seg,
    listBox
  ];
}

function renderEdit({ params }) {
  const c = getData().clients.find((x) => x.id === params.id);
  if (!c) { go('clients'); return []; }
  const nom = h('input', { id: 'nom', type: 'text', autocomplete: 'off', value: c.nom, placeholder: t('Ex. Mariama Camara') });
  const tel = h('input', { id: 'tel', type: 'tel', inputmode: 'tel', autocomplete: 'off', value: c.tel, placeholder: t('Ex. 620 12 34 56') });
  const quartier = h('input', { id: 'quartier', type: 'text', autocomplete: 'off', value: c.quartier, placeholder: t('Ex. Ratoma') });
  const err = h('p', { class: 'err', role: 'alert' });
  const dupBox = h('div');
  const form = h('form', {
    class: 'glass panel', novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      if (!nom.value.trim()) { err.textContent = t('Écris le nom complet du client.'); nom.focus(); return; }
      const dup = findByTel(getData().clients, tel.value, c.id);
      if (dup) {
        dupBox.replaceChildren(dupClientBox(dup, () => go('client/' + dup.id), () => { dupBox.replaceChildren(); tel.focus(); tel.select(); }, t('Ouvrir ce client')));
        dupBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      c.nom = nom.value.trim(); c.tel = tel.value.trim(); c.quartier = quartier.value.trim();
      save(); go('client/' + c.id); toast(t('Client modifié'));
    }
  },
  field('nom', t('Nom complet'), nom), field('tel', t('Numéro de téléphone'), tel), dupBox, field('quartier', t('Nom du quartier'), quartier), err,
  h('div', { class: 'formactions' },
    h('button', { type: 'submit', class: 'btn' }, t('Enregistrer')),
    h('button', { type: 'button', class: 'btn ghost', onclick: () => go('client/' + c.id) }, t('Annuler'))));
  setTimeout(() => nom.focus(), 50);
  return [subbar(t('Modifier le client'), 'client/' + c.id), form];
}

export default {
  id: 'clients',
  routes: [
    { path: 'clients', tab: 'clients', render: renderList },
    { path: 'client/:id/modifier', tab: 'clients', render: renderEdit }
  ]
};
