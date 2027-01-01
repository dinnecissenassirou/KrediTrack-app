// KrediTrack : ajouter un client ou une dette, en 3 tableaux.
//   1. Le client (nom complet, téléphone, quartier) ou un client déjà enregistré
//   2. Les marchandises et leurs prix
//   3. La somme payée (s'il y en a une) et la date d'échéance

import { h, avatarEl } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { go, refresh } from '../core/router.js';
import { t } from '../core/i18n.js';
import { getData, save } from '../core/store.js';
import { balance, findByTel } from '../core/domain.js';
import { canAddClient, PLAN, isReadOnly } from '../core/plan.js';
import { uid, today, money, num, group, digitsOf } from '../core/utils.js';
import { toast, moneyInput, field, subbar, emptyBox, dupClientBox } from '../ui/components.js';
import { setActive } from '../ui/nav.js';

let wiz = null;
let rowSeq = 0;

function findClient(id) { return getData().clients.find((c) => c.id === id); }

function start(preId, forceNew) {
  const data = getData();
  const pre = preId && findClient(preId) ? preId : '';
  wiz = {
    forceNew: !!forceNew,
    step: 1,
    mode: forceNew ? 'new' : ((pre || data.clients.length) ? 'existing' : 'new'),
    clientId: pre,
    nom: '', tel: '', quartier: '',
    date: today(),
    items: [{ label: '', price: '' }],
    paid: '', due: '',
    from: pre ? 'client/' + pre : (forceNew ? 'clients' : 'accueil')
  };
}

function goStep(n) { wiz.step = n; refresh(); window.scrollTo(0, 0); }

function build() {
  const w = wiz;
  setActive(w.forceNew ? 'clients' : 'ajouter');
  const steps = [{ n: 1, l: t('Client') }, { n: 2, l: t('Articles') }, { n: 3, l: t('Paiement') }];
  const stepper = h('div', { class: 'stepper glass', role: 'group', 'aria-label': t('Étapes de l’enregistrement') }, steps.map((s) =>
    h('button', {
      type: 'button', class: s.n < w.step ? 'done' : '', 'aria-current': s.n === w.step ? 'step' : false, disabled: s.n > w.step,
      onclick: () => { if (s.n < w.step) goStep(s.n); }
    }, h('span', { class: 'sn' }, s.n < w.step ? icon('check') : String(s.n)), h('span', { class: 'sl' }, s.l))));
  const panel = w.step === 1 ? stepClient() : w.step === 2 ? stepItems() : stepPay();
  return [subbar(w.forceNew ? t('Nouveau client') : t('Ajouter une dette'), w.from), stepper, panel];
}

/* ----- tableau 1 : le client ----- */
function stepClient() {
  const w = wiz;
  const data = getData();
  const err = h('p', { class: 'err', role: 'alert' });
  const content = [];
  const dupBox = h('div');
  let firstInput;
  let dupFound = null;
  /** Montre le client qui a déjà ce numéro, avec deux choix : continuer avec lui ou changer le numéro. */
  function showDup() {
    dupFound = findByTel(data.clients, w.tel);
    if (!dupFound) { dupBox.replaceChildren(); return; }
    const dup = dupFound;
    dupBox.replaceChildren(dupClientBox(dup,
      () => { w.mode = 'existing'; w.clientId = dup.id; w.nom = ''; w.tel = ''; w.quartier = ''; goStep(2); },
      () => { w.tel = ''; const el = document.getElementById('w-tel'); if (el) { el.value = ''; el.focus(); } showDup(); }));
  }

  if (!w.forceNew && data.clients.length) {
    content.push(h('div', { class: 'seg two glass', role: 'group', 'aria-label': t('Type de client') },
      h('button', { type: 'button', 'aria-pressed': w.mode === 'new' ? 'true' : 'false', onclick: () => { w.mode = 'new'; refresh(); } }, t('Nouveau client')),
      h('button', { type: 'button', 'aria-pressed': w.mode === 'existing' ? 'true' : 'false', onclick: () => { w.mode = 'existing'; refresh(); } }, t('Client existant'))));
  }

  if (w.mode === 'existing') {
    const sel = h('select', { id: 'client-select', onchange: (e) => { w.clientId = e.target.value; refresh(); } },
      h('option', { value: '' }, t('Choisis un client')),
      data.clients.slice().sort((a, b) => a.nom.localeCompare(b.nom)).map((c) =>
        h('option', { value: c.id }, c.nom + (c.quartier ? ' (' + c.quartier + ')' : ''))));
    sel.value = w.clientId;
    content.push(field('client-select', t('Client'), sel));
    const cc = findClient(w.clientId);
    if (cc) {
      content.push(h('div', { class: 'recap' }, avatarEl(cc.nom),
        h('div', { class: 'rinfo' }, h('strong', {}, cc.nom),
          h('span', {}, [cc.tel, cc.quartier].filter(Boolean).join(' · ') || t('Pas de coordonnées')),
          h('span', {}, t('Reste à payer : {reste}', { reste: money(Math.max(balance(cc), 0)) })))));
    }
    firstInput = sel;
  } else {
    const nom = h('input', { id: 'w-nom', type: 'text', autocomplete: 'off', placeholder: t('Ex. Mariama Camara'), value: w.nom, oninput: (e) => { w.nom = e.target.value; } });
    const tel = h('input', { id: 'w-tel', type: 'tel', inputmode: 'tel', autocomplete: 'off', placeholder: t('Ex. 620 12 34 56'), value: w.tel, oninput: (e) => { w.tel = e.target.value; showDup(); } });
    const quartier = h('input', { id: 'w-quartier', type: 'text', autocomplete: 'off', placeholder: t('Ex. Ratoma'), value: w.quartier, oninput: (e) => { w.quartier = e.target.value; } });
    content.push(field('w-nom', t('Nom complet'), nom), field('w-tel', t('Numéro de téléphone'), tel), dupBox, field('w-quartier', t('Nom du quartier'), quartier));
    firstInput = nom;
    showDup();
  }

  function next() {
    err.textContent = '';
    if (w.mode === 'existing') {
      if (!findClient(w.clientId)) { err.textContent = t('Choisis un client dans la liste.'); firstInput.focus(); return; }
    } else {
      if (!canAddClient(data)) { err.textContent = t('Tu as atteint {n} clients, la limite de ton plan. Passe à l’abonnement pour en ajouter.', { n: PLAN.maxClients }); return; }
      if (!w.nom.trim()) { err.textContent = t('Écris le nom complet du client.'); firstInput.focus(); return; }
      showDup();
      if (dupFound) { dupBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    }
    goStep(2);
  }

  return h('section', { class: 'glass panel' },
    h('div', { class: 'ptitle' }, h('h2', {}, t('Informations du client')),
      h('p', {}, w.mode === 'existing' ? t('Choisis le client qui prend la marchandise.') : t('Nom, numéro de téléphone et quartier.'))),
    content, err,
    h('div', { class: 'formactions' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => { wiz = null; go(w.from); } }, t('Annuler')),
      h('button', { type: 'button', class: 'btn', onclick: next }, t('Suivant'))));
}

