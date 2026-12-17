// KrediTrack : synchronisation en ligne (facultative).
// Le téléphone reste le maître : l'application marche sans internet, et envoie ses changements
// au serveur dès qu'il y a une connexion. Aucune bibliothèque : de simples appels web.
//
// Si BACKEND.url est vide (js/config.js), rien de tout cela n'est actif.

import { BACKEND, APP_VERSION } from '../config.js';
import { getData, save, exportText, importText, cleanData, wipeAll } from './store.js';
import { mergeData, hashClients } from './merge.js';
import { platform } from './native.js';
import { today } from './utils.js';

const KEY = 'kredtrack-sync-v1';
const DEVICE_FIELDS = ['notifOn', 'notifHeure', 'biometrie', 'theme', 'themeV', 'lastBackup', 'relanceMsg'];

export const enabled = () => !!(BACKEND.url && BACKEND.key);

/* ----- état gardé sur le téléphone ----- */
let S = null;
function st() {
  if (S) return S;
  try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { S = null; }
  if (!S || typeof S !== 'object') S = {};
  return S;
}
function persist() { if (S && S.__off) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* tant pis */ } }
export function syncState() { return st(); }

let status = 'idle'; // idle | sync | offline | error
let lastError = '';
export const syncStatus = () => ({ status, lastError, lastSync: st().lastSync || 0, dirty: !!st().dirty });
function emit() { window.dispatchEvent(new Event('kredi-sync')); }

/* ----- appels web ----- */
class NetError extends Error { constructor(m) { super(m); this.offline = true; } }

