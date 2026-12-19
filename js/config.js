// KrediTrack : réglages généraux de l'application.
// Pour ajouter un bouton dans la barre du bas, ajoute une ligne dans TABS.
// (L'icône doit exister dans js/core/icons.js.)

export const APP_NAME = 'KrediTrack';
export const APP_VERSION = '1.2.1';

// ----- À REMPLIR : les informations affichées dans la page « Aide » -----
// Laisse vide ('') ce que tu ne veux pas afficher.
// Pages légales publiques (GitHub Pages).
export const LEGAL_URL = 'https://dinnecissenassirou.github.io/KrediTrack-legal-/';

export const SUPPORT = {
  entreprise: 'NAOM',   // nom de ton entreprise (ou ton nom)
  email: 'naom.kreditrack@gmail.com',        // e-mail d'aide pour les utilisateurs
  whatsapp: '',     // numéro WhatsApp avec l'indicatif, ex. 224620123456
  pays: 'Guinée'          // ex. Guinée
};

// Monnaies proposées (code, nom). La monnaie choisie est gardée dans le profil.
// Pour en ajouter une, ajoute une ligne ici. Les noms sont traduits dans js/i18n/.
export const CURRENCIES = [
  ['GNF', 'Franc guinéen (GNF)'],
  ['XOF', 'Franc CFA – Afrique de l’Ouest (XOF)'],
  ['XAF', 'Franc CFA – Afrique centrale (XAF)'],
  ['SLE', 'Leone – Sierra Leone (SLE)'],
  ['LRD', 'Dollar libérien (LRD)'],
  ['GMD', 'Dalasi – Gambie (GMD)'],
  ['NGN', 'Naira – Nigeria (NGN)'],
  ['GHS', 'Cedi – Ghana (GHS)'],
  ['MRU', 'Ouguiya – Mauritanie (MRU)'],
  ['MAD', 'Dirham marocain (MAD)'],
  ['DZD', 'Dinar algérien (DZD)'],
  ['TND', 'Dinar tunisien (TND)'],
  ['EGP', 'Livre égyptienne (EGP)'],
  ['SAR', 'Riyal saoudien (SAR)'],
  ['CDF', 'Franc congolais (CDF)'],
  ['EUR', 'Euro (EUR)'],
  ['USD', 'Dollar américain (USD)'],
  ['GBP', 'Livre sterling (GBP)']
];

// Pays proposés à l'inscription : [code pays, indicatif téléphonique, monnaie habituelle]
// Les noms de pays s'écrivent tout seuls dans la langue de l'utilisateur.
export const COUNTRIES = [
  ['GN', '224', 'GNF'], ['SN', '221', 'XOF'], ['CI', '225', 'XOF'], ['ML', '223', 'XOF'], ['BF', '226', 'XOF'],
  ['BJ', '229', 'XOF'], ['TG', '228', 'XOF'], ['NE', '227', 'XOF'], ['GW', '245', 'XOF'], ['CM', '237', 'XAF'],
  ['GA', '241', 'XAF'], ['TD', '235', 'XAF'], ['CG', '242', 'XAF'], ['CF', '236', 'XAF'], ['GQ', '240', 'XAF'],
  ['CD', '243', 'CDF'], ['SL', '232', 'SLE'], ['LR', '231', 'LRD'], ['GM', '220', 'GMD'], ['NG', '234', 'NGN'],
  ['GH', '233', 'GHS'], ['MR', '222', 'MRU'], ['MA', '212', 'MAD'], ['DZ', '213', 'DZD'], ['TN', '216', 'TND'],
  ['EG', '20', 'EGP'], ['SA', '966', 'SAR'], ['FR', '33', 'EUR'], ['BE', '32', 'EUR'], ['GB', '44', 'GBP'],
  ['US', '1', 'USD'], ['XX', '', 'GNF']
];
export function countryInfo(code) { return COUNTRIES.find((c) => c[0] === code) || COUNTRIES[0]; }

/** Monnaie en cours (modifiable : les autres fichiers voient toujours la valeur actuelle). */
export let CURRENCY = 'GNF';
export function setCurrency(code) {
  if (CURRENCIES.some((c) => c[0] === code)) CURRENCY = code;
}
export function currencyName(code) {
  const c = CURRENCIES.find((x) => x[0] === code);
  return c ? c[1] : code;
}

export const TABS = [
  { id: 'accueil', label: 'Accueil', icon: 'home', path: 'accueil' },
  { id: 'clients', label: 'Clients', icon: 'users', path: 'clients' },
  { id: 'ajouter', label: 'Ajouter', icon: 'plus', path: 'ajouter', center: true },
  { id: 'stats', label: 'Stats', icon: 'chart', path: 'stats' },
  { id: 'profil', label: 'Profil', icon: 'user', path: 'profil' }
];

// ----- SYNCHRONISATION EN LIGNE (facultative) -----
// Tant que ces deux lignes sont vides, l'application marche exactement comme avant : tout reste sur le téléphone.
// Après avoir créé ton projet Supabase (voir supabase/INSTALLER.md), colle ici :
//   url : l'adresse du projet, ex. 'https://abcdxyz.supabase.co'
//   key : la clé « anon / publishable » (elle est faite pour être publique ; la sécurité vient des règles de la base)
export const BACKEND = { url: 'https://fcmngfyxogtcqbmjeons.supabase.co', key: 'sb_publishable_6k9q8mDHKcsZ4RkMpi2kvQ_t73VmY2A' };
