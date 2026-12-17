// KrediTrack : bloc « Compte et synchronisation » du profil (visible seulement si la synchronisation est configurée).

import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { refresh } from '../core/router.js';
import { t, locale } from '../core/i18n.js';
import { enabled, syncState, syncStatus, syncNow, requestDeletion, cancelDeletion, declarePayment, logout, telConflict } from '../core/sync.js';
import { fmtDate, money } from '../core/utils.js';
import { toast, copyText, twoStep, field, openSheet } from './components.js';

function ago(ts) {
  if (!ts) return t('Pas encore synchronisé.');
  const min = Math.round((Date.now() - ts) / 60000);
  let when;
  try {
    const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
    when = min < 1 ? rtf.format(0, 'minute') : min < 60 ? rtf.format(-min, 'minute') : min < 1440 ? rtf.format(-Math.round(min / 60), 'hour') : rtf.format(-Math.round(min / 1440), 'day');
  } catch (e) { when = ''; }
  return t('Dernière synchronisation : {quand}.', { quand: when });
}

function planLine(p) {
  if (!p) return t('Gratuit');
  if (p.etat === 'lecture_seule') return t('Abonnement expiré (lecture seule)');
  if (p.etat === 'actif') return t('Abonnement actif jusqu’au {date}', { date: fmtDate(p.jusqu_au) });
  if (p.etat === 'essai') return t('Essai gratuit jusqu’au {date}', { date: fmtDate(p.jusqu_au) });
  if (p.max_clients) return t('Gratuit jusqu’à {n} clients', { n: p.max_clients });
  return t('Gratuit');
}

function paySheet(plan) {
  const op = h('select', { id: 'pay-op' }, ['Orange Money', 'MTN MoMo', 'Wave', 'Moov Money', t('Autre')].map((o) => h('option', { value: o }, o)));
  const ref = h('input', { id: 'pay-ref', type: 'text', autocomplete: 'off', placeholder: t('Ex. OM-48213') });
  const err = h('p', { class: 'err', role: 'alert' });
  openSheet(t('J’ai payé mon abonnement'),
    h('p', { class: 'muted small' }, t('Après ton paiement par mobile money, écris ici la référence de la transaction. Nous confirmons ton paiement et ton abonnement s’active.')),
    h('p', {}, h('strong', {}, money(plan.prix)), ' · ', t('{n} mois', { n: plan.duree_mois })),
    field('pay-op', t('Opérateur'), op), field('pay-ref', t('Référence de la transaction'), ref), err,
    h('div', { class: 'formactions' }, h('button', {
      type: 'button', class: 'btn', onclick: async (e) => {
        err.textContent = '';
        if (ref.value.trim().length < 3) { err.textContent = t('Écris la référence de la transaction.'); return; }
        e.target.disabled = true;
        try { await declarePayment(op.value, ref.value.trim(), plan.prix); document.querySelector('.sheet-bg')?.remove(); toast(t('Merci ! Nous vérifions ton paiement.')); }
        catch (x) { err.textContent = x.offline ? t('Pas de connexion internet.') : t('Envoi impossible pour le moment.'); e.target.disabled = false; }
      }
    }, t('Envoyer'))));
}

