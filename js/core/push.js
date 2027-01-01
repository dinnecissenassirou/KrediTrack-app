// KrediTrack : notifications qui arrivent même quand l'application est fermée (Web Push).
// Le téléphone s'inscrit auprès du serveur ; le serveur envoie ensuite les messages (récupération confirmée, annonces…).

import { callBackend, enabled as syncEnabled } from './sync.js';
import { isNative } from './native.js';

/** Vrai si ce navigateur sait recevoir des notifications à distance (pas dans l'application Android native). */
export function pushSupported() {
  try { return syncEnabled() && !isNative() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  catch (e) { return false; }
}
/** 'granted', 'denied' ou 'default' (pas encore demandé). */
export function pushPermission() { try { return Notification.permission; } catch (e) { return 'denied'; } }

function keyBytes(b64u) {
  const p = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64u.length % 4)) % 4);
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
}

/**
 * Inscrit ce téléphone aux notifications. À appeler après un appui de la personne.
 * Rend 'ok', 'denied' (bloqué), 'unsupported' ou 'error'.
 */
export async function enablePush() {
  if (!pushSupported()) return 'unsupported';
  try {
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') return 'denied';
    const reg = await navigator.serviceWorker.ready;
    const key = await callBackend('push_public_key', {});
    if (!key) return 'error';
    const appKey = keyBytes(key);
    let sub = await reg.pushManager.getSubscription();
    if (sub) {
      const cur = sub.options && sub.options.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
      if (cur && (cur.length !== appKey.length || cur.some((v, i) => v !== appKey[i]))) { await sub.unsubscribe(); sub = null; }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
    const j = sub.toJSON();
    await callBackend('save_push', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_role: 'merchant' });
    return 'ok';
  } catch (e) { return 'error'; }
}

/** Vrai si ce téléphone est déjà inscrit aux notifications. */
export async function pushActive() {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return false;
    const reg = await navigator.serviceWorker.ready;
    return !!(await reg.pushManager.getSubscription());
  } catch (e) { return false; }
}

/** Arrête les notifications sur ce téléphone. */
export async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const ep = sub.endpoint;
      await sub.unsubscribe();
      try { await callBackend('remove_push', { p_endpoint: ep }); } catch (e) { /* le serveur nettoiera tout seul */ }
    }
    return true;
  } catch (e) { return false; }
}
