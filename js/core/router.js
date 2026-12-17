// KrediTrack : navigation entre les pages.
//
// Chaque page (module) déclare ses adresses, par exemple :
//   routes: [{ path: 'client/:id', tab: 'clients', render: ({ params }) => [ ...éléments ] }]
// Pour aller vers une page :  go('client/abc')  ou un lien  <a href="#/client/abc">
// Pour redessiner la page actuelle après un changement :  refresh()

import { h, flatten } from './dom.js';

const routes = [];
let root = null;
let onRoute = null;

function compile(path) {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:[a-zA-Z]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)'; }) + '$');
  return { re, keys };
}

/** Enregistre toutes les adresses d'un module. */
export function register(mod) {
  (mod.routes || []).forEach((r) => routes.push(Object.assign({}, r, { rx: compile(r.path) })));
}

function currentPath() { return location.hash.replace(/^#\/?/, '').replace(/\/+$/, ''); }

function find(path) {
  for (let i = 0; i < routes.length; i++) {
    const m = routes[i].rx.re.exec(path);
    if (m) {
      const params = {};
      routes[i].rx.keys.forEach((k, j) => { params[k] = decodeURIComponent(m[j + 1]); });
      return { route: routes[i], params };
    }
  }
  return null;
}

export function go(path) {
  const target = '#/' + path;
  if (location.hash === target) render(true); else location.hash = target;
}
export function refresh() { render(false); }

function render(fresh) {
  const found = find(currentPath());
  if (!found) { location.replace('#/accueil'); return; }
  if (onRoute) onRoute(found.route, found.params);
  if (fresh) window.scrollTo(0, 0);
  let out;
  try {
    out = found.route.render({ params: found.params, fresh });
  } catch (err) {
    console.error(err);
    out = [
      h('div', { class: 'notice bad', role: 'alert' }, 'Erreur dans la page « ' + (found.route.path || 'accueil') + ' » : ' + (err && err.message ? err.message : err)),
      h('button', { type: 'button', class: 'btn', onclick: () => go('accueil') }, 'Retour à l’accueil')
    ];
  }
  root.replaceChildren(...flatten(out));
}

/** Démarre la navigation. onRoute(route, params) est appelée à chaque changement de page. */
export function start(opts) {
  root = opts.root;
  onRoute = opts.onRoute;
  window.addEventListener('hashchange', () => render(true));
  render(true);
}
