// KrediTrack : construction de l'interface sans bibliothèque.
//   h('div', { class: 'glass', onclick: () => {} }, 'texte', autreElement)

import { initials } from './utils.js';

const NS = 'http://www.w3.org/2000/svg';

/** Crée un élément HTML. Les valeurs vides (null, false) sont ignorées. */
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  Object.keys(props || {}).forEach((k) => {
    const v = props[k];
    if (v === false || v == null) return;
    if (k === 'class') e.className = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'hidden') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  });
  append(e, kids);
  return e;
}

function append(e, list) {
  list.forEach((c) => {
    if (Array.isArray(c)) append(e, c);
    else if (c === null || c === undefined || c === false) return;
    else e.append(c.nodeType ? c : document.createTextNode(String(c)));
  });
}

/** Aplatit une liste d'éléments et enlève les valeurs vides. */
export function flatten(list) {
  const out = [];
  (function add(l) {
    [].concat(l).forEach((c) => {
      if (Array.isArray(c)) add(c);
      else if (c === null || c === undefined || c === false) return;
      else out.push(c);
    });
  })(list);
  return out;
}

/* ----- avatar avec les initiales ----- */
function avClass(n) { let s = 0; for (let i = 0; i < n.length; i++) s += n.charCodeAt(i); return 'av' + (s % 5); }
export function avatarEl(name, big) {
  return h('span', { class: 'avatar ' + avClass(name) + (big ? ' big' : ''), 'aria-hidden': 'true' }, initials(name));
}

/* ----- anneau de progression (p entre 0 et 100) ----- */
export function ring(p, size, stroke, extraCls, centerKids) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  function circ(cls) {
    const e = document.createElementNS(NS, 'circle');
    e.setAttribute('cx', size / 2); e.setAttribute('cy', size / 2); e.setAttribute('r', r);
    e.setAttribute('fill', 'none'); e.setAttribute('stroke-width', stroke); e.setAttribute('class', cls);
    return e;
  }
  const track = circ('track');
  const arc = circ('arc');
  arc.setAttribute('stroke-dasharray', C.toFixed(2));
  arc.setAttribute('stroke-dashoffset', (C * (1 - Math.max(0, Math.min(1, p / 100)))).toFixed(2));
  arc.style.setProperty('--c', C.toFixed(2));
  svg.append(track, arc);
  const wrap = h('div', { class: 'ring ' + (extraCls || '') }, svg, h('div', { class: 'center' }, centerKids));
  wrap.style.width = size + 'px';
  wrap.style.height = size + 'px';
  return wrap;
}
