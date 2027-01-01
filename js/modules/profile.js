// KrediTrack : profil et réglages (infos du commerçant, langue, monnaie, rappels, messages, sécurité, sauvegarde, aide).

import { h, avatarEl } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { go, refresh } from '../core/router.js';
import { t, LANGS, getLang, setLang } from '../core/i18n.js';
import {
  getData, save, setDevise, exportText, importText, markBackup, removeExamples, storageOk,
  listSnapshots, restoreSnapshot
} from '../core/store.js';
import { totals } from '../core/domain.js';
import { today, num, relDays, fmtDate } from '../core/utils.js';
import { applyTheme } from '../core/theme.js';
import { canInstall, promptInstall, isStandalone, offlineReady } from '../core/pwa.js';
import { hasPin, removePin } from '../core/lock.js';
import { createPin, verifyPin } from '../ui/lock.js';
import { countryName } from '../ui/onboarding.js';
import { defaultReminderTemplate } from '../core/contact.js';
import { APP_VERSION, CURRENCIES, COUNTRIES, CURRENCY, currencyName } from '../config.js';
import { isNative, notificationsAvailable, requestNotifications, biometricAvailable, biometricCheck, saveBackupFile } from '../core/native.js';
import { reschedule } from '../core/notify.js';
import { pushSupported, pushActive, enablePush, disablePush } from '../core/push.js';
import { toast, copyText, twoStep, field, subbar, storageWarning } from '../ui/components.js';
import { accountBlock } from '../ui/account.js';
import { enabled as syncEnabled } from '../core/sync.js';

function settingRow(iconName, title, body) {
  return h('details', { class: 'glass setrow' },
    h('summary', {}, h('span', { class: 'setico' }, icon(iconName)), h('span', {}, title), h('span', { class: 'chev' }, icon('chev'))),
    h('div', { class: 'setbody' }, body));
}
function linkRow(iconName, title, path, badge) {
  return h('button', { type: 'button', class: 'glass setrow setlink', onclick: () => go(path) },
    h('span', { class: 'setico' }, icon(iconName)), h('span', {}, title), badge ? h('span', { class: 'badge' }, String(badge)) : null, h('span', { class: 'chev' }, icon('chev')));
}
function save2(msg) { save(); toast(msg); refresh(); }

/* ----- infos du commerçant ----- */
function infoForm(data) {
  const p = data.profile;
  const nom = h('input', { id: 'p-gerant', type: 'text', autocomplete: 'name', value: p.gerant, placeholder: t('Ex. Ibrahima Diallo') });
  const tel = h('input', { id: 'p-tel', type: 'tel', inputmode: 'tel', autocomplete: 'tel', value: p.tel, placeholder: t('Ex. 620 12 34 56') });
  const pays = h('select', { id: 'p-pays' }, COUNTRIES.map((c) => h('option', { value: c[0] }, countryName(c[0]) + (c[1] ? ' (+' + c[1] + ')' : ''))));
  pays.value = p.pays;
  const lieu = h('input', { id: 'p-lieu', type: 'text', autocomplete: 'off', value: p.lieu, placeholder: t('Ex. Conakry, Ratoma') });
  const boutique = h('input', { id: 'p-boutique', type: 'text', autocomplete: 'off', value: p.boutique, placeholder: t('Ex. Boutique Diallo') });
  return h('form', {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      Object.assign(data.profile, { gerant: nom.value.trim(), tel: tel.value.trim(), pays: pays.value, lieu: lieu.value.trim(), boutique: boutique.value.trim() });
      save2(t('Profil enregistré'));
    }
  },
  field('p-gerant', t('Nom complet'), nom), field('p-tel', t('Numéro de téléphone'), tel,
    t('Ce numéro est écrit à la fin des messages envoyés à tes clients.')),
  field('p-pays', t('Pays'), pays, t('Sert à écrire les numéros de tes clients pour WhatsApp et SMS.')),
  field('p-lieu', t('Lieu où tu habites (ville, quartier)'), lieu), field('p-boutique', t('Nom de ton commerce (facultatif)'), boutique),
  h('div', { class: 'formactions' }, h('button', { type: 'submit', class: 'btn' }, t('Enregistrer'))));
}