export function accountBlock() {
  if (!enabled()) return null;
  const s = syncState(), ss = syncStatus(), m = s.merchant, p = s.plan;
  const statusTxt = ss.status === 'sync' ? t('Synchronisation en cours…')
    : ss.status === 'offline' ? t('Hors ligne : les changements seront envoyés plus tard.')
    : ss.status === 'error' ? t('Synchronisation impossible pour le moment.') : ago(ss.lastSync);
  const rows = [
    h('p', { class: 'muted small' }, statusTxt, ss.dirty ? ' ' + t('Des changements attendent d’être envoyés.') : ''),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost small', onclick: async () => { await syncNow(); refresh(); } }, icon('restore'), t('Synchroniser maintenant')))
  ];
  if (!m && telConflict()) {
    rows.push(h('div', { class: 'notice bad' }, h('span', {}, t('Ce numéro de téléphone a déjà un compte KrediTrack, donc ton cahier n’est pas sauvegardé en ligne.'))),
      h('p', { class: 'muted small' }, t('Si c’est ton compte : déconnecte-toi ici, puis choisis « J’ai déjà un compte ». Sinon, corrige ton numéro dans ton profil.')),
      h('div', { class: 'actions' }, twoStep(t('Se déconnecter de ce téléphone'), t('Confirmer la déconnexion'), async () => { try { await logout(); } catch (e) { toast(t('Pas de connexion internet.')); } }, 'btn ghost small')),
      h('p', { class: 'muted small' }, t('Attention : les données de ce téléphone seront effacées.')));
    return h('div', {}, rows);
  }
  if (!m) {
    rows.push(h('p', { class: 'muted small' }, t('Ton compte en ligne sera créé dès que tu auras internet.')),
      h('div', { class: 'actions' }, twoStep(t('Se déconnecter de ce téléphone'), t('Confirmer la déconnexion'), async () => { try { await logout(); } catch (e) { toast(t('Pas de connexion internet.')); } }, 'btn ghost small')),
      h('p', { class: 'muted small' }, t('Attention : les données de ce téléphone seront effacées.')));
    return h('div', {}, rows);
  }
  rows.push(h('ul', { class: 'aboutlist' }, h('li', {}, h('span', {}, t('Abonnement')), h('strong', {}, planLine(p)))));
  if (p && p.mode !== 'gratuit') {
    rows.push(h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', onclick: () => paySheet(p) }, icon('wallet'), t('J’ai payé mon abonnement'))));
  }
  const par = s.config && s.config.parrainage;
  if (par && par.actif && m.ref_code && p && p.mode !== 'gratuit') {
    rows.push(h('p', { class: 'muted small' }, t('Ton code de parrainage : {code}', { code: m.ref_code }), ' ',
      h('button', { type: 'button', class: 'copybtn', onclick: () => copyText(m.ref_code, t('Copié')) }, icon('copy'), t('Copier'))),
    h('p', { class: 'muted small' }, t('Un commerçant qui s’inscrit avec ton code vous offre {n} mois à tous les deux.', { n: par.mois })));
  }
  rows.push(h('div', { class: 'actions' }, twoStep(t('Se déconnecter de ce téléphone'), t('Confirmer la déconnexion'), async () => {
    try { const r = await logout(); if (r && r.unsynced) toast(t('Des changements ne sont pas encore envoyés. Connecte-toi à internet puis réessaie, pour ne rien perdre.')); }
    catch (e) { toast(t('Pas de connexion internet.')); }
  }, 'btn ghost small')),
  h('p', { class: 'muted small' }, t('Ton cahier reste enregistré en ligne. Pour le retrouver sur ce téléphone ou un autre, choisis « J’ai déjà un compte ».')));
  if (m.status === 'suppression') {
    rows.push(h('div', { class: 'notice bad' }, h('span', {}, t('Suppression de ton compte demandée. Tes données en ligne seront effacées dans 30 jours.')),
      h('button', { type: 'button', class: 'btn ghost small', onclick: async () => { try { await cancelDeletion(); toast(t('Suppression annulée')); refresh(); } catch (e) { toast(t('Pas de connexion internet.')); } } }, t('Annuler la suppression'))));
  } else {
    rows.push(h('div', { class: 'actions' }, twoStep(t('Supprimer mon compte en ligne'), t('Confirmer la suppression du compte'), async () => {
      try { await requestDeletion(); toast(t('Suppression demandée. Tes données en ligne seront effacées dans 30 jours.')); refresh(); }
      catch (e) { toast(t('Pas de connexion internet.')); }
    }, 'btn danger small')),
    h('p', { class: 'muted small' }, t('Ton cahier reste sur ce téléphone. Seules tes données en ligne sont effacées.')));
  }
  return h('div', {}, rows);
}