async function http(path, { method = 'POST', body, token } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  let res;
  try {
    res = await fetch(BACKEND.url.replace(/\/$/, '') + path, {
      method, signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', apikey: BACKEND.key, Authorization: 'Bearer ' + (token || BACKEND.key) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (e) { throw new NetError('hors ligne'); } finally { clearTimeout(timer); }
  const txt = await res.text();
  let json = null;
  try { json = txt ? JSON.parse(txt) : null; } catch (e) { json = null; }
  if (!res.ok) {
    const err = new Error((json && (json.message || json.msg || json.error_description)) || ('HTTP ' + res.status));
    err.status = res.status;
    throw err;
  }
  return json;
}

function storeSession(j) {
  const s = st();
  s.session = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 60000 };
  persist();
}
async function token() {
  const s = st();
  if (s.session && s.session.exp > Date.now()) return s.session.access;
  if (s.session && s.session.refresh) {
    try {
      storeSession(await http('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.session.refresh } }));
      return st().session.access;
    } catch (e) { if (e.offline) throw e; /* session perdue : on en recrée une */ }
  }
  storeSession(await http('/auth/v1/signup', { body: { data: {} } })); // compte anonyme : pas de mot de passe
  return st().session.access;
}
async function rpc(name, args) {
  const go = async () => http('/rest/v1/rpc/' + name, { body: args || {}, token: await token() });
  try { return await go(); } catch (e) {
    if (e.status === 401) { st().session = null; return go(); }
    throw e;
  }
}
export { rpc as callBackend };

/* ----- application des données reçues ----- */
let muted = false;
let seq = 0;
function applyData(obj) {
  const old = getData().profile;
  const keep = {};
  DEVICE_FIELDS.forEach((k) => { keep[k] = old[k]; });
  muted = true;
  try {
    importText(JSON.stringify(obj));
    Object.assign(getData().profile, keep);
    save();
  } finally { muted = false; }
}
function localClean() { return JSON.parse(exportText()); }
function stats() {
  const d = getData();
  return {
    clients: d.clients.length,
    dettes: d.clients.reduce((n, c) => n + c.debts.length, 0),
    paiements: d.clients.reduce((n, c) => n + c.debts.reduce((m, x) => m + x.payments.length, 0), 0)
  };
}
function profileHash() { const p = getData().profile; return [p.gerant, p.tel, p.pays, p.lieu, p.boutique, p.langue, p.devise].join('|'); }

/* ----- un tour de synchronisation ----- */
async function cycle(depth = 0) {
  const s = st();
  const info = await rpc('app_state', { p_version: APP_VERSION, p_platform: platform() });
  s.config = info.config; s.annonces = info.annonces || []; s.recovery = info.recovery || null;
  const d = getData();

  if (!info.merchant) {
    s.merchantId = null; s.merchant = null; s.plan = null;
    if (!d.profile.inscrit || depth > 0) { persist(); return; }
    const p = d.profile;
    if (s.telBloque && s.telBloque === profileHash()) { persist(); return; } // même numéro déjà refusé : on ne réessaie pas
    try {
      await rpc('register_merchant', {
        p_nom: p.gerant, p_tel: p.tel, p_pays: p.pays, p_ville: p.lieu, p_boutique: p.boutique,
        p_langue: p.langue || 'fr', p_devise: p.devise, p_ref: s.refCode || null
      });
    } catch (e) {
      if (/numero_existe/.test(e.message || '')) { s.telBloque = profileHash(); persist(); emit(); return; }
      throw e;
    }
    s.telBloque = null;
    s.rev = 0; s.dirty = true; s.profileHash = profileHash(); persist();
    return cycle(depth + 1);
  }

  const m = info.merchant;
  s.merchant = m; s.plan = info.plan; s.planAt = Date.now();
  const first = s.merchantId !== m.id;
  s.merchantId = m.id;

  if (first) { // nouveau téléphone (récupération) ou premier envoi
    const pulled = await rpc('sync_pull', { p_merchant: m.id });
    if (pulled.data) {
      const remote = JSON.parse(JSON.stringify(pulled.data));
      const hasLocal = d.clients.length > 0;
      const rc = importable(remote);
      applyData(hasLocal ? mergeData(localClean(), rc) : remote);
      s.rev = pulled.rev; s.dirty = hasLocal; s.base = hashClients(rc);
    } else { s.rev = 0; s.dirty = true; }
    if (!getData().profile.inscrit) { // compte retrouvé sans cahier : on reprend les infos d'inscription
      const p = getData().profile;
      Object.assign(p, { gerant: m.nom, tel: m.tel, pays: m.pays, lieu: m.ville, boutique: m.boutique, inscrit: true, inscritLe: today() });
      muted = true; try { save(); } finally { muted = false; }
    }
    s.profileHash = profileHash();
    persist();
  } else if (info.rev > s.rev && !s.dirty) { // un autre téléphone a changé le cahier
    const pulled = await rpc('sync_pull', { p_merchant: m.id });
    if (pulled.data) { applyData(pulled.data); s.rev = pulled.rev; s.base = hashClients(importable(pulled.data)); }
  }

  if (s.profileHash !== profileHash()) {
    const p = getData().profile;
    await rpc('update_profile', {
      p_merchant: m.id, p_nom: p.gerant, p_tel: p.tel, p_pays: p.pays, p_ville: p.lieu,
      p_boutique: p.boutique, p_langue: p.langue || 'fr', p_devise: p.devise
    });
    s.profileHash = profileHash();
  }

  if (s.dirty || info.rev > s.rev) {
    const mark = seq;
    let payload = localClean();
    let r = await rpc('sync_push', { p_merchant: m.id, p_base: s.rev, p_data: payload, p_stats: stats() });
    for (let k = 0; r.conflict && k < 3; k++) {
      const remote = importable(r.data);
      applyData(mergeData(localClean(), remote, s.base));
      s.rev = r.rev; s.base = hashClients(remote);
      payload = localClean();
      r = await rpc('sync_push', { p_merchant: m.id, p_base: s.rev, p_data: payload, p_stats: stats() });
    }
    if (r.ok) { s.rev = r.rev; s.base = hashClients(importable(payload)); if (mark === seq) s.dirty = false; }
  }
  s.lastSync = Date.now();
  persist();
}

const importable = (remote) => cleanData(remote);

let running = false, again = false;
export async function syncNow() {
  if (!enabled()) return false;
  if (running) { again = true; return false; }
  running = true; status = 'sync'; emit();
  let ok = false;
  try { await cycle(); status = 'idle'; lastError = ''; ok = true; }
  catch (e) { status = e.offline ? 'offline' : 'error'; lastError = e.message || ''; }
  finally {
    running = false; emit();
    if (again) { again = false; setTimeout(syncNow, 800); }
  }
  return ok;
}

/* ----- déclencheurs ----- */
let timer;
export function startSync() {
  if (!enabled()) return;
  window.addEventListener('kredi-saved', () => {
    if (muted) return;
    seq++; st().dirty = true; persist();
    clearTimeout(timer); timer = setTimeout(syncNow, 4000);
  });
  window.addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  setInterval(() => { if (!document.hidden) syncNow(); }, 5 * 60 * 1000);
  window.addEventListener('error', (ev) => reportError(ev && ev.message));
  syncNow();
}

let lastReport = 0;
function reportError(msg) {
  if (!enabled() || !msg || Date.now() - lastReport < 60000) return;
  lastReport = Date.now();
  rpc('report_error', { p_message: String(msg).slice(0, 200), p_version: APP_VERSION }).catch(() => {});
}

/* ----- actions demandées par les pages ----- */
/** Déconnexion : tout est d'abord envoyé au serveur, puis ce téléphone est vidé. Renvoie { unsynced: true } si des changements n'ont pas pu partir. */
export async function logout() {
  if (st().merchantId) {
    for (let i = 0; i < 3 && (st().dirty || status === 'sync'); i++) { await syncNow(); await new Promise((r) => setTimeout(r, 600)); }
    if (st().dirty) return { unsynced: true };
  }
  S = { __off: true }; // on n'écrit plus rien de l'ancien compte
  await wipeAll();
  location.replace(location.pathname);
  return { ok: true };
}
/** Vrai si le numéro de ce téléphone appartient déjà à un autre compte en ligne. */
export const telConflict = () => enabled() && !!st().telBloque && !st().merchantId;
export function setReferral(code) { st().refCode = String(code || '').trim().toUpperCase(); persist(); }

/** Demande au serveur si ce numéro a déjà un compte (oui ou non). Lance une erreur « offline » sans internet. */
export async function phoneTaken(tel, pays) {
  const r = await rpc('phone_taken', { p_tel: tel, p_pays: pays || 'GN' });
  return r === true;
}

/** Récupération de compte sur un nouveau téléphone. Lance une erreur si pas de connexion. */
export async function requestRecovery(info) {
  await rpc('request_recovery', { p_nom: info.nom, p_tel: info.tel, p_pays: info.pays, p_ville: info.ville });
  return checkRecovery();
}
export async function checkRecovery() {
  const info = await rpc('app_state', { p_version: APP_VERSION, p_platform: platform() });
  if (info.merchant) { await syncNow(); return 'ok'; }
  return info.recovery ? info.recovery.etat : null;
}

export const requestDeletion = () => rpc('request_deletion', { p_merchant: st().merchantId }).then(syncNow);
export const cancelDeletion = () => rpc('cancel_deletion', { p_merchant: st().merchantId }).then(syncNow);
export const sendTicket = (sujet, texte) => rpc('create_ticket', { p_merchant: st().merchantId, p_sujet: sujet, p_texte: texte });
export const replyTicket = (id, texte) => rpc('reply_ticket', { p_ticket: id, p_texte: texte });
export const myTickets = () => rpc('my_tickets', { p_merchant: st().merchantId });
export const declarePayment = (operateur, ref, montant) => rpc('declare_payment', { p_merchant: st().merchantId, p_operateur: operateur, p_ref: ref, p_montant: montant });

/* ----- abonnement vu par l'application ----- */
/** Vrai si le cahier doit rester en lecture seule (abonnement expiré). Marche hors ligne grâce à la période de grâce. */
export function readOnly() {
  const s = st();
  if (!enabled() || !s.plan) return false;
  if (s.merchant && s.merchant.status === 'suspendu') return true;
  if (s.plan.etat === 'lecture_seule') return true;
  const grace = (s.config && s.config.grace_jours) || 30;
  if (s.plan.jusqu_au && s.plan.etat !== 'libre') {
    const end = new Date(s.plan.jusqu_au + 'T00:00:00').getTime() + grace * 86400000;
    if (Date.now() > end) return true;
  }
  return false;
}
export function planLimit() { const s = st(); return enabled() && s.plan && s.plan.max_clients ? s.plan.max_clients : Infinity; }