/* ----- langue ----- */
function langBlock(data) {
  return h('div', { class: 'setgroup' },
    h('div', { class: 'seg three glass', role: 'group', 'aria-label': t('Langue') }, LANGS.map((l) =>
      h('button', {
        type: 'button', lang: l[0], 'aria-pressed': getLang() === l[0] ? 'true' : 'false',
        onclick: () => { setLang(l[0]); data.profile.langue = l[0]; save(); window.dispatchEvent(new Event('kredi-lang')); }
      }, l[1]))));
}

/* ----- monnaie ----- */
function currencyBlock(data) {
  const sel = h('select', { id: 'p-devise', 'aria-label': t('Monnaie') }, CURRENCIES.map((c) => h('option', { value: c[0] }, t(c[1]))));
  sel.value = data.profile.devise;
  return h('div', { class: 'setgroup' },
    h('p', { class: 'muted small' }, t('La monnaie change seulement le nom affiché : les montants déjà enregistrés ne sont pas convertis.')),
    field('p-devise', t('Monnaie'), sel),
    h('div', { class: 'formactions' }, h('button', { type: 'button', class: 'btn', onclick: () => { setDevise(sel.value); toast(t('Monnaie changée')); refresh(); } }, t('Enregistrer'))));
}

/* ----- rappels et notifications ----- */
function alertBlock(data) {
  const p = data.profile;
  const alerte = h('input', { id: 'p-alerte', type: 'text', inputmode: 'numeric', autocomplete: 'off', value: String(p.alerte) });
  const heure = h('select', { id: 'p-heure', 'aria-label': t('Heure') }, Array.from({ length: 24 }, (_, i) => h('option', { value: String(i) }, String(i).padStart(2, '0') + ' h')));
  heure.value = String(p.notifHeure);
  const err = h('p', { class: 'err', role: 'alert' });
  const pushPart = pushSupported() ? (() => {
    const cb = h('input', { type: 'checkbox', id: 'p-push', onchange: async (e) => {
      if (e.target.checked) {
        const r = await enablePush();
        if (r !== 'ok') { e.target.checked = false; toast(r === 'denied' ? t('Notifications refusées. Autorise-les dans les réglages du téléphone.') : t('Impossible d’activer les notifications pour le moment.')); return; }
        toast(t('Notifications activées'));
      } else { await disablePush(); toast(t('Notifications désactivées')); }
    } });
    pushActive().then((on) => { cb.checked = on; });
    return h('label', { class: 'switchrow' }, cb, h('span', {}, t('Recevoir les annonces de KrediTrack en notification')));
  })() : null;
  const notifPart = notificationsAvailable()
    ? [h('label', { class: 'switchrow' },
      h('input', { type: 'checkbox', id: 'p-notif', checked: p.notifOn, onchange: async (e) => {
        if (e.target.checked) {
          const ok = await requestNotifications();
          if (!ok) { e.target.checked = false; toast(t('Notifications refusées. Autorise-les dans les réglages du téléphone.')); return; }
        }
        p.notifOn = e.target.checked; save(); await reschedule(getData());
        toast(p.notifOn ? t('Notifications activées') : t('Notifications désactivées'));
      } }),
      h('span', {}, t('Me prévenir le matin des jours d’échéance'))),
    field('p-heure', t('Heure de la notification'), heure)]
    : [h('p', { class: 'muted small' }, t('Les notifications marchent dans l’application installée depuis Google Play ou l’App Store.'))];
  return h('form', {
    novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      const a = num(alerte.value);
      if (a < 1 || a > 30) { err.textContent = t('Choisis un nombre de jours entre 1 et 30.'); alerte.focus(); return; }
      p.alerte = a; p.notifHeure = Number(heure.value);
      save(); await reschedule(getData()); toast(t('Rappel enregistré')); refresh();
    }
  },
  field('p-alerte', t('Prévenir combien de jours avant l’échéance ?'), alerte, t('Sert à remplir « À venir » sur l’accueil.')),
  pushPart, notifPart, err,
  h('div', { class: 'formactions' }, h('button', { type: 'submit', class: 'btn' }, t('Enregistrer'))));
}

