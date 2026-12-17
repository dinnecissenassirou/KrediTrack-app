// KrediTrack : enregistrement des données sur le téléphone (localStorage + copies de secours).
// Rien n'est envoyé sur internet : tout reste dans l'application.
//
// Utilisation dans une page :
//   const data = getData();      // toujours rappeler getData(), ne pas garder l'objet
//   data.clients.push(...);
//   save();                       // enregistre

import { uid, today, addDays, dayDiff } from './utils.js';
import { CURRENCIES, COUNTRIES, setCurrency } from '../config.js';

const KEY = 'kredtrack-data-v1';          // nom interne gardé tel quel pour ne perdre aucune donnée
const LEGACY_KEY = 'cahier-dettes-v1';
const TRASH_DAYS = 30;

let state = null;
let okStorage = true;

function blank() {
  return {
    version: 2,
    profile: {
      boutique: '', gerant: '', tel: '', lieu: '', pays: 'GN', langue: '',
      alerte: 3, theme: 'light', themeV: 2, devise: 'GNF', lastBackup: '',
      inscrit: false, inscritLe: '',
      notifOn: false, notifHeure: 8, biometrie: false, relanceMsg: ''
    },
    clients: [],
    trash: []
  };
}

function isoOk(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
function posNum(n) { n = Number(n); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; }

function cleanDebt(x) {
  if (!x || !Array.isArray(x.items)) throw new Error('format');
  return {
    id: typeof x.id === 'string' && x.id ? x.id : uid(),
    date: isoOk(x.date) ? x.date : today(),
    items: x.items.map((i) => ({ label: String((i && i.label) || 'Marchandise'), price: posNum(i && i.price) })),
    payments: (Array.isArray(x.payments) ? x.payments : []).map((y) => ({ date: isoOk(y && y.date) ? y.date : today(), amount: posNum(y && y.amount) })),
    due: isoOk(x.due) ? x.due : null
  };
}
function cleanClient(c) {
  if (!c || typeof c.nom !== 'string' || !Array.isArray(c.debts)) throw new Error('format');
  const client = {
    id: typeof c.id === 'string' && c.id ? c.id : uid(),
    nom: c.nom,
    tel: String(c.tel || ''),
    quartier: String(c.quartier || ''),
    debts: c.debts.map(cleanDebt)
  };
  if (c.example) client.example = true;
  return client;
}

/** Vérifie et nettoie des données (venant du disque ou d'une sauvegarde importée). */
function clean(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.clients)) throw new Error('format');
  const out = blank();
  const p = d.profile && typeof d.profile === 'object' ? d.profile : {};
  const str = (v) => String(v || '');
  out.profile = {
    boutique: str(p.boutique),
    gerant: str(p.gerant),
    tel: str(p.tel),
    lieu: str(p.lieu),
    pays: COUNTRIES.some((c) => c[0] === p.pays) ? p.pays : 'GN',
    langue: ['fr', 'en', 'ar'].indexOf(p.langue) !== -1 ? p.langue : '',
    alerte: Math.min(30, Math.max(1, posNum(p.alerte) || 3)),
    theme: p.themeV === 2 ? (['light', 'dark', 'auto'].indexOf(p.theme) !== -1 ? p.theme : 'light') : (p.theme === 'dark' ? 'dark' : 'light'),
    themeV: 2,
    devise: CURRENCIES.some((c) => c[0] === p.devise) ? p.devise : 'GNF',
    lastBackup: isoOk(p.lastBackup) ? p.lastBackup : '',
    inscrit: p.inscrit === true,
    inscritLe: isoOk(p.inscritLe) ? p.inscritLe : '',
    notifOn: p.notifOn === true,
    notifHeure: Math.min(23, Math.max(0, Number.isFinite(Number(p.notifHeure)) && p.notifHeure !== '' && p.notifHeure != null ? Math.round(Number(p.notifHeure)) : 8)),
    biometrie: p.biometrie === true,
    relanceMsg: str(p.relanceMsg).slice(0, 500)
  };
  out.clients = d.clients.map(cleanClient);
  out.trash = (Array.isArray(d.trash) ? d.trash : []).map((e) => {
    try {
      if (!e || (e.kind !== 'client' && e.kind !== 'debt') || !isoOk(e.at)) return null;
      const entry = { id: typeof e.id === 'string' && e.id ? e.id : uid(), kind: e.kind, at: e.at };
      if (e.kind === 'client') entry.client = cleanClient(e.client);
      else {
        entry.debt = cleanDebt(e.debt);
        entry.clientId = String(e.clientId || '');
        const cs = e.clientSnap || {};
        entry.clientSnap = { nom: str(cs.nom), tel: str(cs.tel), quartier: str(cs.quartier) };
      }
      return entry;
    } catch (err) { return null; }
  }).filter(Boolean);
  return out;
}

