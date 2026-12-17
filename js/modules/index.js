// KrediTrack : liste des modules (pages) de l'application.
//
// POUR AJOUTER UNE PAGE :
//   1. Copie js/modules/_exemple.js vers js/modules/ma-page.js et modifie-le.
//   2. Ajoute ici deux lignes :  import maPage from './ma-page.js';  puis  maPage  dans la liste.
//   3. (Facultatif) Ajoute un bouton dans TABS (js/config.js) ou un lien  go('ma-page')  dans une autre page.
//   4. Lance  python3 tools/maj-cache.py  pour que la page marche aussi hors ligne.

import home from './home.js';
import clients from './clients.js';
import clientDetail from './client-detail.js';
import wizard from './wizard.js';
import stats from './stats.js';
import profile from './profile.js';
import relance from './relance.js';
import corbeille from './corbeille.js';
import aide from './aide.js';

export default [
  home,
  clients,
  clientDetail,
  wizard,
  stats,
  profile,
  relance,
  corbeille,
  aide
];