/* ----- message de rappel ----- */
function messageBlock(data) {
  const p = data.profile;
  const ta = h('textarea', { id: 'p-msg', class: 'msgbox', rows: '5', placeholder: defaultReminderTemplate(false, true) });
  ta.value = p.relanceMsg;
  return h('div', { class: 'setgroup' },
    h('p', { class: 'muted small' }, t('Écris le message envoyé à tes clients pour un rappel. Laisse vide pour garder le message habituel.')),
    h('p', { class: 'muted small' }, t('Mots utiles : {nom} (prénom du client), {reste} (somme due), {echeance} (date), {boutique} (ton commerce), {tel} (ton numéro).')),
    ta,
    h('div', { class: 'formactions' },
      h('button', { type: 'button', class: 'btn', onclick: () => { p.relanceMsg = ta.value.trim(); save(); toast(t('Message enregistré')); } }, t('Enregistrer')),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => { ta.value = ''; p.relanceMsg = ''; save(); toast(t('Message habituel rétabli')); } }, t('Message habituel'))));
}

/* ----- apparence ----- */
function themeBlock(data) {
  const options = [['auto', t('Auto')], ['light', t('Clair')], ['dark', t('Sombre')]];
  return h('div', { class: 'setgroup' },
    h('p', { class: 'muted small' }, t('« Auto » suit le réglage de ton téléphone.')),
    h('div', { class: 'seg three glass', role: 'group', 'aria-label': t('Thème') }, options.map((o) =>
      h('button', {
        type: 'button', 'aria-pressed': data.profile.theme === o[0] ? 'true' : 'false',
        onclick: () => { data.profile.theme = o[0]; save(); applyTheme(o[0]); refresh(); }
      }, o[1]))));
}

/* ----- sécurité : code secret + empreinte ----- */
function securityBlock(data) {
  const on = hasPin();
  const bioBox = h('div');
  if (on) {
    biometricAvailable().then((ok) => {
      if (!ok) return;
      bioBox.append(h('label', { class: 'switchrow' },
        h('input', { type: 'checkbox', id: 'p-bio', checked: data.profile.biometrie, onchange: async (e) => {
          if (e.target.checked && !(await biometricCheck(t('Activer l’empreinte')))) { e.target.checked = false; return; }
          data.profile.biometrie = e.target.checked; save(); toast(e.target.checked ? t('Empreinte activée') : t('Empreinte désactivée'));
        } }),
        h('span', {}, t('Ouvrir avec l’empreinte digitale'))));
    });
  }
  return h('div', { class: 'setgroup' },
    h('p', { class: 'muted small' }, on
      ? t('Un code est demandé à chaque ouverture, et quand tu reviens sur l’application après 30 secondes.')
      : t('Protège ton cahier avec un code de 4 chiffres, demandé à chaque ouverture.')),
    h('p', { class: 'muted small' }, t('Ce code empêche un curieux d’ouvrir l’application. Garde-le en tête : le seul moyen de le retrouver est d’effacer le cahier.')),
    h('div', { class: 'actions' },
      on ? h('button', { type: 'button', class: 'btn small', onclick: () => verifyPin((ok) => { if (ok) createPin((done) => { if (done) { toast(t('Code changé')); refresh(); } }); }) }, t('Changer le code'))
        : h('button', { type: 'button', class: 'btn small', onclick: () => createPin((done) => { if (done) { toast(t('Code secret activé')); refresh(); } }) }, t('Activer le code secret')),
      on ? h('button', { type: 'button', class: 'btn danger small', onclick: () => verifyPin((ok) => { if (ok) { removePin(); data.profile.biometrie = false; save(); toast(t('Code retiré')); refresh(); } }) }, t('Retirer le code')) : null),
    bioBox);
}

