// KrediTrack : petits outils (dates, montants, texte).

import { CURRENCY } from '../config.js';
import { t, tn, locale, getLang } from './i18n.js';

const nf = new Intl.NumberFormat('fr-FR');

export function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
export function pad(n) { return String(n).padStart(2, '0'); }
export function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
export function today() { return isoDate(new Date()); }
export function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return isoDate(d); }

/* ----- montants ----- */
export function nb(s) { return s.replace(/[  ]/g, ' '); }
export function fmtNum(n) { return nb(nf.format(n)); }
export function money(n) { return fmtNum(n) + ' ' + CURRENCY; }
/** Lit un nombre entier dans un texte (ignore espaces et lettres). */
export function num(s) { return Number(String(s == null ? '' : s).replace(/\D/g, '')) || 0; }
/** Écrit un nombre avec des espaces : 450000 -> 450 000. */
export function group(s) { const d = String(s == null ? '' : s).replace(/\D/g, ''); return d === '' ? '' : nf.format(Number(d)); }
export function pct(n) { return Math.round(n) + ' %'; }
/** Version courte pour les petits espaces : 1 200 000 -> 1,2 M. */
export function short(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M';
  if (n >= 1e3) return Math.round(n / 1e3) + ' k';
  return String(Math.round(n));
}
export function bigNum(n) { return n >= 1e7 ? short(n) : fmtNum(n); }

/* ----- texte ----- */
export function digitsOf(s) { return String(s || '').replace(/\D/g, ''); }
export function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
export function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || t('Le client'); }
export function initials(n) {
  const w = String(n).trim().split(/\s+/).filter(Boolean);
  return (w.slice(0, 2).map((x) => x.charAt(0)).join('') || '?').toUpperCase();
}
export function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

/* ----- dates (au format AAAA-MM-JJ) ----- */
function parts(iso) { return iso.split('-').map(Number); }
export function fmtDate(iso) {
  const p = parts(iso);
  return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
}
/** Nombre de jours entre aujourd'hui et la date (négatif si c'est passé). */
export function dayDiff(iso) {
  const p = parts(iso);
  const a = new Date(p[0], p[1] - 1, p[2]);
  const t = new Date();
  const b = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  return Math.round((a - b) / 86400000);
}
export function relDays(iso) {
  const d = dayDiff(iso);
  if (d === 0) return t('aujourd’hui');
  if (d > 0) return tn(d, 'dans {n} jour|dans {n} jours');
  return tn(-d, 'il y a {n} jour|il y a {n} jours');
}
export function lateText(diff) { return tn(-diff, 'En retard de {n} jour|En retard de {n} jours'); }

/* ----- téléphone ----- */
/** Écrit un numéro avec l'indicatif du pays pour WhatsApp et les SMS : 620 12 34 56 -> 224620123456. */
export function intlNumber(tel, dial) {
  let d = digitsOf(tel);
  if (!d) return '';
  if (String(tel).trim().charAt(0) === '+') return d;
  if (d.slice(0, 2) === '00') return d.slice(2);
  if (!dial) return d;
  if (d.slice(0, dial.length) === dial && d.length > dial.length + 6) return d;
  if (d.charAt(0) === '0' && dial !== '224') d = d.slice(1);
  return dial + d;
}
