// KrediTrack : les règles du cahier de dettes (calculs seulement, rien à l'écran).
//
// Forme des données :
//   client = { id, nom, tel, quartier, debts: [ dette ] }
//   dette  = { id, date, items: [{ label, price }], payments: [{ date, amount }], due }

import { dayDiff, today, pad, digitsOf, norm } from './utils.js';
import { locale } from './i18n.js';

/* ----- une dette ----- */
export function debtTotal(d) { return d.items.reduce((s, i) => s + i.price, 0); }
export function debtPaid(d) { return d.payments.reduce((s, p) => s + p.amount, 0); }
export function debtRest(d) { return debtTotal(d) - debtPaid(d); }
/** 'solde' (tout payé), 'partiel' (une partie payée) ou 'impaye' (rien payé). */
export function debtStatus(d) { return debtRest(d) <= 0 ? 'solde' : debtPaid(d) > 0 ? 'partiel' : 'impaye'; }

/* ----- un client ----- */
export function clientTotals(c) {
  let t = 0;
  let p = 0;
  c.debts.forEach((d) => { t += debtTotal(d); p += debtPaid(d); });
  return { total: t, paid: p, rest: t - p };
}
export function balance(c) { return clientTotals(c).rest; }

export const STATUS = {
  solde: { label: 'Soldé', cls: 'ok' },
  partiel: { label: 'Partiel', cls: 'part' },
  impaye: { label: 'Non payé', cls: 'bad' },
  none: { label: 'Sans dette', cls: '' }
};
/** État du client : 'none' (aucune dette), 'solde', 'partiel' ou 'impaye'. */
export function statusOf(c) {
  if (!c.debts.length) return 'none';
  const s = clientTotals(c);
  if (s.rest <= 0) return 'solde';
  return s.paid > 0 ? 'partiel' : 'impaye';
}
/** Prochaine date d'échéance parmi les dettes pas encore payées. */
export function nextDue(c) {
  const dues = c.debts.filter((d) => debtRest(d) > 0 && d.due).map((d) => d.due).sort();
  return dues[0] || null;
}
export function isLate(c) { const d = nextDue(c); return !!d && dayDiff(d) < 0; }
export function openDebts(c) {
  return c.debts.filter((d) => debtRest(d) > 0).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Enregistre un paiement. Sans debtId, il paie d'abord les dettes les plus anciennes. */
export function applyPayment(c, amount, debtId) {
  const date = today();
  if (debtId) {
    const d = c.debts.find((x) => x.id === debtId);
    if (d) d.payments.push({ date, amount });
    return;
  }
  let left = amount;
  openDebts(c).forEach((d) => {
    if (left <= 0) return;
    const take = Math.min(left, debtRest(d));
    d.payments.push({ date, amount: take });
    left -= take;
  });
}

/** Recherche par nom (sans accents) ou par numéro de téléphone. */
export function matches(c, query) {
  const q = String(query || '').trim();
  if (!q) return true;
  if (norm(c.nom).indexOf(norm(q)) !== -1) return true;
  const dg = digitsOf(q);
  return dg.length > 0 && digitsOf(c.tel).indexOf(dg) !== -1;
}

/* ----- tout le cahier ----- */
export function totals(data) {
  let lent = 0;
  let paid = 0;
  data.clients.forEach((c) => { const s = clientTotals(c); lent += s.total; paid += s.paid; });
  return { lent, paid, rate: lent > 0 ? (paid / lent) * 100 : 0 };
}
export function statusCounts(data) {
  const counts = { all: data.clients.length, solde: 0, partiel: 0, impaye: 0 };
  data.clients.forEach((c) => { const s = statusOf(c); if (counts[s] !== undefined) counts[s] += 1; });
  return counts;
}

/** Chiffres de l'accueil : retards et échéances proches. */
export function overview(data, soonDays) {
  const debtors = data.clients.filter((c) => balance(c) > 0);
  const lateClients = debtors.filter(isLate).sort((a, b) => dayDiff(nextDue(a)) - dayDiff(nextDue(b)));
  const total = data.clients.reduce((s, c) => s + Math.max(balance(c), 0), 0);
  let lateAmount = 0;
  let soonAmount = 0;
  const soon = [];
  data.clients.forEach((c) => {
    c.debts.forEach((d) => {
      const r = debtRest(d);
      if (r <= 0 || !d.due) return;
      const diff = dayDiff(d.due);
      if (diff < 0) lateAmount += r;
      else if (diff <= soonDays) { soonAmount += r; if (soon.indexOf(c) === -1) soon.push(c); }
    });
  });
  soon.sort((a, b) => dayDiff(nextDue(a)) - dayDiff(nextDue(b)));
  return { total, debtors, lateClients, lateAmount, soon, soonAmount };
}

/** Les dernières dettes et derniers paiements, du plus récent au plus ancien. */
export function recentEvents(data, limit) {
  const events = [];
  data.clients.forEach((c) => {
    c.debts.forEach((d) => {
      events.push({ c, kind: 'dette', date: d.date, amount: debtTotal(d) });
      d.payments.forEach((p) => events.push({ c, kind: 'paiement', date: p.date, amount: p.amount }));
    });
  });
  events.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return events.slice(0, limit);
}

/** Dettes ajoutées et sommes encaissées pour chacun des n derniers mois. */
export function monthSeries(data, n) {
  const now = new Date();
  const months = [];
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: dt.getFullYear() + '-' + pad(dt.getMonth() + 1),
      label: dt.toLocaleDateString(locale(), { month: 'short' }).replace('.', ''),
      long: dt.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }),
      debt: 0,
      paid: 0
    });
  }
  const bucket = (key) => months.find((m) => m.key === key);
  data.clients.forEach((c) => {
    c.debts.forEach((d) => {
      const b = bucket(d.date.slice(0, 7));
      if (b) b.debt += debtTotal(d);
      d.payments.forEach((p) => { const pb = bucket(p.date.slice(0, 7)); if (pb) pb.paid += p.amount; });
    });
  });
  return months;
}

/** Cherche un client qui a déjà ce numéro (on compare les 8 derniers chiffres). Rend null s'il n'y en a pas. */
export function findByTel(clients, tel, exceptId) {
  const dg = digitsOf(tel);
  if (dg.length < 6) return null;
  const key = dg.slice(-8);
  return clients.find((c) => c.id !== exceptId && digitsOf(c.tel).length >= 6 && digitsOf(c.tel).slice(-8) === key) || null;
}