/** Nettoie des données venant de l'extérieur (serveur) avec les mêmes règles que le stockage local. */
export function cleanData(d) { return clean(d); }

function purgeTrash() {
  state.trash = state.trash.filter((e) => dayDiff(e.at) > -TRASH_DAYS);
}

/** Lit les données au démarrage. */
export function load() {
  try {
    const s = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
    if (s) { state = clean(JSON.parse(s)); purgeTrash(); setCurrency(state.profile.devise); return state; }
  } catch (e) { okStorage = false; }
  state = blank();
  setCurrency(state.profile.devise);
  return state;
}
export function getData() { if (!state) load(); return state; }
export function save() {
  const txt = JSON.stringify(state);
  try { localStorage.setItem(KEY, txt); okStorage = true; } catch (e) { okStorage = false; }
  mirror(txt);
  window.dispatchEvent(new Event('kredi-saved'));
}
/** Faux si le téléphone refuse d'enregistrer (les données seraient perdues). */
export function storageOk() { return okStorage; }

/* ----- copies de secours (IndexedDB) : la dernière + une par jour sur 7 jours ----- */
const DB = 'kredtrack-copie';
const SNAP = 'snap-';
const SNAP_DAYS = 7;
function openDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('indexedDB')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function mirror(txt) {
  openDb().then((db) => {
    const st = db.transaction('kv', 'readwrite').objectStore('kv');
    st.put(txt, 'data');
    if (state && state.clients.length) {
      st.put(txt, SNAP + today());
      const k = st.getAllKeys();
      k.onsuccess = () => {
        const old = k.result.filter((x) => String(x).indexOf(SNAP) === 0).sort().slice(0, -SNAP_DAYS);
        old.forEach((x) => st.delete(x));
      };
    }
  }).catch(() => {});
}
function idbGet(db, key) {
  return new Promise((resolve) => {
    const q = db.transaction('kv').objectStore('kv').get(key);
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => resolve(null);
  });
}
/** Efface tout ce qui est gardé sur ce téléphone (cahier, copies de secours, compte en ligne). Sert à la déconnexion. */
export async function wipeAll() {
  try {
    const db = await openDb();
    await new Promise((res) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').clear(); tx.oncomplete = res; tx.onerror = res; tx.onabort = res; });
  } catch (e) { /* pas de copie : rien à effacer */ }
  try { localStorage.clear(); } catch (e) { /* tant pis */ }
  try { sessionStorage.clear(); } catch (e) { /* tant pis */ }
}
/** À appeler une fois au démarrage, avant load() : si localStorage est vide mais que la copie existe, on la remet. */
export async function recover() {
  try {
    if (localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY)) return false;
    const db = await openDb();
    const txt = await idbGet(db, 'data');
    if (!txt) return false;
    clean(JSON.parse(txt)); // vérifie avant de remettre
    localStorage.setItem(KEY, txt);
    return true;
  } catch (e) { return false; }
}
/** Liste des copies automatiques : [{ key, date, clients }] de la plus récente à la plus ancienne. */
export async function listSnapshots() {
  try {
    const db = await openDb();
    const keys = await new Promise((resolve) => {
      const q = db.transaction('kv').objectStore('kv').getAllKeys();
      q.onsuccess = () => resolve(q.result);
      q.onerror = () => resolve([]);
    });
    const out = [];
    for (const k of keys.filter((x) => String(x).indexOf(SNAP) === 0).sort().reverse()) {
      try { const d = clean(JSON.parse(await idbGet(db, k))); out.push({ key: k, date: String(k).slice(SNAP.length), clients: d.clients.length }); } catch (e) { /* copie abîmée : on l'ignore */ }
    }
    return out;
  } catch (e) { return []; }
}
export async function restoreSnapshot(key) {
  const db = await openDb();
  const txt = await idbGet(db, key);
  importText(txt);
}

/** Change la monnaie de l'application. */
export function setDevise(code) {
  state.profile.devise = CURRENCIES.some((c) => c[0] === code) ? code : 'GNF';
  setCurrency(state.profile.devise);
  save();
}

