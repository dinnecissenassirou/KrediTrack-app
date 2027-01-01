// KrediTrack : premier lancement. Choix de la langue, petit tutoriel illustré, puis inscription du
// commerçant (nom, téléphone, pays, lieu où il habite). Ambiance « jour clair ».
// À l'inscription, le serveur vérifie que le numéro n'a pas déjà un compte (internet obligatoire).

import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { t, LANGS, getLang, setLang, locale } from '../core/i18n.js';
import { CURRENCIES, COUNTRIES, countryInfo, SUPPORT } from '../config.js';
import { getData, save, setDevise } from '../core/store.js';
import { today, digitsOf } from '../core/utils.js';
import { notificationsAvailable, requestNotifications, whatsapp } from '../core/native.js';
import { enabled as syncEnabled, setReferral, requestRecovery, checkRecovery, syncState, phoneTaken } from '../core/sync.js';
import { toast, copyText } from './components.js';
import { pushSupported, pushPermission, enablePush } from '../core/push.js';

const FLAG = 'kredtrack-bienvenue-v1';

function slidesSeen() { try { return !!localStorage.getItem(FLAG); } catch (e) { return true; } }
function markSlides() { try { localStorage.setItem(FLAG, '1'); } catch (e) { /* tant pis */ } }

export function countryName(code) {
  if (code === 'XX') return t('Autre pays');
  try { return new Intl.DisplayNames([locale()], { type: 'region' }).of(code) || code; } catch (e) { return code; }
}

/* ---------- dessins (SVG écrits à la main, couleurs prises dans css/onboarding.css) ---------- */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function svg(markup) {
  const tpl = document.createElement('template');
  tpl.innerHTML = markup.trim();
  const el = tpl.content.firstElementChild;
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  return el;
}
const FONT = 'font-family="DM Sans, system-ui, sans-serif"';

function sceneLang() {
  return svg(`<svg viewBox="0 0 320 190" class="onb-svg">
<circle cx="160" cy="98" r="86" style="fill:var(--blob)"/>
<circle cx="160" cy="98" r="58" style="fill:var(--c1)"/>
<ellipse cx="160" cy="98" rx="24" ry="58" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>
<line x1="102" y1="98" x2="218" y2="98" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>
<path d="M112 68 Q160 82 208 68" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>
<path d="M112 128 Q160 114 208 128" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>
<g class="fl"><rect x="18" y="26" width="92" height="40" rx="20" style="fill:var(--c2)"/><path d="M40 64 L34 78 L56 66 Z" style="fill:var(--c2)"/><text x="64" y="52" text-anchor="middle" font-size="17" font-weight="700" fill="#1B1B1B" ${FONT}>Bonjour</text></g>
<g class="fl" style="animation-delay:.8s"><rect x="214" y="14" width="88" height="40" rx="20" style="fill:var(--c3)"/><path d="M270 52 L282 66 L262 54 Z" style="fill:var(--c3)"/><text x="258" y="40" text-anchor="middle" font-size="17" font-weight="700" fill="#1B1B1B" ${FONT}>Hello</text></g>
<g class="fl" style="animation-delay:1.6s"><rect x="206" y="128" width="100" height="40" rx="20" fill="#fff"/><path d="M226 164 L222 178 L242 166 Z" fill="#fff"/><text x="256" y="154" text-anchor="middle" font-size="18" font-weight="700" fill="#0F3D36" ${FONT}>مرحبا</text></g>
</svg>`);
}

