// KrediTrack : barre de navigation du bas (les boutons viennent de TABS dans js/config.js).

import { h } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { go } from '../core/router.js';
import { TABS } from '../config.js';
import { t } from '../core/i18n.js';

const buttons = {};
const tr = t;

export function buildNav(container) {
  container.replaceChildren();
  Object.keys(buttons).forEach((k) => delete buttons[k]);
  TABS.forEach((tab) => {
    const b = h('button', {
      type: 'button', class: 'tab' + (tab.center ? ' center' : ''),
      'aria-label': tab.center ? tr('Ajouter une dette') : tr(tab.label),
      onclick: () => go(tab.path)
    }, icon(tab.icon), h('span', { class: 'tl' }, tr(tab.label)));
    buttons[tab.id] = b;
    container.append(b);
  });
}

/** Met en avant le bouton de la page affichée (id du TAB, ou null). */
export function setActive(id) {
  Object.keys(buttons).forEach((k) => {
    if (k === id) buttons[k].setAttribute('aria-current', 'page');
    else buttons[k].removeAttribute('aria-current');
  });
}
