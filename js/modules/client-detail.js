// KrediTrack : fiche d'un client.
// Ordre : nom, téléphone, quartier, ajouter une dette, ajouter un paiement,
// puis pour chaque dette : jour de la dette, échéance, ce qu'il a payé et ce qui reste,
// les produits avec leurs prix, et l'historique des paiements.
// On peut corriger une dette ou un paiement, envoyer un reçu, appeler ou rappeler le client.

import { h, avatarEl } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { go, refresh } from '../core/router.js';
import { t } from '../core/i18n.js';
import { getData, save, trashClient, trashDebt } from '../core/store.js';
import { debtTotal, debtPaid, debtRest, debtStatus, clientTotals, statusOf, isLate, openDebts, applyPayment } from '../core/domain.js';
import { money, num, group, fmtDate, dayDiff, relDays, lateText, firstName, today } from '../core/utils.js';
import { call } from '../core/native.js';
import { clientNumber, reminderText, receiptText } from '../core/contact.js';
import { toast, copyText, twoStep, moreMenu, moneyInput, field, subbar, statusChip, leader } from '../ui/components.js';
import { sendSheet } from '../ui/send.js';
import { isReadOnly } from '../core/plan.js';

let editDebtId = null;          // dette en cours de correction
let editPay = null;             // { debtId, idx } paiement en cours de correction
let rowSeq = 0;

/* ----- correction d'une dette ----- */
function debtEditor(c, d) {
  const items = d.items.map((i) => ({ label: i.label, price: group(i.price) }));
  const err = h('p', { class: 'err', role: 'alert' });
  const dateIn = h('input', { id: 'e-date', type: 'date', value: d.date });
  const dueIn = h('input', { id: 'e-due', type: 'date', value: d.due || '' });
  const totalEl = h('strong', { class: 'num' }, '');
  const box = h('div', { class: 'items' });
  const sum = () => items.reduce((s, i) => s + num(i.price), 0);
  const upd = () => { totalEl.textContent = money(sum()); };

  function buildRow(it) {
    const n = ++rowSeq;
    let row;
    const label = h('input', { id: 'ea-' + n, type: 'text', autocomplete: 'off', placeholder: t('Marchandise (ex. riz 50 kg)'), 'aria-label': t('Nom de la marchandise'), value: it.label, oninput: (e) => { it.label = e.target.value; } });
    const price = h('input', { id: 'ep-' + n, type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: t('Prix'), 'aria-label': t('Prix'), value: it.price, oninput: (e) => { e.target.value = group(e.target.value); it.price = e.target.value; upd(); } });
    const remove = h('button', { type: 'button', class: 'icon', 'aria-label': t('Retirer cette marchandise'), onclick: () => { if (items.length > 1) { items.splice(items.indexOf(it), 1); row.remove(); upd(); } } }, icon('x'));
    row = h('div', { class: 'itemrow' }, label, price, remove);
    box.append(row);
    return label;
  }
  items.forEach(buildRow);
  upd();

  function saveEdit() {
    err.textContent = '';
    const filled = items.filter((i) => i.label.trim() || num(i.price) > 0);
    if (!filled.length || filled.some((i) => num(i.price) <= 0)) { err.textContent = t('Chaque marchandise doit avoir un prix.'); return; }
    const total = filled.reduce((s, i) => s + num(i.price), 0);
    const paid = debtPaid(d);
    if (!dateIn.value) { err.textContent = t('Choisis le jour de la dette.'); return; }
    if (total < paid) { err.textContent = t('Le total ne peut pas être plus petit que la somme déjà payée ({paye}).', { paye: money(paid) }); return; }
    if (total > paid && !dueIn.value) { err.textContent = t('Écris la date d’échéance : le client doit encore {reste}.', { reste: money(total - paid) }); dueIn.focus(); return; }
    if (total > paid && dueIn.value < dateIn.value) { err.textContent = t('L’échéance doit être après le jour de la dette.'); return; }
    d.date = dateIn.value;
    d.items = filled.map((i) => ({ label: i.label.trim() || t('Marchandise'), price: num(i.price) }));
    d.due = total > paid ? dueIn.value : null;
    save(); editDebtId = null; toast(t('Dette corrigée')); refresh();
  }

  return h('article', { class: 'debt glass' },
    h('div', { class: 'dhead' }, h('h3', {}, t('Corriger la dette'))),
    field('e-date', t('Jour de la dette'), dateIn),
    field('e-due', t('Date d’échéance'), dueIn),
    h('div', {}, h('div', { class: 'subtitle' }, t('Produits et prix')), box),
    h('button', { type: 'button', class: 'linkbtn', onclick: () => { const it = { label: '', price: '' }; items.push(it); buildRow(it).focus(); } }, t('+ Ajouter une marchandise')),
    h('div', { class: 'totalbar' }, h('span', {}, t('Total')), totalEl),
    err,
    h('div', { class: 'formactions' },
      h('button', { type: 'button', class: 'btn', onclick: saveEdit }, t('Enregistrer')),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => { editDebtId = null; refresh(); } }, t('Annuler'))));
}

