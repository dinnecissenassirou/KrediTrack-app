// KrediTrack : éléments d'écran réutilisables (boutons à confirmer, champs, cartes client, fenêtre du bas, message).

import { h, avatarEl } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { go } from '../core/router.js';
import { t } from '../core/i18n.js';
import { group, money, dayDiff, fmtDate, lateText } from '../core/utils.js';
import { STATUS, clientTotals, statusOf, nextDue } from '../core/domain.js';
import { storageOk } from '../core/store.js';

/* ----- petit message en bas de l'écran ----- */
let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.replaceChildren(h('span', {}, msg));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.replaceChildren(), 2600);
}

/** Copie un texte. Si le téléphone refuse, un message le dit. */
export function copyText(txt, okMsg) {
  const fail = () => toast(t('Copie impossible : sélectionne le texte à la main'));
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast(okMsg), fail);
  else fail();
}

/** Bouton qui demande une deuxième pression pour confirmer (suppressions). */
export function twoStep(label, confirmLabel, action, cls) {
  let timer;
  const b = h('button', { type: 'button', class: cls || 'btn danger small' }, label);
  b.addEventListener('click', () => {
    if (b.dataset.armed) { clearTimeout(timer); delete b.dataset.armed; action(); return; }
    b.dataset.armed = '1';
    b.textContent = confirmLabel;
    b.classList.add('armed');
    timer = setTimeout(() => { delete b.dataset.armed; b.textContent = label; b.classList.remove('armed'); }, 4000);
  });
  return b;
}

/* ----- champs ----- */
/** Champ pour un montant : met des espaces automatiquement (450000 -> 450 000). */
export function moneyInput(id, placeholder, onchange) {
  return h('input', {
    id, type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder,
    oninput: (e) => { e.target.value = group(e.target.value); if (onchange) onchange(); }
  });
}
export function field(id, label, input, hint) {
  return h('div', { class: 'field' }, h('label', { for: id }, label), input, hint ? h('span', { class: 'hint' }, hint) : null);
}

/* ----- barre du haut d'un écran : retour, titre, bouton à droite ----- */
export function subbar(title, backPath, right) {
  return h('div', { class: 'subbar' },
    h('button', { type: 'button', class: 'rbtn', 'aria-label': t('Retour'), onclick: () => go(backPath) }, icon('back')),
    h('h1', {}, title),
    right || h('span'));
}
export function roundButton(label, iconName, onclick) {
  return h('button', { type: 'button', class: 'rbtn', 'aria-label': label, onclick }, icon(iconName));
}

export function sectionTitle(title, linkLabel, linkPath) {
  return h('div', { class: 'sectitle' }, h('h2', {}, title),
    linkLabel ? h('button', { type: 'button', class: 'linkbtn small', onclick: () => go(linkPath) }, linkLabel) : null);
}
export function emptyBox(...kids) { return h('div', { class: 'glass empty' }, ...kids); }

/** Avertit si le téléphone refuse d'enregistrer les données. */
export function storageWarning() {
  return storageOk() ? null : h('div', { class: 'notice bad', role: 'alert' }, t('Ce navigateur refuse d’enregistrer les données. Elles seront perdues à la fermeture de la page.'));
}

/* ----- état d'un client ----- */
export function statusChip(st) {
  const s = STATUS[st];
  return h('span', { class: 'chip ' + s.cls }, h('i'), t(s.label));
}

/** Ligne « Total / Payé / Reste » avec des points, comme dans un registre. */
export function leader(label, value, cls, valCls) {
  return h('li', { class: cls || '' }, h('span', { class: 't' }, label), h('span', { class: 'dots', 'aria-hidden': 'true' }), h('span', { class: 'v num ' + (valCls || '') }, value));
}