function sceneShop() {
  const stripes = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<rect x="${30 + k * 32.5}" y="40" width="32.5" height="34" ${k % 2 ? 'fill="#FFF4DC"' : 'style="fill:var(--c2)"'}/>`).join('');
  const scallops = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<circle cx="${46.25 + k * 32.5}" cy="74" r="16.25" ${k % 2 ? 'fill="#FFF4DC"' : 'style="fill:var(--c2)"'}/>`).join('');
  return svg(`<svg viewBox="0 0 320 270" class="onb-svg">
<circle cx="160" cy="146" r="120" style="fill:var(--blob)"/>
<circle cx="58" cy="20" r="9" class="fl" style="fill:var(--c3)"/>
<circle cx="268" cy="18" r="9" class="fl" style="fill:var(--c3);animation-delay:1.2s"/>
<rect x="40" y="70" width="6" height="140" rx="3" style="fill:var(--c4)" opacity=".55"/>
<rect x="274" y="70" width="6" height="140" rx="3" style="fill:var(--c4)" opacity=".55"/>
<path d="M98 206 C98 172 124 158 160 158 C196 158 222 172 222 206 Z" style="fill:var(--c1)"/>
<rect x="151" y="146" width="18" height="16" fill="#8C5A3C"/>
<circle cx="160" cy="126" r="26" fill="#8C5A3C"/>
<path d="M134 122 C134 98 186 98 186 122 C178 110 142 110 134 122 Z" fill="#1B1B1B"/>
<circle cx="150" cy="128" r="2.6" fill="#1B1B1B"/><circle cx="170" cy="128" r="2.6" fill="#1B1B1B"/>
<path d="M149 138 Q160 147 171 138" fill="none" stroke="#1B1B1B" stroke-width="2.6" stroke-linecap="round"/>
${stripes}${scallops}
<rect x="22" y="200" width="276" height="62" rx="10" style="fill:var(--c4)"/>
<rect x="14" y="192" width="292" height="16" rx="8" style="fill:var(--c3)"/>
<g transform="rotate(-8 74 172)"><rect x="48" y="140" width="52" height="60" rx="5" fill="#EFE3C4"/><rect x="48" y="140" width="8" height="60" rx="4" fill="#B9A26A"/><path d="M62 154H92M62 164H92M62 174H86" stroke="#B9A26A" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="80" cy="188" rx="11" ry="6" fill="#6EC1E4" opacity=".75"/></g>
<path class="fl" d="M60 112 C60 112 53 121 53 125 a7 7 0 0 0 14 0 C67 121 60 112 60 112 Z" fill="#6EC1E4"/>
<path class="fl" style="animation-delay:1.5s" d="M98 120 C98 120 93 127 93 130 a5 5 0 0 0 10 0 C103 127 98 120 98 120 Z" fill="#6EC1E4"/>
<circle cx="102" cy="142" r="12" fill="#E5484D"/><path d="M97 137l10 10M107 137l-10 10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>
<rect x="214" y="118" width="52" height="82" rx="9" fill="#121B19"/>
<rect x="219" y="125" width="42" height="68" rx="5" fill="#fff"/>
<rect x="223" y="130" width="34" height="10" rx="3" style="fill:var(--c1)"/>
<circle cx="230" cy="153" r="5" style="fill:var(--c2)"/><rect x="239" y="150" width="18" height="5" rx="2.5" fill="#C9D3D0"/>
<circle cx="230" cy="168" r="5" style="fill:var(--c3)"/><rect x="239" y="165" width="14" height="5" rx="2.5" fill="#C9D3D0"/>
<circle cx="230" cy="183" r="5" style="fill:var(--c1)"/><rect x="239" y="180" width="16" height="5" rx="2.5" fill="#C9D3D0"/>
<circle cx="266" cy="120" r="11" fill="#2DBE7E"/><path d="M261 120l4 4 6-7" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="296" cy="150" r="8" class="fl" style="fill:var(--c3);animation-delay:.6s"/>
</svg>`);
}

function pill(x, y, n, label, fillVar, numInk, delay) {
  return `<g class="fl" style="animation-delay:${delay}s"><rect x="${x}" y="${y}" width="104" height="32" rx="16" fill="#fff"/><circle cx="${x + 18}" cy="${y + 16}" r="10" style="fill:var(${fillVar})"/><text x="${x + 18}" y="${y + 20.5}" text-anchor="middle" font-size="13" font-weight="700" fill="${numInk}" ${FONT}>${n}</text><text x="${x + 34}" y="${y + 21}" font-size="13" font-weight="700" fill="#0F3D36" ${FONT}>${esc(label)}</text></g>`;
}

