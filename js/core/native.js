// KrediTrack : tout ce qui touche au téléphone (WhatsApp, SMS, appel, partage, notifications, empreinte).
// Dans l'application des boutiques, on utilise les « plugins » Capacitor.
// Dans Chrome (version de test), on se rabat sur des solutions simples, ou on cache la fonction.

function cap() { return window.Capacitor; }
export function isNative() { const c = cap(); return !!(c && c.isNativePlatform && c.isNativePlatform()); }
export function platform() { return isNative() && cap().getPlatform ? cap().getPlatform() : 'web'; }
function plugin(name) { const c = cap(); return isNative() && c.Plugins ? c.Plugins[name] || null : null; }

/* ----- ouvrir un lien (WhatsApp, SMS, téléphone) ----- */
async function openUrl(url) {
  const launcher = plugin('AppLauncher');
  if (launcher) { await launcher.openUrl({ url }); return true; }
  if (/^https?:/.test(url)) { window.open(url, '_blank', 'noopener'); return true; }
  window.location.href = url;
  return true;
}

/** Ouvre WhatsApp avec un message prêt. `tel` : numéro avec indicatif, chiffres seulement. */
export async function whatsapp(tel, text) {
  const q = encodeURIComponent(text);
  const web = 'https://wa.me/' + tel + '?text=' + q;
  if (isNative() && plugin('AppLauncher')) {
    try { await openUrl('whatsapp://send?phone=' + tel + '&text=' + q); return true; } catch (e) { /* WhatsApp absent : on essaie le lien web */ }
    try { await openUrl(web); return true; } catch (e) { return false; }
  }
  return openUrl(web);
}
/** Ouvre l'application SMS avec un message prêt. */
export async function sms(tel, text) {
  const sep = platform() === 'ios' ? '&' : '?';
  try { return await openUrl('sms:' + (tel ? '+' + tel : '') + sep + 'body=' + encodeURIComponent(text)); } catch (e) { return false; }
}
/** Ouvre le clavier d'appel avec le numéro. */
export async function call(tel) {
  try { return await openUrl('tel:' + (tel ? '+' + tel : '')); } catch (e) { return false; }
}

/** Partage un texte (menu de partage du téléphone). Rend 'shared', 'copied' ou 'failed'. */
export async function shareText(title, text) {
  try {
    const sh = plugin('Share');
    if (sh) { await sh.share({ title, text, dialogTitle: title }); return 'shared'; }
    if (navigator.share) { await navigator.share({ title, text }); return 'shared'; }
  } catch (e) {
    if (e && /cancel|abort/i.test(String(e.name || e.message || e))) return 'shared';
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch (e) { return 'failed'; }
}

/** Enregistre un fichier de sauvegarde. Rend 'saved' (dossier Documents + partage) ou 'downloaded'. */
export async function saveBackupFile(filename, text) {
  const fs = plugin('Filesystem');
  const sh = plugin('Share');
  if (fs) {
    try {
      const r = await fs.writeFile({ path: filename, data: text, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
      if (sh && r && r.uri) { try { await sh.share({ title: filename, url: r.uri, dialogTitle: filename }); } catch (e) { /* l'utilisateur a fermé le menu */ } }
      return 'saved';
    } catch (e) { /* on essaie le téléchargement simple */ }
  }
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  return 'downloaded';
}

/* ----- notifications (marchent sans internet) ----- */
export function notificationsAvailable() { return !!plugin('LocalNotifications'); }
export async function requestNotifications() {
  const ln = plugin('LocalNotifications');
  if (!ln) return false;
  try {
    let p = await ln.checkPermissions();
    if (p.display !== 'granted') p = await ln.requestPermissions();
    return p.display === 'granted';
  } catch (e) { return false; }
}
export async function notificationsGranted() {
  const ln = plugin('LocalNotifications');
  if (!ln) return false;
  try { return (await ln.checkPermissions()).display === 'granted'; } catch (e) { return false; }
}
/** Remplace toutes les notifications prévues par la liste donnée : [{ id, title, body, at?: Date, on?: {...} }]. */
export async function replaceNotifications(list) {
  const ln = plugin('LocalNotifications');
  if (!ln) return false;
  try {
    const pending = await ln.getPending();
    if (pending.notifications && pending.notifications.length) await ln.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    if (list.length) {
      await ln.schedule({
        notifications: list.map((n) => ({
          id: n.id, title: n.title, body: n.body,
          schedule: n.at ? { at: n.at, allowWhileIdle: true } : { on: n.on, allowWhileIdle: true }
        }))
      });
    }
    return true;
  } catch (e) { return false; }
}

/* ----- empreinte digitale / visage ----- */
function bio() { return plugin('BiometricAuthNative') || plugin('BiometricAuth'); }
export async function biometricAvailable() {
  const b = bio();
  if (!b) return false;
  try { const r = await b.checkBiometry(); return !!r.isAvailable; } catch (e) { return false; }
}
/** Demande l'empreinte. Rend vrai si c'est bon. */
export async function biometricCheck(reason) {
  const b = bio();
  if (!b) return false;
  try { await b.authenticate({ reason, cancelTitle: '✕', allowDeviceCredential: false }); return true; } catch (e) { return false; }
}