/* ----- sauvegarde ----- */
async function downloadBackup() {
  const r = await saveBackupFile('kreditrack-' + today() + '.json', exportText());
  markBackup();
  toast(r === 'saved' ? t('Sauvegarde enregistrée') : t('Sauvegarde téléchargée'));
  refresh();
}

function backupBlock(data) {
  const last = data.profile.lastBackup;
  const fileIn = h('input', {
    id: 'file-import', type: 'file', accept: '.json,application/json,text/plain', class: 'hidden-file', 'aria-label': t('Choisir un fichier de sauvegarde'),
    onchange: async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        importText(await f.text());
        const d = getData();
        applyTheme(d.profile.theme); setLang(d.profile.langue || getLang());
        toast(t('Sauvegarde restaurée'));
        window.dispatchEvent(new Event('kredi-lang'));
      } catch (err) { toast(t('Ce fichier n’est pas une sauvegarde KrediTrack')); }
      e.target.value = '';
    }
  });
  const ta = h('textarea', { id: 'sauvegarde', 'aria-label': t('Texte de sauvegarde'), placeholder: t('Colle ici un texte de sauvegarde pour le restaurer') });
  const msg = h('p', { class: 'err', role: 'alert' });
  const snaps = h('ul', { class: 'snaplist' });
  listSnapshots().then((list) => {
    if (!list.length) { snaps.replaceWith(h('p', { class: 'muted small' }, t('Pas encore de copie automatique.'))); return; }
    list.forEach((s) => snaps.append(h('li', {},
      h('span', {}, fmtDate(s.date) + ' · ' + t('{n} clients', { n: s.clients })),
      twoStep(t('Restaurer'), t('Confirmer'), async () => { await restoreSnapshot(s.key); toast(t('Copie restaurée')); refresh(); }, 'btn danger small'))));
  });
  return h('div', { class: 'setgroup' },
    h('p', { class: 'muted small' }, last ? t('Dernière sauvegarde : {quand}.', { quand: relDays(last) }) : t('Tu n’as pas encore fait de sauvegarde.')),
    h('p', { class: 'muted small' }, t('Le fichier de sauvegarde contient tout ton cahier. Garde-le en lieu sûr (WhatsApp, e-mail, Documents…). Un rappel arrive chaque semaine.')),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn small', onclick: downloadBackup }, icon('download'), t('Faire une sauvegarde')),
      twoStep(t('Importer une sauvegarde'), t('Remplacer mes données'), () => fileIn.click(), 'btn danger small')),
    fileIn,
    h('p', { class: 'subtitle mt' }, t('Copies automatiques (7 derniers jours)')),
    snaps,
    h('p', { class: 'subtitle mt' }, t('Par texte')),
    ta,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn ghost small', onclick: () => { ta.value = exportText(); markBackup(); copyText(ta.value, t('Sauvegarde copiée')); } }, icon('copy'), t('Copier la sauvegarde')),
      twoStep(t('Restaurer le texte'), t('Remplacer mes données'), () => {
        msg.textContent = '';
        try { importText(ta.value); const d = getData(); applyTheme(d.profile.theme); setLang(d.profile.langue || getLang()); toast(t('Sauvegarde restaurée')); window.dispatchEvent(new Event('kredi-lang')); }
        catch (err) { msg.textContent = t('Ce texte n’est pas une sauvegarde valide.'); }
      }, 'btn danger small')),
    msg);
}

