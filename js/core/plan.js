// KrediTrack : abonnement.
// Les règles viennent du serveur (site admin) : tout gratuit, limite de clients, essai gratuit ou payant.
// Sans connexion au serveur (ou si la synchronisation n'est pas configurée), tout est gratuit et sans limite.

import { syncState, readOnly, planLimit } from './sync.js';

export const PLAN = {
  get nom() { const p = syncState().plan; return p ? p.mode : 'gratuit'; },
  get maxClients() { return planLimit(); }
};

/** Vrai si le commerçant peut encore ajouter un client avec son plan. */
export function canAddClient(data) { return !readOnly() && data.clients.length < PLAN.maxClients; }

/** Vrai si le cahier est en lecture seule (abonnement expiré ou compte suspendu). */
export function isReadOnly() { return readOnly(); }