/* ----- correction d'un paiement ----- */
function payEditor(c, d, idx) {
  const p = d.payments[idx];
  const amt = moneyInput('ep-amount', t('Montant reçu'));
  amt.value = group(p.amount);
  const dateIn = h('input', { id: 'ep-date', type: 'date', value: p.date });
  const err = h('p', { class: 'err', role: 'alert' });
  return h('div', { class: 'pay-edit' },
    field('ep-amount', t('Somme payée'), amt),
    field('ep-date', t('Date du paiement'), dateIn),
    err,
    h('div', { class: 'formactions' },
      h('button', { type: 'button', class: 'btn small', onclick: () => {
        const a = num(amt.value);
        if (a <= 0) { err.textContent = t('Écris la somme payée par le client.'); return; }
        if (!dateIn.value) { err.textContent = t('Choisis la date du paiement.'); return; }
        const others = debtPaid(d) - p.amount;
        if (others + a > debtTotal(d)) { err.textContent = t('Ce montant dépasse le reste à payer ({reste}).', { reste: money(debtTotal(d) - others) }); return; }
        p.amount = a; p.date = dateIn.value;
        if (debtRest(d) <= 0) d.due = null;
        else if (!d.due) d.due = today();
        save(); editPay = null; toast(t('Paiement corrigé')); refresh();
      } }, t('Enregistrer')),
      h('button', { type: 'button', class: 'btn ghost small', onclick: () => { editPay = null; refresh(); } }, t('Annuler')),
      twoStep(t('Supprimer'), t('Confirmer'), () => {
        d.payments.splice(idx, 1);
        if (debtRest(d) > 0 && !d.due) d.due = today();
        save(); editPay = null; toast(t('Paiement supprimé')); refresh();
      })));
}

