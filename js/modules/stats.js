// KrediTrack : statistiques (recouvrement, graphique des 6 derniers mois, clients par état, plus gros débiteurs).

import { h, avatarEl, ring } from '../core/dom.js';
import { go } from '../core/router.js';
import { t } from '../core/i18n.js';
import { getData } from '../core/store.js';
import { totals, statusCounts, balance, monthSeries } from '../core/domain.js';
import { money, short } from '../core/utils.js';
import { subbar, emptyBox } from '../ui/components.js';

let chartKind = 'debt';
let chartSel = 5;

function render() {
  const data = getData();
  if (!data.clients.some((c) => c.debts.length > 0)) {
    return [subbar(t('Statistiques'), 'accueil'),
      emptyBox(h('p', {}, t('Les statistiques apparaissent dès que tu as enregistré une dette.')),
        h('button', { type: 'button', class: 'btn', onclick: () => go('ajouter') }, t('+ Ajouter une dette')))];
  }
  const tt = totals(data);
  const counts = statusCounts(data);
  const months = monthSeries(data, 6);
  const nDebts = data.clients.reduce((s, c) => s + c.debts.length, 0);
  const cTotal = counts.solde + counts.partiel + counts.impaye;
  const seg = (cls, n) => {
    const s = h('span', { class: cls });
    s.style.width = (cTotal ? (n / cTotal) * 100 : 0) + '%';
    if (n === 0) s.style.display = 'none';
    return s;
  };

  /* graphique : on touche une barre pour voir son mois */
  const chartBox = h('section', { class: 'glass panel static' });
  let first = true;
  function draw() {
    const key = chartKind;
    const vals = months.map((m) => m[key]);
    const max = Math.max(...vals, 1);
    const sum = vals.reduce((a, b) => a + b, 0);
    const sel = months[chartSel];
    const toggle = h('div', { class: 'pilltabs glass', role: 'group', 'aria-label': t('Choisir ce que montre le graphique') },
      [['debt', t('Dettes ajoutées')], ['paid', t('Encaissé')]].map((o) =>
        h('button', { type: 'button', 'aria-pressed': key === o[0] ? 'true' : 'false', onclick: () => { chartKind = o[0]; draw(); } }, o[1])));
    const cols = months.map((m, idx) => {
      const v = m[key];
      const fill = h('i');
      fill.style.height = (v > 0 ? Math.max(8, (v / max) * 100) : 0) + '%';
      return h('button', {
        type: 'button', class: 'mcol' + (idx === chartSel ? ' on' : ''), 'aria-pressed': idx === chartSel ? 'true' : 'false',
        'aria-label': m.long + ' : ' + money(v), onclick: () => { chartSel = idx; draw(); }
      }, h('span', { class: 'mv' }, v > 0 ? short(v) : '–'), h('span', { class: 'mtrack' }, fill), h('span', { class: 'ml' }, m.label));
    });
    chartBox.classList.toggle('static', !first);
    first = false;
    chartBox.replaceChildren(
      toggle,
      h('div', { class: 'chead' },
        h('span', { class: 'label' }, key === 'debt' ? t('Dettes ajoutées sur 6 mois') : t('Encaissé sur 6 mois')),
        h('strong', {}, money(sum)),
        h('span', { class: 'muted small' }, sel.long + ' : ' + money(sel[key]))),
      h('div', { class: 'mcols' }, cols));
  }
  draw();

  const top = data.clients.filter((c) => balance(c) > 0).sort((a, b) => balance(b) - balance(a)).slice(0, 5);
  const topMax = top.length ? balance(top[0]) : 1;

  return [
    subbar(t('Statistiques'), 'accueil'),
    h('section', { class: 'glass recovery' },
      ring(tt.rate, 118, 12, 'lg', [h('span', { class: 'rc' }, Math.round(tt.rate) + '%'), h('span', { class: 'rcap' }, t('récupéré'))]),
      h('dl', {},
        h('dt', {}, t('Total prêté')), h('dd', {}, money(tt.lent)),
        h('dt', {}, t('Encaissé')), h('dd', { class: 'pos' }, money(tt.paid)),
        h('dt', {}, t('Reste à encaisser')), h('dd', {}, money(tt.lent - tt.paid)))),
    h('div', { class: 'tiles' },
      h('div', { class: 'tile glass' }, h('strong', {}, String(data.clients.length)), h('span', {}, t('Clients'))),
      h('div', { class: 'tile glass' }, h('strong', {}, String(nDebts)), h('span', {}, t('Dettes'))),
      h('div', { class: 'tile glass' }, h('strong', { class: counts.impaye ? 'neg' : '' }, String(counts.impaye)), h('span', {}, t('Non payés')))),
    chartBox,
    h('section', { class: 'glass panel' },
      h('h3', {}, t('Tes clients')),
      h('div', { class: 'split', role: 'img', 'aria-label': t('{a} soldés, {b} partiels, {c} non payés', { a: counts.solde, b: counts.partiel, c: counts.impaye }) },
        seg('seg-ok', counts.solde), seg('seg-part', counts.partiel), seg('seg-bad', counts.impaye)),
      h('div', { class: 'legend' },
        h('span', {}, h('i', { class: 'seg-ok' }), t('Soldés : {n}', { n: counts.solde })),
        h('span', {}, h('i', { class: 'seg-part' }), t('Partiels : {n}', { n: counts.partiel })),
        h('span', {}, h('i', { class: 'seg-bad' }), t('Non payés : {n}', { n: counts.impaye })))),
    top.length ? h('section', { class: 'glass panel' },
      h('h3', {}, t('Ceux qui doivent le plus')),
      h('ul', { class: 'toplist' }, top.map((c) => {
        const fill = h('i');
        fill.style.width = Math.max(3, (balance(c) / topMax) * 100) + '%';
        return h('li', {}, avatarEl(c.nom),
          h('div', { class: 'line1' }, h('span', {}, c.nom), h('span', { class: 'num' }, money(balance(c)))),
          h('div', { class: 'pbar' }, fill));
      }))) : null
  ];
}

export default {
  id: 'stats',
  routes: [{ path: 'stats', tab: 'stats', render }]
};