/** Carte d'un client (liste des clients, accueil). */
export function clientCard(c) {
  const st = statusOf(c);
  const cs = clientTotals(c);
  const due = nextDue(c);
  let dueNode;
  if (st === 'solde') dueNode = h('span', { class: 'due' }, t('Tout payé'));
  else if (st === 'none') dueNode = h('span', { class: 'due' }, t('Aucune dette'));
  else if (due) {
    const dd = dayDiff(due);
    dueNode = h('span', { class: 'due' + (dd < 0 ? ' late' : '') }, dd < 0 ? lateText(dd) : dd === 0 ? t('Échéance aujourd’hui') : t('Échéance le {date}', { date: fmtDate(due) }));
  } else dueNode = h('span', { class: 'due' }, t('Sans échéance'));
  const fill = h('i');
  fill.style.width = (cs.total > 0 ? (cs.paid / cs.total) * 100 : 0) + '%';
  return h('li', {}, h('button', { type: 'button', class: 'ccard glass st-' + st, onclick: () => go('client/' + c.id) },
    avatarEl(c.nom),
    h('span', { class: 'name' }, c.nom, c.example ? h('span', { class: 'chip example' }, h('i'), t('Exemple')) : null),
    h('span', { class: 'amount' }, money(Math.max(cs.rest, 0))),
    h('span', { class: 'sub' }, [c.tel, c.quartier].filter(Boolean).join(' · ') || t('Pas de numéro')),
    h('span', { class: 'chipcell' }, statusChip(st)),
    h('span', { class: 'foot' }, h('span', { class: 'pbar' }, fill), dueNode)));
}

/* ----- fenêtre qui monte du bas de l'écran ----- */
export function openSheet(title, ...content) {
  let el;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() {
    document.removeEventListener('keydown', onKey, true);
    if (el) el.remove();
    el = null;
  }
  el = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === el) close(); } },
    h('div', { class: 'sheet glass', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'sheet-head' }, h('h2', {}, title),
        h('button', { type: 'button', class: 'rbtn', 'aria-label': t('Fermer'), onclick: close }, icon('x'))),
      content));
  document.addEventListener('keydown', onKey, true);
  document.body.append(el);
  return { close };
}

/** Bouton « 3 points » qui ouvre un petit menu. items : [{ label, icon, action, confirm?, danger? }].
 *  Une action avec « confirm » demande une deuxième pression avant de s'exécuter (suppressions). */
export function moreMenu(title, items) {
  return h('button', {
    type: 'button', class: 'rbtn morebtn', 'aria-label': t('Plus d’options'), 'aria-haspopup': 'dialog',
    onclick: () => {
      let sheet;
      const rows = items.map((it) => {
        const run = () => { sheet.close(); it.action(); };
        if (it.confirm) return twoStep(it.label, it.confirm, run, 'menuitem' + (it.danger ? ' danger' : ''));
        const b = h('button', { type: 'button', class: 'menuitem' + (it.danger ? ' danger' : ''), onclick: run }, icon(it.icon), h('span', {}, it.label));
        return b;
      });
      sheet = openSheet(title, h('div', { class: 'menulist' }, rows));
    }
  }, icon('more'));
}

/** Avertit qu'un client a déjà ce numéro : le montre, puis propose de continuer avec lui ou de changer le numéro. */
export function dupClientBox(dup, onContinue, onChange, continueLabel) {
  const cs = clientTotals(dup);
  return h('div', { class: 'notice bad dupbox', role: 'alert' },
    h('strong', {}, t('Ce numéro est déjà dans ton cahier.')),
    h('div', { class: 'recap' }, avatarEl(dup.nom),
      h('div', { class: 'rinfo' }, h('strong', {}, dup.nom),
        h('span', {}, [dup.tel, dup.quartier].filter(Boolean).join(' · ')),
        h('span', {}, t('Reste à payer : {reste}', { reste: money(Math.max(cs.rest, 0)) })))),
    h('div', { class: 'formactions' },
      h('button', { type: 'button', class: 'btn small', onclick: onContinue }, continueLabel || t('Continuer avec ce client')),
      h('button', { type: 'button', class: 'btn ghost small', onclick: onChange }, t('Changer le numéro'))));
}