/* ----- une dette ----- */
function debtCard(c, d) {
  if (editDebtId === d.id) return debtEditor(c, d);
  const total = debtTotal(d);
  const paid = debtPaid(d);
  const rest = total - paid;
  const st = debtStatus(d);
  const diff = d.due && rest > 0 ? dayDiff(d.due) : null;
  const overdue = diff !== null && diff < 0;
  const fn = firstName(c.nom);

  let quote;
  if (rest <= 0) quote = t('{nom} a tout payé : {total}.', { nom: fn, total: money(total) });
  else if (paid <= 0) quote = t('{nom} n’a encore rien payé sur {total}. Il reste {reste} à payer.', { nom: fn, total: money(total), reste: money(rest) });
  else quote = t('{nom} a payé {paye} sur {total}. Il reste {reste} à payer.', { nom: fn, paye: money(paid), total: money(total), reste: money(rest) });

  const fill = h('i');
  fill.style.width = (total > 0 ? Math.min(100, (paid / total) * 100) : 0) + '%';

  let dueTile;
  if (rest <= 0) dueTile = h('div', { class: 'dtile' }, h('span', { class: 'subtitle' }, t('Jour d’échéance')), h('strong', {}, '—'), h('span', { class: 'rel' }, t('Dette soldée')));
  else if (d.due) dueTile = h('div', { class: 'dtile' + (overdue ? ' late' : '') }, h('span', { class: 'subtitle' }, t('Jour d’échéance')), h('strong', {}, fmtDate(d.due)), h('span', { class: 'rel' }, overdue ? lateText(diff) : relDays(d.due)));
  else dueTile = h('div', { class: 'dtile' }, h('span', { class: 'subtitle' }, t('Jour d’échéance')), h('strong', {}, t('Non fixé')), h('span', { class: 'rel' }, ' '));

  const pays = d.payments.map((p, idx) => ({ p, idx })).sort((a, b) => (a.p.date < b.p.date ? 1 : a.p.date > b.p.date ? -1 : 0));
  return h('article', { class: 'debt glass st-' + st },
    h('div', { class: 'dhead' }, h('h3', {}, t('Dette du {date}', { date: fmtDate(d.date) })),
      h('div', { class: 'dright' }, statusChip(st),
        isReadOnly() ? null : moreMenu(t('Dette du {date}', { date: fmtDate(d.date) }), [
          { label: t('Corriger la dette'), icon: 'edit', action: () => { editDebtId = d.id; refresh(); } },
          { label: t('Supprimer cette dette'), confirm: t('Confirmer la suppression'), icon: 'trash', danger: true, action: () => { trashDebt(c.id, d.id); toast(t('Dette déplacée dans la corbeille')); refresh(); } }
        ]))),
    h('div', { class: 'dates' },
      h('div', { class: 'dtile' }, h('span', { class: 'subtitle' }, t('Jour de la dette')), h('strong', {}, fmtDate(d.date)), h('span', { class: 'rel' }, relDays(d.date))),
      dueTile),
    h('blockquote', { class: 'quote' },
      h('p', {}, '« ' + quote + ' »'),
      h('div', { class: 'pbar' }, fill),
      h('div', { class: 'paidrest' },
        h('div', {}, h('span', { class: 'subtitle' }, t('Payé')), h('strong', { class: 'pos' }, money(paid))),
        h('div', { class: 'rt' }, h('span', { class: 'subtitle' }, t('Reste')), h('strong', { class: rest > 0 ? (overdue ? 'neg' : '') : 'pos' }, money(Math.max(rest, 0)))))),
    h('div', {},
      h('div', { class: 'subtitle' }, t('Produits et prix')),
      h('ul', { class: 'leaders' }, d.items.map((i) => leader(i.label, money(i.price))), leader(t('Total'), money(total), 'final'))),
    h('div', {},
      h('div', { class: 'subtitle', style: 'margin-bottom:8px' }, t('Historique des paiements')),
      pays.length ? h('ul', { class: 'hist' }, pays.map(({ p, idx }) => {
        const editing = editPay && editPay.debtId === d.id && editPay.idx === idx;
        return h('li', { class: editing ? 'editing' : '' },
          h('span', { class: 'glyph in', 'aria-hidden': 'true' }, '+'), h('span', { class: 'when' }, fmtDate(p.date)), h('span', { class: 'amt pos' }, '+ ' + money(p.amount)),
          h('button', { type: 'button', class: 'rbtn editbtn', 'aria-label': t('Envoyer le reçu'), onclick: () => sendSheet(c, t('Reçu de paiement'), receiptText(c, p)) }, icon('share')),
          isReadOnly() ? null : h('button', { type: 'button', class: 'rbtn editbtn', 'aria-label': t('Corriger ce paiement'), onclick: () => { editPay = editing ? null : { debtId: d.id, idx }; refresh(); } }, icon('edit')),
          editing ? payEditor(c, d, idx) : null);
      }))
        : h('p', { class: 'muted small' }, t('Aucun paiement pour cette dette.'))),
    null);
}