/* ----- sauvegarde ----- */
export function exportText() { return JSON.stringify(state); }
/** Remplace toutes les données par celles d'une sauvegarde. Lance une erreur si le texte est invalide. */
export function importText(text) {
  const d = clean(JSON.parse(text));
  d.profile.lastBackup = state ? state.profile.lastBackup : '';
  state = d;
  purgeTrash();
  setCurrency(state.profile.devise);
  save();
}
export function markBackup() { state.profile.lastBackup = today(); save(); }

/* ----- suppression et corbeille (30 jours) ----- */
/** Efface tout (en gardant le profil). */
export function clearClients() { state.clients = []; state.trash = []; save(); }
export function removeExamples() { state.clients = state.clients.filter((c) => !c.example); save(); }

export function trashClient(id) {
  const c = state.clients.find((x) => x.id === id);
  if (!c) return;
  state.clients = state.clients.filter((x) => x.id !== id);
  state.trash.unshift({ id: uid(), kind: 'client', at: today(), client: c });
  save();
}
export function trashDebt(clientId, debtId) {
  const c = state.clients.find((x) => x.id === clientId);
  const d = c && c.debts.find((x) => x.id === debtId);
  if (!d) return;
  c.debts = c.debts.filter((x) => x.id !== debtId);
  state.trash.unshift({ id: uid(), kind: 'debt', at: today(), clientId, clientSnap: { nom: c.nom, tel: c.tel, quartier: c.quartier }, debt: d });
  save();
}
export function restoreTrash(id) {
  const e = state.trash.find((x) => x.id === id);
  if (!e) return;
  if (e.kind === 'client') {
    if (state.clients.some((c) => c.id === e.client.id)) e.client.id = uid();
    state.clients.push(e.client);
  } else {
    let c = state.clients.find((x) => x.id === e.clientId);
    if (!c) {
      c = { id: e.clientId || uid(), nom: e.clientSnap.nom || '?', tel: e.clientSnap.tel, quartier: e.clientSnap.quartier, debts: [] };
      state.clients.push(c);
    }
    c.debts.push(e.debt);
  }
  state.trash = state.trash.filter((x) => x.id !== id);
  save();
}
export function deleteTrash(id) { state.trash = state.trash.filter((x) => x.id !== id); save(); }
export function emptyTrash() { state.trash = []; save(); }
/** Jours restants avant la suppression définitive d'un élément de la corbeille. */
export function trashDaysLeft(e) { return Math.max(0, TRASH_DAYS + dayDiff(e.at)); }

/** Ajoute des clients d'exemple pour découvrir l'application. */
export function loadExamples() {
  const ex = [
    { nom: 'Mariama Camara', quartier: 'Ratoma', tel: '620 12 34 56', debts: [
      { date: addDays(-3), items: [{ label: 'Riz 50 kg', price: 450000 }, { label: 'Huile 5 L', price: 120000 }, { label: 'Sucre 25 kg', price: 280000 }], payments: [{ date: addDays(-3), amount: 300000 }], due: addDays(2) }
    ] },
    { nom: 'Mamadou Bah', quartier: 'Matoto', tel: '664 98 76 54', debts: [
      { date: addDays(-12), items: [{ label: 'Savon (carton)', price: 60000 }, { label: 'Lait en poudre', price: 35000 }], payments: [], due: addDays(-5) }
    ] },
    { nom: 'Fatoumata Soumah', quartier: 'Kaloum', tel: '655 11 22 33', debts: [
      { date: addDays(-70), items: [{ label: 'Pâtes (10 paquets)', price: 50000 }], payments: [{ date: addDays(-63), amount: 50000 }], due: null },
      { date: addDays(-20), items: [{ label: 'Farine 25 kg', price: 210000 }], payments: [{ date: addDays(-9), amount: 100000 }], due: addDays(14) }
    ] },
    { nom: 'Ousmane Diallo', quartier: 'Dixinn', tel: '622 45 67 89', debts: [
      { date: addDays(-25), items: [{ label: 'Tomates (caisse)', price: 85000 }, { label: 'Oignons (sac)', price: 65000 }], payments: [{ date: addDays(-18), amount: 150000 }], due: null }
    ] }
  ];
  ex.forEach((c) => {
    state.clients.push({
      id: uid(), example: true, nom: c.nom, quartier: c.quartier, tel: c.tel,
      debts: c.debts.map((d) => ({ id: uid(), date: d.date, items: d.items, payments: d.payments, due: d.due }))
    });
  });
  save();
}