function sceneSteps() {
  return svg(`<svg viewBox="0 0 320 250" class="onb-svg">
<circle cx="160" cy="125" r="112" style="fill:var(--blob)"/>
<path d="M108 52H118M202 112H212M108 172H118" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-dasharray="4 4" stroke-linecap="round"/>
<rect x="118" y="8" width="84" height="234" rx="20" fill="#121B19"/>
<rect x="123" y="16" width="74" height="218" rx="15" fill="#fff"/>
<rect x="123" y="16" width="74" height="58" rx="15" style="fill:var(--c1)"/><rect x="123" y="50" width="74" height="24" style="fill:var(--c1)"/>
<text x="160" y="40" text-anchor="middle" font-size="9" font-weight="500" fill="#fff" ${FONT}>${esc(t('Reste à payer'))}</text>
<text x="160" y="62" text-anchor="middle" font-size="16" font-weight="700" fill="#fff" ${FONT}>85 000</text>
<circle cx="137" cy="100" r="9" style="fill:var(--c2)"/><rect x="151" y="93" width="36" height="6" rx="3" fill="#C9D3D0"/><rect x="151" y="104" width="24" height="5" rx="2.5" fill="#E1E7E5"/>
<circle cx="137" cy="136" r="9" style="fill:var(--c3)"/><rect x="151" y="129" width="30" height="6" rx="3" fill="#C9D3D0"/><rect x="151" y="140" width="22" height="5" rx="2.5" fill="#E1E7E5"/>
<circle cx="137" cy="172" r="9" style="fill:var(--c1)"/><rect x="151" y="165" width="34" height="6" rx="3" fill="#C9D3D0"/><rect x="151" y="176" width="20" height="5" rx="2.5" fill="#E1E7E5"/>
<rect x="135" y="204" width="50" height="20" rx="10" style="fill:var(--c2)"/>
<text x="160" y="219" text-anchor="middle" font-size="15" font-weight="700" fill="#1B1B1B" ${FONT}>+</text>
${pill(4, 36, 1, t('Client'), '--c1', '#fff', 0)}
${pill(212, 96, 2, t('Articles'), '--c2', '#1B1B1B', 0.7)}
${pill(4, 156, 3, t('Paiement'), '--c3', '#1B1B1B', 1.4)}
<circle cx="30" cy="16" r="9" class="fl" style="fill:var(--c3);animation-delay:.3s"/>
<circle cx="294" cy="62" r="9" class="fl" style="fill:var(--c3);animation-delay:1s"/>
<circle cx="294" cy="206" r="9" class="fl" style="fill:var(--c3);animation-delay:1.8s"/>
</svg>`);
}

function sceneSafe() {
  return svg(`<svg viewBox="0 0 320 250" class="onb-svg">
<circle cx="160" cy="125" r="112" style="fill:var(--blob)"/>
<path d="M160 14 L240 42 V108 C240 156 206 192 160 212 C114 192 80 156 80 108 V42 Z" style="fill:var(--c1)" opacity=".3"/>
<rect x="124" y="52" width="72" height="134" rx="16" fill="#121B19"/>
<rect x="129" y="60" width="62" height="118" rx="11" fill="#fff"/>
<path d="M149 112 v-10 a11 11 0 0 1 22 0 v10" fill="none" style="stroke:var(--c1)" stroke-width="5" stroke-linecap="round"/>
<rect x="144" y="112" width="32" height="28" rx="6" style="fill:var(--c1)"/>
<circle cx="160" cy="123" r="4" fill="#fff"/><rect x="158.5" y="125" width="3" height="8" rx="1.5" fill="#fff"/>
<rect x="141" y="152" width="38" height="5" rx="2.5" fill="#DDE4E2"/><rect x="147" y="162" width="26" height="5" rx="2.5" fill="#DDE4E2"/>
<g class="fl"><circle cx="222" cy="56" r="20" style="fill:var(--c3)"/><path d="M212 56l7 7 12-14" fill="none" stroke="#0A1F1B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>
<g class="fl" style="animation-delay:1.2s"><circle cx="96" cy="176" r="20" style="fill:var(--c2)"/><path d="M83 172 a19 19 0 0 1 26 0 M88 178 a11 11 0 0 1 16 0" fill="none" stroke="#1B1B1B" stroke-width="3" stroke-linecap="round"/><circle cx="96" cy="184" r="2.5" fill="#1B1B1B"/><path d="M85 165L107 189" stroke="#1B1B1B" stroke-width="3.5" stroke-linecap="round"/></g>
<circle cx="40" cy="70" r="8" class="fl" style="fill:var(--c3);animation-delay:.5s"/>
<circle cx="286" cy="150" r="8" class="fl" style="fill:var(--c3);animation-delay:1.6s"/>
</svg>`);
}

