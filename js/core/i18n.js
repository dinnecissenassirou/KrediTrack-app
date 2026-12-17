// KrediTrack : langues (français, anglais, arabe).
//
// Dans le code, les textes sont écrits en français : t('Ajouter une dette').
// Les traductions anglaises et arabes sont dans js/i18n/en.js et js/i18n/ar.js (le texte français sert de clé).
// Pour ajouter un texte : écris-le avec t('...') puis ajoute sa traduction dans les deux fichiers.
//
// Pluriels : tn(n, '{n} client|{n} clients')  (en arabe, 4 formes : un|deux|quelques|beaucoup).

import en from '../i18n/en.js';
import ar from '../i18n/ar.js';

export const LANGS = [['fr', 'Français'], ['en', 'English'], ['ar', 'العربية']];
const DICT = { en, ar };
const LOCALES = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-u-nu-latn' };

let lang = 'fr';
export const missing = new Set(); // sert aux tests : textes sans traduction

export function detectLang() {
  const l = String(navigator.language || 'fr').slice(0, 2).toLowerCase();
  return DICT[l] || l === 'fr' ? l : 'fr';
}
export function getLang() { return lang; }
export function isRtl() { return lang === 'ar'; }
export function locale() { return LOCALES[lang]; }

/** Change la langue de l'application (et le sens d'écriture). */
export function setLang(l) {
  lang = LANGS.some((x) => x[0] === l) ? l : 'fr';
  document.documentElement.lang = lang;
  document.documentElement.dir = isRtl() ? 'rtl' : 'ltr';
}

function lookup(key) {
  if (lang === 'fr') return key;
  const d = DICT[lang];
  if (d && Object.prototype.hasOwnProperty.call(d, key)) return d[key];
  missing.add(key);
  return key;
}
function fill(s, vars) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : vars[k])) : s;
}

/** Traduit un texte. Les {mots} entre accolades sont remplacés par les valeurs de vars. */
export function t(key, vars) { return fill(lookup(key), vars); }

/** Traduit un texte avec singulier/pluriel selon le nombre n. */
export function tn(n, key, vars) {
  const forms = lookup(key).split('|');
  let i;
  if (forms.length >= 4) { // arabe
    const r = n % 100;
    i = n === 1 ? 0 : n === 2 ? 1 : r >= 3 && r <= 10 ? 2 : 3;
  } else if (lang === 'fr') i = n < 2 ? 0 : 1;
  else i = n === 1 ? 0 : 1;
  return fill(forms[Math.min(i, forms.length - 1)], Object.assign({ n }, vars));
}