/* ----- à propos ----- */
function aboutBlock() {
  const offline = isNative() || offlineReady()
    ? h('span', { class: 'chip ok' }, h('i'), t('Prêt'))
    : h('span', { class: 'chip part' }, h('i'), t('Pas encore activé'));
  let install = null;
  if (!isNative()) {
    if (isStandalone()) install = h('span', { class: 'chip ok' }, h('i'), t('Installée'));
    else if (canInstall()) install = h('button', { type: 'button', class: 'btn small', onclick: async () => { await promptInstall(); refresh(); } }, t('Installer'));
    else install = h('span', { class: 'muted small' }, t('Menu du navigateur → Installer'));
  }
  return h('ul', { class: 'aboutlist' },
    h('li', {}, h('span', {}, t('Version')), h('strong', {}, APP_VERSION)),
    h('li', {}, h('span', {}, t('Fonctionne sans internet')), offline),
    install ? h('li', {}, h('span', {}, t('Installation sur le téléphone')), install) : null,
    h('li', {}, h('span', {}, t('Montants')), h('strong', {}, t(currencyName(CURRENCY)))),
    h('li', {}, h('span', {}, t('Données')), h('span', { class: 'muted small' }, syncEnabled() ? t('Sur ce téléphone, avec une copie en ligne') : t('Sur ce téléphone, jamais envoyées'))));
}

function render() {
  const data = getData();
  const p = data.profile;
  const tt = totals(data);
  const nDebts = data.clients.reduce((s, c) => s + c.debts.length, 0);
  const who = p.gerant || p.boutique || '?';
  const hasExamples = data.clients.some((c) => c.example);

  return [
    subbar(t('Profil'), 'accueil'),
    storageOk() ? null : storageWarning(),
    h('section', { class: 'profile glass' },
      h('div', { class: 'phead' }, avatarEl(who, true),
        h('div', { class: 'pinfo' }, h('h2', {}, p.gerant || t('Ton nom')),
          h('div', { class: 'line' }, icon('store'), h('span', {}, p.boutique || t('Ton commerce'))),
          p.lieu ? h('div', { class: 'line' }, icon('pin'), h('span', {}, p.lieu + (p.pays && p.pays !== 'XX' ? ', ' + countryName(p.pays) : ''))) : null,
          p.tel ? h('div', { class: 'line' }, icon('phone'), h('span', { class: 'tel' }, p.tel)) : null))),
    h('div', { class: 'tiles' },
      h('div', { class: 'tile glass' }, h('strong', {}, String(data.clients.length)), h('span', {}, t('Clients'))),
      h('div', { class: 'tile glass' }, h('strong', {}, String(nDebts)), h('span', {}, t('Dettes'))),
      h('div', { class: 'tile glass' }, h('strong', {}, Math.round(tt.rate) + '%'), h('span', {}, t('Récupéré')))),
    h('h2', {}, t('Réglages du compte')),
    settingRow('user', t('Mes informations'), infoForm(data)),
    settingRow('globe', t('Langue'), langBlock(data)),
    settingRow('wallet', t('Monnaie'), currencyBlock(data)),
    settingRow('bell', t('Rappels et notifications'), alertBlock(data)),
    settingRow('chat', t('Message de rappel'), messageBlock(data)),
    settingRow('sun', t('Apparence'), themeBlock(data)),
    settingRow('lock', t('Sécurité'), securityBlock(data)),
    accountBlock() ? settingRow('globe', t('Compte en ligne'), accountBlock()) : null,
    settingRow('download', t('Sauvegarde et restauration'), backupBlock(data)),
    linkRow('trash', t('Corbeille'), 'corbeille', data.trash.length || null),
    linkRow('help', t('Aide et confidentialité'), 'aide'),
    h('h2', {}, t('À propos de KrediTrack')),
    h('section', { class: 'glass panel' }, aboutBlock()),
    hasExamples ? h('h2', {}, t('Mes données')) : null,
    hasExamples ? h('section', { class: 'glass panel' },
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost small', onclick: () => { removeExamples(); toast(t('Exemples effacés')); refresh(); } }, t('Effacer les clients d’exemple')))) : null
  ];
}

export default {
  id: 'profile',
  routes: [{ path: 'profil', tab: 'profil', render }]
};
