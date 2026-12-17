// MODÈLE DE PAGE KREDTRACK (non utilisé tant qu'il n'est pas ajouté dans js/modules/index.js).
//
// 1. Copie ce fichier : cp js/modules/_exemple.js js/modules/ma-page.js
// 2. Change le nom du chemin (path) et le contenu de render().
// 3. Ajoute la page dans js/modules/index.js.
// 4. Ouvre la page avec  go('ma-page')  ou un lien  <a href="#/ma-page">.

import { h } from '../core/dom.js';
import { go } from '../core/router.js';
import { getData, save } from '../core/store.js';
import { totals } from '../core/domain.js';
import { money } from '../core/utils.js';
import { subbar, toast } from '../ui/components.js';

function render() {
  const data = getData();          // toutes les données du cahier
  const tt = totals(data);         // { lent, paid, rate }

  return [
    subbar('Ma page', 'accueil'),  // titre + bouton retour vers l'accueil
    h('section', { class: 'glass panel' },
      h('h2', {}, 'Bonjour'),
      h('p', {}, 'Tu as ' + data.clients.length + ' clients. Total prêté : ' + money(tt.lent) + '.'),
      h('button', {
        type: 'button', class: 'btn',
        onclick: () => {
          // exemple : changer une donnée puis l'enregistrer
          data.profile.gerant = 'Nouveau prénom';
          save();
          toast('Enregistré');
          go('accueil');
        }
      }, 'Tester un enregistrement'))
  ];
}

export default {
  id: 'exemple',
  routes: [
    // tab : bouton de la barre du bas à mettre en avant (accueil, clients, ajouter, stats, profil) ou null
    { path: 'ma-page', tab: 'profil', render }
  ]
};
