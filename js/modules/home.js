// KrediTrack : page Accueil (résumé du jour, client à relancer, dernières opérations).

import { h, avatarEl, ring } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { go, refresh } from '../core/router.js';
import { t, tn, locale } from '../core/i18n.js';
import { getData, loadExamples, removeExamples } from '../core/store.js';
import { totals, overview, recentEvents, balance, nextDue } from '../core/domain.js';
import { money, fmtNum, bigNum, fmtDate, dayDiff, lateText, relDays, capitalize } from '../core/utils.js';
import { CURRENCY } from '../config.js';
import { reminderText } from '../core/contact.js';
import { call } from '../core/native.js';
import { clientNumber } from '../core/contact.js';
import { toast, copyText, clientCard, sectionTitle, storageWarning } from '../ui/components.js';
import { sendSheet } from '../ui/send.js';
import { enabled as syncEnabled, syncState, telConflict } from '../core/sync.js';
import { isReadOnly } from '../core/plan.js';

const SEEN = 'kredtrack-annonces-vues';
function seenIds() { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch (e) { return []; } }
function markSeen(id) { try { localStorage.setItem(SEEN, JSON.stringify(seenIds().concat(id).slice(-50))); } catch (e) { /* tant pis */ } }

/** Fait défiler lentement les cartes de droite à gauche, en boucle. S'arrête quand on touche. */
function marquee(el) {
  try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) { /* tant pis */ }
  const SPEED = 22; // pixels par seconde
  let pos = 0, last = 0, hold = 0, loopW = 0, rtl = false, tries = 0;
  const now = () => performance.now();
  const press = () => { hold = Infinity; };
  const release = () => { hold = now() + 2500; };
  el.addEventListener('pointerdown', press);
  el.addEventListener('touchstart', press, { passive: true });
  ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach((ev) => el.addEventListener(ev, release));
  el.addEventListener('wheel', () => { hold = now() + 2500; }, { passive: true });
  window.addEventListener('resize', () => { loopW = 0; });
  function measure() {
    const n = el.children.length / 2;
    rtl = getComputedStyle(el).direction === 'rtl';
    loopW = Math.abs(el.children[n].offsetLeft - el.children[0].offsetLeft);
  }
  function tick(t) {
    if (!el.isConnected) { if (tries++ < 20) setTimeout(() => requestAnimationFrame(tick), 150); return; }
    tries = 0;
    const dt = Math.min(t - last, 100); last = t;
    if (t >= hold && !document.hidden) {
      if (!loopW) measure();
      if (loopW > 0) {
        pos += SPEED * dt / 1000;
        if (pos >= loopW) pos -= loopW;
        el.scrollLeft = rtl ? -pos : pos;
      }
    } else {
      pos = Math.abs(el.scrollLeft);
      if (loopW && pos >= loopW) { pos -= loopW; el.scrollLeft = rtl ? -pos : pos; }
    }
    requestAnimationFrame(tick);
  }
  setTimeout(() => requestAnimationFrame((t) => { last = t; tick(t); }), 400);
}

/** Les cartes de l'aperçu du jour : une rangée qui défile lentement, avec une copie pour boucler sans saut. */
function carousel(cards) {
  const copies = cards.map((c) => { const k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); return k; });
  const el = h('div', { class: 'hscroll auto' }, cards, copies);
  marquee(el);
  return el;
}

/** Messages venant du serveur : abonnement expiré, mise à jour demandée, annonces. */
function serverNotices() {
  if (!syncEnabled()) return [];
  const s = syncState(), out = [];
  if (telConflict()) out.push(h('div', { class: 'notice bad' }, h('span', {}, t('Ce numéro de téléphone a déjà un compte KrediTrack, donc ton cahier n’est pas sauvegardé en ligne.')), h('button', { type: 'button', class: 'btn ghost small', onclick: () => go('profil') }, t('Que faire ?'))));
  if (isReadOnly()) out.push(h('div', { class: 'notice bad' }, h('span', {}, t('Ton abonnement a expiré : ton cahier est en lecture seule.')), h('button', { type: 'button', class: 'btn ghost small', onclick: () => go('profil') }, t('Voir mon abonnement'))));
  if (s.config && s.config.version_ok === false) out.push(h('div', { class: 'notice bad' }, h('span', {}, t('Une nouvelle version de KrediTrack est disponible. Mets l’application à jour.'))));
  (s.annonces || []).filter((a) => !seenIds().includes(a.id)).slice(0, 2).forEach((a) => {
    const box = h('div', { class: 'notice' }, h('span', {}, h('strong', {}, a.titre + ' '), a.message),
      h('button', { type: 'button', class: 'btn ghost small', onclick: () => { markSeen(a.id); box.remove(); } }, t('Fermer')));
    out.push(box);
  });
  return out;
}