function sceneTaken() {
  return svg(`<svg viewBox="0 0 320 210" class="onb-svg">
<circle cx="160" cy="105" r="92" style="fill:var(--blob)"/>
<rect x="124" y="22" width="72" height="150" rx="16" fill="#121B19"/>
<rect x="129" y="30" width="62" height="134" rx="11" fill="#fff"/>
<circle cx="160" cy="76" r="17" style="fill:var(--c1)"/>
<path d="M134 128 C134 106 186 106 186 128 V140 H134 Z" style="fill:var(--c1)"/>
<rect x="141" y="148" width="38" height="5" rx="2.5" fill="#DDE4E2"/>
<g class="fl"><circle cx="218" cy="44" r="22" style="fill:var(--c2)"/><rect x="215.5" y="31" width="5" height="17" rx="2.5" fill="#1B1B1B"/><circle cx="218" cy="55" r="3" fill="#1B1B1B"/></g>
<g class="fl" style="animation-delay:1s"><circle cx="96" cy="150" r="17" style="fill:var(--c3)"/><circle cx="91" cy="150" r="5" fill="none" stroke="#1B1B1B" stroke-width="3"/><path d="M96 150h14M104 150v6" stroke="#1B1B1B" stroke-width="3" stroke-linecap="round"/></g>
<circle cx="50" cy="60" r="8" class="fl" style="fill:var(--c3);animation-delay:.5s"/>
<circle cx="278" cy="132" r="8" class="fl" style="fill:var(--c3);animation-delay:1.6s"/>
</svg>`);
}

const ARROW = '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" class="rtl-flip"><path d="M4 11h14M12 5l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.5l3 3 6-7" fill="none" stroke="#1B1B1B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function arrowSvg() { return svg(ARROW); }

function brand() {
  return h('div', { class: 'onb-brand' },
    h('img', { src: 'icons/icon-192.png', alt: '', width: '44', height: '44' }),
    h('span', {}, 'Kredi', h('b', {}, 'Track')),
    h('p', { class: 'onb-tag' }, t('Ton cahier de dette dans ta poche')));
}

/* Demande de récupération en cours : on s'en souvient, pour revenir directement à l'écran d'attente si l'app est fermée. */
const REC_KEY = 'kt-recup-attente';
function recWaiting() { try { return localStorage.getItem(REC_KEY) === '1'; } catch (e) { return false; } }
function setRecWaiting(on) { try { if (on) localStorage.setItem(REC_KEY, '1'); else localStorage.removeItem(REC_KEY); } catch (e) { /* tant pis */ } }

function supportInfo() {
  const c = (syncEnabled() && syncState().config && syncState().config.support) || {};
  return { whatsapp: c.whatsapp || SUPPORT.whatsapp, email: c.email || SUPPORT.email };
}

