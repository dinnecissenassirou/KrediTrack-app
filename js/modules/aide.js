// KrediTrack : aide (questions fréquentes, contact, confidentialité, conditions).

import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { t } from '../core/i18n.js';
import { APP_VERSION, SUPPORT, LEGAL_URL } from '../config.js';
import { whatsapp } from '../core/native.js';
import { copyText, subbar, toast } from '../ui/components.js';
import { enabled, syncState } from '../core/sync.js';
import { supportBlock } from '../ui/support.js';

function qa(q, a) {
  return h('details', { class: 'glass setrow' },
    h('summary', {}, h('span', { class: 'setico' }, icon('help')), h('span', {}, q), h('span', { class: 'chev' }, icon('chev'))),
    h('div', { class: 'setbody' }, h('p', {}, a)));
}

function support() {
  const c = (enabled() && syncState().config && syncState().config.support) || {};
  return { entreprise: c.entreprise || SUPPORT.entreprise, email: c.email || SUPPORT.email, whatsapp: c.whatsapp || SUPPORT.whatsapp, pays: c.pays || SUPPORT.pays };
}

function contactBlock() {
  const SUPPORT = support();
  const rows = [];
  if (SUPPORT.entreprise) rows.push(h('li', {}, h('span', {}, t('Édité par')), h('strong', {}, SUPPORT.entreprise)));
  if (SUPPORT.pays) rows.push(h('li', {}, h('span', {}, t('Pays')), h('strong', {}, SUPPORT.pays)));
  if (SUPPORT.email) rows.push(h('li', {}, h('span', {}, t('E-mail')), h('button', { type: 'button', class: 'copybtn', onclick: () => copyText(SUPPORT.email, t('Copié')) }, icon('copy'), SUPPORT.email)));
  if (SUPPORT.whatsapp) rows.push(h('li', {}, h('span', {}, 'WhatsApp'), h('button', { type: 'button', class: 'btn small', onclick: async () => { if (await whatsapp(SUPPORT.whatsapp, t('Bonjour, j’ai une question sur KrediTrack.')) === false) toast(t('Impossible d’ouvrir l’application')); } }, icon('chat'), t('Écrire'))));
  if (!rows.length) return null;
  return h('section', { class: 'glass panel' }, h('h3', {}, t('Nous contacter')), h('ul', { class: 'aboutlist' }, rows));
}

function privacy() {
  if (!enabled()) return [
    h('p', {}, t('KrediTrack garde tes données (clients, dettes, paiements et informations d’inscription) uniquement sur ton téléphone. Nous ne les recevons pas, ne les vendons pas et ne les partageons pas.')),
    h('p', {}, t('Les notifications sont programmées sur ton téléphone. Quand tu envoies un message par WhatsApp ou SMS, c’est toi qui l’envoies depuis ton application.')),
    h('p', {}, t('Tu peux effacer toutes tes données à tout moment en te déconnectant (Profil → Compte en ligne) ou en désinstallant l’application. Si une version en ligne (compte, synchronisation) est ajoutée un jour, cette page sera mise à jour et tu seras informé.'))];
  return [
    h('p', {}, t('KrediTrack marche sans internet. Quand tu as une connexion, une copie de ton cahier (clients, dettes, paiements) et de tes informations d’inscription est gardée sur nos serveurs, pour que tu puisses la retrouver sur un autre téléphone. Nous ne vendons pas ces données et ne les partageons pas.')),
    h('p', {}, t('L’équipe KrediTrack voit des statistiques d’utilisation (nombre de clients, de dettes et de paiements, dernière visite), mais pas le contenu de ton cahier : ni les noms de tes clients, ni les montants.')),
    h('p', {}, t('Tu peux supprimer ton compte en ligne à tout moment : Profil → Compte en ligne. Tes données en ligne sont alors effacées après 30 jours.'))];
}

function render() {
  return [
    subbar(t('Aide'), 'profil'),
    contactBlock(),
    supportBlock(),
    h('h2', {}, t('Questions fréquentes')),
    qa(t('Comment ajouter une dette ?'), t('Appuie sur le bouton orange « Ajouter » en bas de l’écran, puis remplis les 3 étapes : le client, les marchandises avec leurs prix, et la somme déjà payée avec la date d’échéance.')),
    qa(t('KrediTrack marche-t-elle sans internet ?'), t('Oui, entièrement. Tout est gardé sur ton téléphone. Internet n’est utile que pour envoyer un message WhatsApp ou SMS à un client.')),
    qa(t('Comment envoyer un rappel à un client ?'), t('Ouvre la fiche du client et appuie sur « Rappeler », ou va sur « À relancer » depuis l’accueil. Tu peux modifier le message avant de l’envoyer par WhatsApp ou SMS.')),
    qa(t('Comment ne pas perdre mes données ?'), t('Fais une sauvegarde régulière dans Profil → Sauvegarde et restauration, et garde le fichier en lieu sûr. L’application garde aussi des copies automatiques des 7 derniers jours, et ce que tu supprimes reste 30 jours dans la corbeille.')),
    qa(t('J’ai changé de téléphone, que faire ?'), t('Sur l’ancien téléphone, fais une sauvegarde et envoie le fichier à toi-même. Sur le nouveau, installe KrediTrack puis Profil → Sauvegarde et restauration → Importer une sauvegarde.')),
    qa(t('J’ai oublié mon code secret.'), t('Sur l’écran du code, appuie sur « Code oublié ? ». Le cahier du téléphone sera effacé, puis tu pourras restaurer ta dernière sauvegarde. C’est pourquoi il faut sauvegarder souvent.')),
    h('h2', {}, t('Confidentialité')),
    h('section', { class: 'glass panel legal' }, privacy(),
      h('p', {}, h('a', { href: LEGAL_URL + 'privacy.html', target: '_blank', rel: 'noopener' }, t('Politique de confidentialité complète'))),
      h('p', {}, h('a', { href: LEGAL_URL + 'terms.html', target: '_blank', rel: 'noopener' }, t('Conditions d’utilisation complètes'))),
      enabled() ? h('p', {}, h('a', { href: LEGAL_URL + 'privacy.html#supprimer-fr', target: '_blank', rel: 'noopener' }, t('Supprimer mon compte et mes données'))) : null),
    h('h2', {}, t('Conditions d’utilisation')),
    h('section', { class: 'glass panel legal' },
      h('p', {}, t('KrediTrack t’aide à noter les dettes de tes clients. Les montants sont ceux que tu écris : vérifie-les toujours. Tu es responsable de tes sauvegardes et de la confidentialité de ton téléphone.')),
      h('p', {}, t('L’application est fournie telle quelle, sans garantie de résultat.'))),
    h('p', { class: 'muted small center' }, 'KrediTrack · v' + APP_VERSION)
  ];
}

export default {
  id: 'aide',
  routes: [{ path: 'aide', tab: 'profil', render }]
};