/* ----- tableau 2 : marchandises et prix ----- */
function stepItems() {
  const w = wiz;
  const err = h('p', { class: 'err', role: 'alert' });
  const totalEl = h('strong', { class: 'num' }, '');
  const sum = () => w.items.reduce((s, i) => s + num(i.price), 0);
  const upd = () => { totalEl.textContent = money(sum()); };
  const box = h('div', { class: 'items' });

  function buildRow(it) {
    const n = ++rowSeq;
    let row;
    const label = h('input', {
      id: 'art-' + n, type: 'text', autocomplete: 'off', placeholder: t('Marchandise (ex. riz 50 kg)'), 'aria-label': t('Nom de la marchandise'), value: it.label,
      oninput: (e) => { it.label = e.target.value; }
    });
    const price = h('input', {
      id: 'prix-' + n, type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: t('Prix'), 'aria-label': t('Prix'), value: it.price,
      oninput: (e) => { e.target.value = group(e.target.value); it.price = e.target.value; upd(); }
    });
    const remove = h('button', {
      type: 'button', class: 'icon', 'aria-label': t('Retirer cette marchandise'),
      onclick: () => { if (w.items.length > 1) { w.items.splice(w.items.indexOf(it), 1); row.remove(); upd(); } }
    }, icon('x'));
    row = h('div', { class: 'itemrow' }, label, price, remove);
    box.append(row);
    return label;
  }
  w.items.forEach(buildRow);
  upd();

  function next() {
    err.textContent = '';
    const filled = w.items.filter((i) => i.label.trim() || num(i.price) > 0);
    if (!filled.length) { err.textContent = t('Ajoute au moins une marchandise avec son prix.'); return; }
    if (filled.some((i) => num(i.price) <= 0)) { err.textContent = t('Chaque marchandise doit avoir un prix.'); return; }
    goStep(3);
  }

  return h('section', { class: 'glass panel' },
    h('div', { class: 'ptitle' }, h('h2', {}, t('Marchandises et prix')), h('p', {}, t('Écris chaque marchandise prise à crédit, avec son prix.'))),
    box,
    h('button', { type: 'button', class: 'linkbtn', onclick: () => { w.items.push({ label: '', price: '' }); buildRow(w.items[w.items.length - 1]).focus(); } }, t('+ Ajouter une marchandise')),
    h('div', { class: 'totalbar' }, h('span', {}, t('Total')), totalEl),
    err,
    h('div', { class: 'formactions' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => goStep(1) }, t('Retour')),
      h('button', { type: 'button', class: 'btn', onclick: next }, t('Suivant'))));
}