function render({ params, fresh }) {
  if (fresh) { editDebtId = null; editPay = null; }
  const data = getData();
  const c = data.clients.find((x) => x.id === params.id);
  if (!c) { go('clients'); return []; }
  const cs = clientTotals(c);
  const debts = c.debts.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const payBox = h('div');

  function openPay() {
    const open = openDebts(c);
    if (!open.length) { toast(t('Aucune dette à payer')); return; }
    const amt = moneyInput('pay-amount', t('Montant reçu'));
    const sel = open.length > 1 ? h('select', { id: 'pay-debt' },
      h('option', { value: '' }, t('Les plus anciennes d’abord')),
      open.map((d) => h('option', { value: d.id }, t('Dette du {date} · reste {reste}', { date: fmtDate(d.date), reste: money(debtRest(d)) })))) : null;
    const err = h('p', { class: 'err', role: 'alert' });
    const maxPay = () => {
      if (sel && sel.value) { const d = c.debts.find((x) => x.id === sel.value); return d ? debtRest(d) : 0; }
      return cs.rest;
    };
    payBox.replaceChildren(h('form', {
      class: 'glass pay', novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const a = num(amt.value);
        const mx = maxPay();
        if (a <= 0) { err.textContent = t('Écris la somme payée par le client.'); amt.focus(); return; }
        if (a > mx) { err.textContent = t('Ce montant dépasse le reste à payer ({reste}).', { reste: money(mx) }); return; }
        applyPayment(c, a, sel ? sel.value : (open[0] ? open[0].id : ''));
        save(); toast(t('Paiement enregistré')); refresh();
        sendSheet(c, t('Envoyer le reçu ?'), receiptText(c, { amount: a, date: today() }));
      }
    },
    h('h3', {}, t('Ajouter un paiement')),
    field('pay-amount', t('Somme payée'), amt),
    sel ? field('pay-debt', t('Pour quelle dette ?'), sel) : null,
    h('div', { class: 'quick' }, h('button', { type: 'button', class: 'btn ghost small', onclick: () => { amt.value = group(maxPay()); } }, t('Tout payer'))),
    err,
    h('div', { class: 'formactions' },
      h('button', { type: 'submit', class: 'btn' }, t('Enregistrer le paiement')),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => payBox.replaceChildren() }, t('Annuler')))));
    amt.focus();
  }

  const hasRest = cs.rest > 0;
  return [
    subbar(t('Fiche client'), 'clients'),
    h('section', { class: 'profile glass' },
      h('div', { class: 'phead' }, avatarEl(c.nom, true),
        h('div', { class: 'pinfo' },
          h('h2', {}, c.nom, c.example ? h('span', { class: 'chip example' }, h('i'), t('Exemple')) : null),
          h('div', { class: 'line' }, icon('phone'), c.tel ? h('span', { class: 'tel' }, c.tel) : h('span', {}, t('Pas de numéro')),
            c.tel ? h('button', { type: 'button', class: 'copybtn', onclick: () => copyText(c.tel, t('Numéro copié')) }, icon('copy'), t('Copier')) : null),
          h('div', { class: 'line' }, icon('pin'), h('span', {}, c.quartier || t('Quartier non renseigné')))),
        isReadOnly() ? null : moreMenu(c.nom, [
          { label: t('Modifier le client'), icon: 'edit', action: () => go('client/' + c.id + '/modifier') },
          { label: t('Supprimer le client'), confirm: t('Confirmer la suppression'), icon: 'trash', danger: true, action: () => { trashClient(c.id); go('clients'); toast(t('Client déplacé dans la corbeille')); } }
        ])),
      h('div', { class: 'resttot' },
        h('span', { class: 'label' }, t('Reste à payer')),
        h('span', { class: 'big' + (isLate(c) ? ' neg' : '') }, money(Math.max(cs.rest, 0))),
        h('div', {}, statusChip(statusOf(c)))),
      (c.tel || hasRest) ? h('div', { class: 'rowactions' },
        c.tel ? h('button', { type: 'button', class: 'btn ghost small', onclick: () => call(clientNumber(c)) }, icon('phone'), t('Appeler')) : null,
        hasRest ? h('button', { type: 'button', class: 'btn ghost small', onclick: () => sendSheet(c, t('Rappel pour {nom}', { nom: c.nom }), reminderText(c)) }, icon('chat'), t('Rappeler')) : null) : null),
    isReadOnly() ? h('div', { class: 'notice bad' }, h('span', {}, t('Ton abonnement a expiré : le cahier est en lecture seule.')),
      h('button', { type: 'button', class: 'btn ghost small', onclick: () => go('profil') }, t('Voir mon abonnement'))) : h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn wide', onclick: () => go('ajouter/' + c.id) }, icon('plus'), t('Ajouter une dette')),
      h('button', { type: 'button', class: 'btn ghost wide', onclick: openPay }, icon('wallet'), t('Ajouter un paiement'))),
    payBox,
    debts.length ? h('div', { class: 'stack' }, debts.map((d) => debtCard(c, d))) : h('div', { class: 'glass empty' }, h('p', {}, t('Aucune dette pour ce client.')))
  ];
}

export default {
  id: 'client-detail',
  routes: [{ path: 'client/:id', tab: 'clients', render }]
};