function needsBackup(data) {
  if (!data.clients.some((c) => !c.example && c.debts.length)) return false;
  const last = data.profile.lastBackup;
  return !last || dayDiff(last) < -7;
}

function homeBar(data) {
  const who = data.profile.gerant || data.profile.boutique || '?';
  return h('div', { class: 'homebar' },
    h('div', { class: 'brand' },
      h('img', { class: 'logo', src: 'icons/icon-192.png', alt: '', width: '46', height: '46' }),
      h('div', { class: 'brand-text' }, h('span', { class: 'brand-name' }, 'KrediTrack'),
        data.profile.boutique ? h('span', { class: 'brand-shop' }, data.profile.boutique) : null)),
    h('button', { type: 'button', class: 'avbtn', 'aria-label': t('Ouvrir le profil'), onclick: () => go('profil') }, avatarEl(who)));
}

function hello(data) {
  const dateLong = capitalize(new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }));
  const first = (data.profile.gerant || '').trim().split(/\s+/)[0];
  return h('div', {},
    h('p', { class: 'hello' }, first ? t('Bonjour {nom}, voici l’état de ton cahier', { nom: first }) : t('Bonjour, voici l’état de ton cahier')),
    h('p', { class: 'hello-date' }, dateLong));
}

function render() {
  const data = getData();
  const soonDays = Number(data.profile.alerte) || 3;
  const tt = totals(data);
  const ov = overview(data, soonDays);
  const events = recentEvents(data, 5);
  const hasExamples = data.clients.some((c) => c.example);

  if (!data.clients.length) {
    return [
      homeBar(data), hello(data), storageWarning(),
      h('section', { class: 'hero' },
        h('span', { class: 'kick' }, t('Bienvenue')),
        h('h2', {}, t('Ton cahier est prêt')),
        h('p', {}, t('Ajoute ton premier client et sa première dette. Tout reste sur ton téléphone, même sans internet.')),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'pillw', onclick: () => go('ajouter') }, t('Ajouter une dette')),
          h('button', { type: 'button', class: 'pillg', onclick: () => { loadExamples(); refresh(); } }, t('Voir des exemples'))))
    ];
  }

  /* carte « À relancer » */
  let hero;
  if (ov.lateClients.length) {
    const lc = ov.lateClients[0];
    const ld = dayDiff(nextDue(lc));
    hero = h('section', { class: 'hero' },
      h('span', { class: 'kick' }, t('À relancer')),
      h('h2', {}, lc.nom),
      h('div', {}, h('span', { class: 'big' }, fmtNum(balance(lc)), h('small', {}, CURRENCY))),
      h('span', { class: 'late-pill' }, lateText(ld) + ' · ' + t('échéance du {date}', { date: fmtDate(nextDue(lc)) })),
      lc.tel ? h('div', { class: 'phone-line' }, icon('phone'), h('span', { class: 'tel' }, lc.tel),
        h('button', { type: 'button', class: 'copybtn', onclick: () => copyText(lc.tel, t('Numéro copié')) }, icon('copy'), t('Copier'))) : null,
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'pillw', onclick: () => sendSheet(lc, t('Rappel pour {nom}', { nom: lc.nom }), reminderText(lc)) }, t('Rappeler')),
        lc.tel ? h('button', { type: 'button', class: 'pillg', onclick: () => call(clientNumber(lc)) }, t('Appeler')) : null,
        h('button', { type: 'button', class: 'pillg', onclick: () => go('client/' + lc.id) }, t('Voir la fiche'))));
  } else {
    hero = h('section', { class: 'hero' },
      h('span', { class: 'kick' }, t('À relancer')),
      h('h2', {}, t('Tout est à jour')),
      h('p', {}, ov.debtors.length ? t('Aucun client n’a dépassé son échéance.') : t('Aucune dette en cours dans ton cahier.')),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'pillw', onclick: () => go('ajouter') }, t('+ Ajouter une dette'))));
  }

  const nClients = (n) => tn(n, '{n} client|{n} clients');
  const cards = [
    h('div', { class: 'mcard glass' },
      h('span', { class: 'mlabel' }, t('Total dû')),
      h('span', { class: 'mval' }, bigNum(ov.total)), h('span', { class: 'munit' }, CURRENCY),
      h('div', { class: 'mfoot' },
        ov.lateAmount > 0 ? h('span', { class: 'chip bad' }, h('i'), t('Retards')) : ov.total > 0 ? h('span', { class: 'chip part' }, h('i'), t('En cours')) : h('span', { class: 'chip ok' }, h('i'), t('À jour')),
        ring(tt.rate, 58, 7, '', [h('span', { class: 'rc' }, Math.round(tt.rate) + '%')]))),
    h('div', { class: 'mcard glass' },
      h('span', { class: 'mlabel' }, t('En retard')),
      h('span', { class: 'mval' }, bigNum(ov.lateAmount)), h('span', { class: 'munit' }, CURRENCY),
      h('div', { class: 'mfoot' }, h('span', { class: 'chip ' + (ov.lateClients.length ? 'bad' : 'ok') }, h('i'), nClients(ov.lateClients.length)),
        h('span', { class: 'orb' }, icon('clock')))),
    h('div', { class: 'mcard glass' },
      h('span', { class: 'mlabel' }, t('À venir ({n} j)', { n: soonDays })),
      h('span', { class: 'mval' }, bigNum(ov.soonAmount)), h('span', { class: 'munit' }, CURRENCY),
      h('div', { class: 'mfoot' }, h('span', { class: 'chip' }, h('i'), nClients(ov.soon.length)),
        h('span', { class: 'orb' }, icon('calendar')))),
    h('div', { class: 'mcard glass' },
      h('span', { class: 'mlabel' }, t('Encaissé')),
      h('span', { class: 'mval' }, bigNum(tt.paid)), h('span', { class: 'munit' }, CURRENCY),
      h('div', { class: 'mfoot' }, h('span', { class: 'chip ok' }, h('i'), t('{n} % récupéré', { n: Math.round(tt.rate) })),
        h('span', { class: 'orb' }, icon('trend'))))
  ];

  return [
    homeBar(data),
    hello(data),
    storageWarning(),
    serverNotices(),
    hasExamples ? h('div', { class: 'notice' },
      h('span', {}, t('Les clients marqués « Exemple » servent à tester. Efface-les pour commencer ton vrai cahier.')),
      h('button', { type: 'button', class: 'btn ghost small', onclick: () => { removeExamples(); toast(t('Exemples effacés')); refresh(); } }, t('Effacer les exemples'))) : null,
    needsBackup(data) ? h('div', { class: 'notice' },
      h('span', {}, data.profile.lastBackup ? t('Dernière sauvegarde : {quand}. Pense à en faire une nouvelle.', { quand: relDays(data.profile.lastBackup) }) : t('Tu n’as pas encore fait de sauvegarde de ton cahier.')),
      h('button', { type: 'button', class: 'btn ghost small', onclick: () => go('profil') }, t('Sauvegarder'))) : null,
    h('button', { type: 'button', class: 'searchbtn glass', onclick: () => {
      go('clients');
      setTimeout(() => { const i = document.getElementById('recherche'); if (i) i.focus(); }, 150);
    } }, icon('search'), h('span', {}, t('Nom ou numéro de téléphone'))),
    sectionTitle(t('Aperçu du jour'), t('Voir plus'), 'stats'),
    carousel(cards),
    hero,
    ov.lateClients.length > 1 ? sectionTitle(t('Autres retards'), t('Tous les retards'), 'relancer') : null,
    ov.lateClients.length > 1 ? h('ul', { class: 'clist' }, ov.lateClients.slice(1, 4).map(clientCard)) : null,
    ov.soon.length ? sectionTitle(t('Échéances proches')) : null,
    ov.soon.length ? h('ul', { class: 'clist' }, ov.soon.slice(0, 4).map(clientCard)) : null,
    sectionTitle(t('Dernières opérations'), t('Clients'), 'clients'),
    events.length
      ? h('ul', { class: 'oplist' }, events.map((ev) => {
        const pay = ev.kind === 'paiement';
        return h('li', {}, h('button', { type: 'button', class: 'op glass', onclick: () => go('client/' + ev.c.id) },
          h('span', { class: 'glyph ' + (pay ? 'in' : 'out'), 'aria-hidden': 'true' }, pay ? '+' : '−'),
          h('span', { class: 'name' }, ev.c.nom),
          h('span', { class: 'amount ' + (pay ? 'pos' : 'neg') }, (pay ? '+ ' : '') + money(ev.amount)),
          h('span', { class: 'meta' }, (pay ? t('Paiement reçu') : t('Nouvelle dette')) + ' · ' + fmtDate(ev.date))));
      }))
      : h('div', { class: 'glass empty' }, t('Rien pour le moment. Ajoute ta première dette.'))
  ];
}

export default {
  id: 'home',
  routes: [
    { path: '', tab: 'accueil', render },
    { path: 'accueil', tab: 'accueil', render }
  ]
};