/* ----- tableau 3 : paiement et échéance ----- */
function stepPay() {
  const w = wiz;
  const err = h('p', { class: 'err', role: 'alert' });
  const total = w.items.filter((i) => num(i.price) > 0).reduce((s, i) => s + num(i.price), 0);
  const cc = w.mode === 'existing' ? findClient(w.clientId) : null;
  const who = cc ? cc.nom : w.nom.trim();

  const dateIn = h('input', { id: 'ddate', type: 'date', value: w.date, oninput: (e) => { w.date = e.target.value; } });
  const paidEl = h('span', { class: 'v num pos' }, '');
  const restEl = h('span', { class: 'v num' }, '');
  let paidIn;
  let dueField;
  function update() {
    w.paid = paidIn.value;
    const p = num(paidIn.value);
    const r = total - p;
    paidEl.textContent = money(p);
    restEl.textContent = money(Math.max(r, 0));
    dueField.hidden = !(r > 0);
  }
  paidIn = moneyInput('paid', '0', update);
  paidIn.value = w.paid;
  const dueIn = h('input', { id: 'due', type: 'date', value: w.due, oninput: (e) => { w.due = e.target.value; } });
  dueField = h('div', { class: 'field', hidden: true }, h('label', { for: 'due' }, t('Date d’échéance')), dueIn,
    h('span', { class: 'hint' }, t('Le jour où le client doit payer le reste.')));
  update();

  function saveAll() {
    err.textContent = '';
    const data = getData();
    const paid = num(paidIn.value);
    if (paid > total) { err.textContent = t('La somme payée dépasse le total ({total}).', { total: money(total) }); return; }
    const rest = total - paid;
    if (!w.date) { err.textContent = t('Choisis le jour de la dette.'); dateIn.focus(); return; }
    if (rest > 0 && !w.due) { err.textContent = t('Écris la date d’échéance : le client doit encore {reste}.', { reste: money(rest) }); dueIn.focus(); return; }
    if (rest > 0 && w.due < w.date) { err.textContent = t('L’échéance doit être après le jour de la dette.'); dueIn.focus(); return; }
    let c;
    if (w.mode === 'existing') c = findClient(w.clientId);
    else { c = { id: uid(), nom: w.nom.trim(), tel: w.tel.trim(), quartier: w.quartier.trim(), debts: [] }; data.clients.push(c); }
    if (!c) { err.textContent = t('Client introuvable. Reviens à l’étape 1.'); return; }
    c.debts.push({
      id: uid(), date: w.date,
      items: w.items.filter((i) => num(i.price) > 0).map((i) => ({ label: i.label.trim() || t('Marchandise'), price: num(i.price) })),
      payments: paid > 0 ? [{ date: w.date, amount: paid }] : [],
      due: rest > 0 ? w.due : null
    });
    save();
    const id = c.id;
    const msg = w.forceNew ? t('Client enregistré') : t('Dette enregistrée');
    wiz = null;
    go('client/' + id);
    toast(msg);
  }

  return h('section', { class: 'glass panel' },
    h('div', { class: 'ptitle' }, h('h2', {}, t('Paiement et échéance')), h('p', {}, t('Écris la somme déjà payée, s’il y en a une.'))),
    h('div', { class: 'recap' }, avatarEl(who || '?'), h('div', { class: 'rinfo' }, h('strong', {}, who || t('Client')), h('span', {}, t('Total de la dette : {total}', { total: money(total) })))),
    field('ddate', t('Jour de la dette'), dateIn),
    field('paid', t('Somme payée (laisse vide si rien n’a été payé)'), paidIn),
    h('div', { class: 'quick' }, h('button', { type: 'button', class: 'btn ghost small', onclick: () => { paidIn.value = group(total); update(); } }, t('Tout est payé'))),
    dueField,
    h('ul', { class: 'leaders' },
      h('li', {}, h('span', { class: 't' }, t('Total')), h('span', { class: 'dots', 'aria-hidden': 'true' }), h('span', { class: 'v num' }, money(total))),
      h('li', {}, h('span', { class: 't' }, t('Payé')), h('span', { class: 'dots', 'aria-hidden': 'true' }), paidEl),
      h('li', { class: 'final' }, h('span', { class: 't' }, t('Reste à payer')), h('span', { class: 'dots', 'aria-hidden': 'true' }), restEl)),
    err,
    h('div', { class: 'formactions' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => goStep(2) }, t('Retour')),
      h('button', { type: 'button', class: 'btn', onclick: saveAll }, t('Enregistrer'))));
}

function view(preId, forceNew, fresh) {
  if (isReadOnly()) {
    return [subbar(t('Ajouter une dette'), 'accueil'), emptyBox(h('p', {}, t('Ton abonnement a expiré. Ton cahier reste lisible, mais tu ne peux plus ajouter de client, de dette ni de paiement.')),
      h('button', { type: 'button', class: 'btn', onclick: () => go('profil') }, t('Voir mon abonnement')))];
  }
  if (fresh || !wiz) start(preId, forceNew);
  return build();
}

export default {
  id: 'wizard',
  routes: [
    { path: 'ajouter', tab: 'ajouter', render: ({ fresh }) => view('', false, fresh) },
    { path: 'ajouter/:id', tab: 'ajouter', render: ({ params, fresh }) => view(params.id, false, fresh) },
    { path: 'nouveau-client', tab: 'clients', render: ({ fresh }) => view('', true, fresh) }
  ]
};
