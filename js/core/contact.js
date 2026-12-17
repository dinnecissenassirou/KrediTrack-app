// KrediTrack : les messages envoyés aux clients (rappel de paiement, reçu).

import { t } from './i18n.js';
import { COUNTRIES, countryInfo } from '../config.js';
import { getData } from './store.js';
import { balance, nextDue } from './domain.js';
import { money, fmtDate, firstName, intlNumber, dayDiff } from './utils.js';

/** Le numéro d'un client, écrit avec l'indicatif du pays du commerçant. */
export function clientNumber(client) {
  return intlNumber(client.tel, countryInfo(getData().profile.pays)[1]);
}

function sign(p) { return p.boutique || p.gerant || 'KrediTrack'; }
function clip(s) { return s.replace(/[ \t]+/g, ' ').replace(/ +\n/g, '\n').trim(); }

/** Texte de départ du message de rappel (le commerçant peut le changer dans Profil). */
export function defaultReminderTemplate(late, hasDue) {
  if (late) return t('Bonjour {nom}, votre paiement de {reste} chez {boutique} est en retard (échéance : {echeance}). Merci de passer régler dès que possible. {tel}');
  if (hasDue) return t('Bonjour {nom}, il vous reste {reste} à payer chez {boutique} avant le {echeance}. Merci. {tel}');
  return t('Bonjour {nom}, il vous reste {reste} à payer chez {boutique}. Merci. {tel}');
}

export function reminderText(client) {
  const p = getData().profile;
  const due = nextDue(client);
  const late = !!due && dayDiff(due) < 0;
  const tpl = p.relanceMsg && p.relanceMsg.trim() ? p.relanceMsg : defaultReminderTemplate(late, !!due);
  return clip(tpl
    .replace(/\{nom\}/g, firstName(client.nom))
    .replace(/\{reste\}/g, money(Math.max(balance(client), 0)))
    .replace(/\{boutique\}/g, sign(p))
    .replace(/\{echeance\}/g, due ? fmtDate(due) : t('dès que possible'))
    .replace(/\{tel\}/g, p.tel || ''));
}

/** Texte du reçu après un paiement. */
export function receiptText(client, payment) {
  const p = getData().profile;
  const lines = [
    sign(p),
    t('REÇU DE PAIEMENT'),
    '',
    t('Client : {nom}', { nom: client.nom }),
    t('Montant reçu : {montant}', { montant: money(payment.amount) }),
    t('Date : {date}', { date: fmtDate(payment.date) }),
    t('Reste à payer : {reste}', { reste: money(Math.max(balance(client), 0)) }),
    '',
    t('Merci pour votre confiance.')
  ];
  if (p.tel) lines.push(p.tel);
  return lines.join('\n');
}

export { COUNTRIES };