/** Au démarrage : montre l'inscription une seule fois. Rend une promesse finie quand c'est terminé. */
export function maybeOnboard() {
  const data = getData();
  if (data.profile.inscrit) return Promise.resolve();
  return new Promise((resolve) => {
    const showSlides = !slidesSeen() && !data.clients.length;
    let step = recWaiting() && syncEnabled() ? 'wait' : (data.profile.langue ? (showSlides ? 'slides' : 'form') : 'lang');
    let i = 0;
    let entered = null; // ce que la personne a écrit dans le formulaire (gardé si on change d'écran)
    const box = h('div', { class: 'onb-box' });
    const el = h('div', { class: 'onb', role: 'dialog', 'aria-modal': 'true' }, box);
    function finish() { el.remove(); document.body.classList.remove('locked'); resolve(); }

    function dots(on) { return h('div', { class: 'onb-dots', 'aria-hidden': 'true' }, [0, 1, 2, 3].map((k) => h('i', { class: k === on ? 'on' : '' }))); }
    function mainBtn(label, onclick, withArrow) {
      const b = h('button', { type: 'button', class: 'onb-btn', onclick }, label);
      if (withArrow) b.append(arrowSvg());
      return b;
    }
    function skipRow() { return h('div', { class: 'onb-top' }, h('button', { type: 'button', class: 'onb-skip', onclick: () => { markSlides(); step = 'form'; draw(); } }, t('Passer'))); }
    function art(scene) { return h('div', { class: 'onb-art' }, scene); }
    function copy(title, text) { return h('div', { class: 'onb-copy' }, h('h1', {}, title), text ? h('p', {}, text) : null); }

    /* ----- 1. langue ----- */
    function drawLang() {
      const cur = getLang();
      const badge = { fr: ['FR', '--c1'], en: ['EN', '--c2'], ar: ['ع', '--c3'] };
      const cards = LANGS.map((l) => {
        const b = badge[l[0]] || [l[0].toUpperCase(), '--c1'];
        const on = l[0] === cur;
        return h('button', {
          type: 'button', class: 'onb-lang' + (on ? ' on' : ''), lang: l[0], role: 'radio', 'aria-checked': on ? 'true' : 'false',
          onclick: () => {
            setLang(l[0]);
            const d = getData(); d.profile.langue = l[0]; save();
            window.dispatchEvent(new Event('kredi-lang'));
            drawLang();
          }
        },
        h('span', { class: 'lb', style: 'background:var(' + b[1] + ')' }, b[0]),
        h('span', { class: 'ln' }, l[1]),
        h('span', { class: 'lc' }, on ? svg(CHECK) : null));
      });
      box.replaceChildren(
        brand(),
        art(sceneLang()),
        copy(t('Choisis ta langue'), 'Choose your language · اختر لغتك'),
        h('div', { class: 'onb-langs', role: 'radiogroup', 'aria-label': t('Choisis ta langue') }, cards),
        h('div', { class: 'onb-fill' }),
        dots(0),
        h('div', { class: 'onb-actions' }, mainBtn(t('Continuer'), () => {
          const d = getData(); d.profile.langue = getLang(); save();
          step = showSlides ? 'slides' : 'form'; i = 0; draw();
        }, true)));
    }

    /* ----- 2. tutoriel ----- */
    function drawSlides() {
      const slides = [
        { scene: sceneShop, title: t('Bienvenue dans KrediTrack'), text: t('Le cahier de dettes de ta boutique, sur ton téléphone. Fini les pages perdues ou mouillées.') },
        { scene: sceneSteps, title: t('Simple comme ton cahier'), text: t('Enregistre un client, écris ce qu’il prend avec les prix, puis note chaque paiement. KrediTrack calcule le total et le reste.') },
        { scene: sceneSafe, title: t('Tes données restent chez toi'), text: t('Tout est gardé sur ce téléphone et marche sans internet. Fais une sauvegarde de temps en temps (Profil), et tu peux mettre un code secret.') }
      ];
      const s = slides[i];
      const last = i === slides.length - 1;
      box.replaceChildren(
        skipRow(),
        art(s.scene()),
        copy(s.title, s.text),
        h('div', { class: 'onb-fill' }),
        dots(i + 1),
        h('div', { class: 'onb-actions' }, mainBtn(last ? t('Commencer') : t('Suivant'), () => { if (!last) { i++; drawSlides(); } else { markSlides(); step = 'form'; draw(); } }, true)));
    }

    /* ----- 3. inscription ----- */
    function drawForm() {
      const p = getData().profile;
      const v = entered || { nom: p.gerant, tel: p.tel, pays: p.pays, lieu: p.lieu, shop: p.boutique, devise: p.devise, ref: syncState().refCode || '' };
      const nom = h('input', { id: 'ob-nom', type: 'text', autocomplete: 'name', placeholder: t('Ex. Ibrahima Diallo'), value: v.nom });
      const tel = h('input', { id: 'ob-tel', type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: t('Ex. 620 12 34 56'), value: v.tel });
      const pays = h('select', { id: 'ob-pays', 'aria-label': t('Pays') }, COUNTRIES.map((c) => h('option', { value: c[0] }, countryName(c[0]) + (c[1] ? ' (+' + c[1] + ')' : ''))));
      pays.value = v.pays;
      const lieu = h('input', { id: 'ob-lieu', type: 'text', autocomplete: 'off', placeholder: t('Ex. Conakry, Ratoma'), value: v.lieu });
      const shop = h('input', { id: 'ob-shop', type: 'text', autocomplete: 'off', placeholder: t('Ex. Boutique Diallo'), value: v.shop });
      const dev = h('select', { id: 'ob-devise', 'aria-label': t('Monnaie') }, CURRENCIES.map((c) => h('option', { value: c[0] }, t(c[1]))));
      dev.value = v.devise;
      pays.addEventListener('change', () => { dev.value = countryInfo(pays.value)[2]; });
      const notif = h('input', { id: 'ob-notif', type: 'checkbox', checked: true });
      notif.checked = true;
      const ref = h('input', { id: 'ob-ref', type: 'text', autocomplete: 'off', placeholder: t('Ex. K1A2B3C'), value: v.ref });
      const err = h('p', { class: 'onb-err', role: 'alert' });
      const req = h('span', { class: 'reqmark', 'aria-hidden': 'true' }, ' *');
      const btn = mainBtn(t('Commencer'), go, true);

      function snapshot() {
        return { nom: nom.value, tel: tel.value, pays: pays.value, lieu: lieu.value, shop: shop.value, devise: dev.value, ref: ref.value };
      }

      async function go() {
        err.textContent = '';
        if (!nom.value.trim()) { err.textContent = t('Écris ton nom complet.'); nom.focus(); return; }
        if (digitsOf(tel.value).length < 6) { err.textContent = t('Écris ton numéro de téléphone.'); tel.focus(); return; }
        if (!lieu.value.trim()) { err.textContent = t('Écris le lieu où tu habites.'); lieu.focus(); return; }
        if (syncEnabled()) {
          // Internet obligatoire : on demande au serveur si ce numéro a déjà un compte, avant de créer quoi que ce soit.
          btn.disabled = true;
          err.textContent = t('Vérification du numéro…');
          try {
            if (await phoneTaken(tel.value.trim(), pays.value)) { entered = snapshot(); step = 'taken'; draw(); return; }
            err.textContent = '';
          } catch (e) {
            if (e.offline) { err.textContent = t('Il faut internet pour créer ton compte. Vérifie ta connexion puis réessaie.'); btn.disabled = false; return; }
            if (e.status !== 404) { err.textContent = t('Vérification impossible pour le moment. Réessaie dans un instant.'); btn.disabled = false; return; }
            err.textContent = ''; // le serveur n'a pas encore cette vérification : on continue, il refusera lui-même un doublon
          }
          btn.disabled = false;
        }
        const d = getData();
        Object.assign(d.profile, {
          gerant: nom.value.trim(), tel: tel.value.trim(), pays: pays.value, lieu: lieu.value.trim(),
          boutique: shop.value.trim(), langue: getLang(), inscrit: true, inscritLe: today()
        });
        setDevise(dev.value);
        if (syncEnabled()) setReferral(ref.value);
        if (notificationsAvailable() && notif.checked) d.profile.notifOn = await requestNotifications();
        save();
        window.dispatchEvent(new Event('kredi-lang'));
        finish();
      }

      box.replaceChildren(
        brand(),
        copy(t('Ton inscription'), t('Quelques informations pour commencer. Elles restent sur ton téléphone.')),
        h('div', { class: 'onb-form' },
          h('label', { for: 'ob-nom' }, t('Nom complet'), req.cloneNode(true)), nom,
          h('label', { for: 'ob-tel' }, t('Numéro de téléphone'), req.cloneNode(true)), tel,
          h('label', { for: 'ob-pays' }, t('Pays'), req.cloneNode(true)), pays,
          h('label', { for: 'ob-lieu' }, t('Lieu où tu habites (ville, quartier)'), req.cloneNode(true)), lieu,
          h('label', { for: 'ob-shop' }, t('Nom de ton commerce (facultatif)')), shop,
          h('label', { for: 'ob-devise' }, t('Monnaie')), dev,
          syncEnabled() ? h('label', { for: 'ob-ref' }, t('Code de parrainage (facultatif)')) : null, syncEnabled() ? ref : null,
          notificationsAvailable() ? h('label', { class: 'onb-check' }, notif, h('span', {}, t('Me prévenir le matin des jours d’échéance'))) : null),
        err,
        h('div', { class: 'onb-actions' }, btn,
          syncEnabled() ? h('button', { type: 'button', class: 'onb-link', onclick: () => { entered = snapshot(); step = 'recover'; draw(); } }, t('J’ai déjà un compte (nouveau téléphone)')) : null));
    }

    /* ----- 3 bis. ce numéro a déjà un compte ----- */
    function drawTaken() {
      const e = entered || {};
      const sup = supportInfo();
      const num = h('bdi', { class: 'onb-num' }, (e.tel || '').trim());
      const text = t('Le numéro {n} est déjà utilisé par un compte KrediTrack. Si c’est toi, récupère ton compte. Sinon, change de numéro.').split('{n}');
      const help = [];
      if (sup.whatsapp) {
        help.push(h('button', {
          type: 'button', class: 'onb-btn ghost',
          onclick: async () => { if (await whatsapp(String(sup.whatsapp).replace(/\D/g, ''), t('Bonjour, mon numéro {n} est déjà utilisé sur KrediTrack et je n’arrive pas à récupérer mon compte.').replace('{n}', (e.tel || '').trim())) === false) toast(t('Impossible d’ouvrir l’application')); }
        }, icon('chat'), t('Contacter l’assistance')));
      } else if (sup.email) {
        help.push(h('button', { type: 'button', class: 'onb-btn ghost', onclick: () => copyText(sup.email, t('Copié')) }, icon('copy'), t('Contacter l’assistance') + ' : ' + sup.email));
      }
      box.replaceChildren(
        art(sceneTaken()),
        h('div', { class: 'onb-copy' }, h('h1', {}, t('Ce numéro a déjà un compte')), h('p', {}, text[0], num, text[1] || '')),
        h('div', { class: 'onb-fill' }),
        h('div', { class: 'onb-actions stack' },
          mainBtn(t('Récupérer mon compte'), () => { step = 'recover'; draw(); }, true),
          h('button', { type: 'button', class: 'onb-btn ghost', onclick: () => { step = 'form'; draw(); setTimeout(() => { const f = document.getElementById('ob-tel'); if (f) { f.focus(); f.select(); } }, 50); } }, t('Changer le numéro')),
          help));
    }

    /* ----- 4. récupérer son compte sur un nouveau téléphone ----- */
    function drawRecover(msg) {
      const p = getData().profile;
      const e = entered || {};
      const nom = h('input', { id: 'rc-nom', type: 'text', autocomplete: 'name', placeholder: t('Ex. Ibrahima Diallo'), value: e.nom || p.gerant });
      const tel = h('input', { id: 'rc-tel', type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: t('Ex. 620 12 34 56'), value: e.tel || p.tel });
      const pays = h('select', { id: 'rc-pays', 'aria-label': t('Pays') }, COUNTRIES.map((c) => h('option', { value: c[0] }, countryName(c[0]) + (c[1] ? ' (+' + c[1] + ')' : ''))));
      pays.value = e.pays || p.pays;
      const ville = h('input', { id: 'rc-ville', type: 'text', autocomplete: 'off', placeholder: t('Ex. Conakry, Ratoma'), value: e.lieu || p.lieu });
      const err = h('p', { class: 'onb-err', role: 'alert' }, msg || '');
      const btn = mainBtn(t('Envoyer la demande'), async () => {
        err.textContent = '';
        if (!nom.value.trim()) { err.textContent = t('Écris ton nom complet.'); return; }
        if (digitsOf(tel.value).length < 6) { err.textContent = t('Écris ton numéro de téléphone.'); return; }
        if (!ville.value.trim()) { err.textContent = t('Écris le lieu où tu habites.'); return; }
        btn.disabled = true;
        try { await requestRecovery({ nom: nom.value.trim(), tel: tel.value.trim(), pays: pays.value, ville: ville.value.trim() }); setRecWaiting(true); step = 'wait'; draw(); }
        catch (x) { err.textContent = x.offline ? t('Pas de connexion internet. Réessaie quand tu auras du réseau.') : t('Envoi impossible pour le moment.'); btn.disabled = false; }
      }, false);
      box.replaceChildren(
        brand(),
        copy(t('Récupérer mon compte'), t('Écris les informations de ton compte. Nous vérifions, puis nous t’appelons pour confirmer que c’est bien toi.')),
        h('div', { class: 'onb-form' },
          h('label', { for: 'rc-nom' }, t('Nom complet')), nom,
          h('label', { for: 'rc-tel' }, t('Numéro de téléphone')), tel,
          h('label', { for: 'rc-pays' }, t('Pays')), pays,
          h('label', { for: 'rc-ville' }, t('Lieu où tu habites (ville, quartier)')), ville),
        err,
        h('div', { class: 'onb-actions' }, btn, h('button', { type: 'button', class: 'onb-link', onclick: () => { step = 'form'; draw(); } }, t('Retour'))));
    }

    let poll;
    function drawWait(msg) {
      const err = h('p', { class: 'onb-err', role: 'alert' }, msg || '');
      const pushNote = h('p', { class: 'onb-okmsg', role: 'status' });
      const pushBtn = pushSupported() && pushPermission() !== 'denied' ? h('button', { type: 'button', class: 'onb-btn ghost', onclick: async () => {
        pushBtn.disabled = true;
        const r = await enablePush();
        if (r === 'ok') { pushBtn.hidden = true; pushNote.textContent = t('Notifications activées. Tu seras prévenu dès que c’est confirmé.'); }
        else { pushBtn.disabled = false; err.textContent = r === 'denied' ? t('Les notifications sont bloquées. Autorise-les dans les réglages de ton navigateur.') : t('Impossible d’activer les notifications pour le moment.'); }
      } }, icon('bell'), t('Me prévenir quand c’est confirmé')) : null;
      if (pushBtn && pushPermission() === 'granted') enablePush().then((r) => { if (r === 'ok') { pushBtn.hidden = true; pushNote.textContent = t('Notifications activées. Tu seras prévenu dès que c’est confirmé.'); } });
      async function verify() {
        err.textContent = '';
        try {
          const r = await checkRecovery();
          if (r === 'ok') { clearInterval(poll); setRecWaiting(false); setLang(getData().profile.langue || getLang()); window.dispatchEvent(new Event('kredi-lang')); finish(); }
          else if (r === 'non') { clearInterval(poll); setRecWaiting(false); step = 'recover'; drawRecover(t('Ta demande a été refusée. Vérifie tes informations ou inscris-toi comme nouveau commerçant.')); }
          else if (r === null) { clearInterval(poll); setRecWaiting(false); step = 'recover'; drawRecover(t('Nous ne retrouvons pas ta demande. Envoie-la à nouveau.')); }
          else err.textContent = t('Pas encore confirmé. Nous allons t’appeler.');
        } catch (x) { err.textContent = x.offline ? t('Pas de connexion internet.') : t('Vérification impossible pour le moment.'); }
      }
      box.replaceChildren(
        brand(),
        copy(t('Demande envoyée'), t('Nous allons t’appeler pour confirmer que c’est bien toi. Garde ton téléphone près de toi. Une fois confirmé, appuie sur « Vérifier » : ton cahier se remet sur ce téléphone.')),
        err, pushNote,
        h('div', { class: 'onb-actions' }, mainBtn(t('Vérifier'), verify, false), pushBtn,
          h('button', { type: 'button', class: 'onb-link', onclick: () => { clearInterval(poll); setRecWaiting(false); step = 'form'; draw(); } }, t('Retour'))));
      clearInterval(poll);
      const tick = async () => { try { if (step === 'wait' && (await checkRecovery()) === 'ok') verify(); } catch (x) { /* hors ligne */ } };
      setTimeout(tick, 500);
      poll = setInterval(tick, 20000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
    }

    function draw() {
      if (step === 'lang') drawLang(); else if (step === 'slides') drawSlides(); else if (step === 'recover') drawRecover();
      else if (step === 'wait') drawWait(); else if (step === 'taken') drawTaken(); else drawForm();
      box.classList.toggle('plain', step === 'form' || step === 'recover' || step === 'wait');
      el.scrollTop = 0;
    }
    draw();
    document.body.classList.add('locked');
    document.body.append(el);
  });
}
