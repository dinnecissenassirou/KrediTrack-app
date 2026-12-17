// KrediTrack : fusion de deux versions d'un cahier (quand deux téléphones ont changé en même temps).
// Fonctions pures (sans accès au téléphone), faciles à tester.
//
// Règles : on garde tout ce qui existe d'un côté ou de l'autre ; en cas de conflit sur une même fiche,
// la version de CE téléphone gagne ; ce qui a été mis à la corbeille d'un côté est retiré de l'autre.

function payKey(p) { return p.date + '|' + p.amount; }

function mergePayments(a, b) {
  const count = (list) => list.reduce((m, p) => { const k = payKey(p); m[k] = (m[k] || 0) + 1; return m; }, {});
  const ca = count(a), cb = count(b), out = [];
  const seen = {};
  a.concat(b).forEach((p) => {
    const k = payKey(p);
    if (seen[k]) return;
    seen[k] = true;
    const n = Math.max(ca[k] || 0, cb[k] || 0);
    for (let i = 0; i < n; i++) out.push({ date: p.date, amount: p.amount });
  });
  return out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
}

function mergeDebts(a, b) {
  const byId = new Map(b.map((d) => [d.id, d]));
  const out = a.map((d) => {
    const o = byId.get(d.id);
    if (!o) return d;
    byId.delete(d.id);
    return Object.assign({}, d, { payments: mergePayments(d.payments, o.payments) });
  });
  byId.forEach((d) => out.push(d));
  return out;
}

/** Petite empreinte de chaque client : sert à savoir quel téléphone a vraiment modifié une fiche. */
export function hashClients(data) {
  const out = {};
  data.clients.forEach((c) => {
    const str = JSON.stringify(c);
    let x = 2166136261;
    for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
    out[c.id] = (x >>> 0).toString(36);
  });
  return out;
}

/**
 * local et remote : données déjà nettoyées (forme de store.js). base : empreintes (hashClients) du dernier cahier
 * connu des deux côtés. Une fiche modifiée d'un seul côté prend la version de ce côté ; modifiée des deux côtés, on
 * mélange (la version de CE téléphone gagne pour les champs, les dettes et paiements sont réunis).
 */
export function mergeData(local, remote, base) {
  const hl = hashClients(local), hr = hashClients(remote);
  const trashedClients = new Set(), trashedDebts = new Set();
  [local, remote].forEach((d) => d.trash.forEach((e) => {
    if (e.kind === 'client') trashedClients.add(e.client.id);
    else trashedDebts.add(e.debt.id);
  }));
  const byId = new Map(remote.clients.map((c) => [c.id, c]));
  const clients = local.clients.map((c) => {
    const o = byId.get(c.id);
    if (!o) return c;
    byId.delete(c.id);
    if (base && base[c.id]) {
      if (hl[c.id] === base[c.id]) return o;      // ce téléphone n'y a pas touché : version de l'autre
      if (hr[c.id] === base[c.id]) return c;      // l'autre n'y a pas touché : ma version
    }
    return Object.assign({}, c, { debts: mergeDebts(c.debts, o.debts) });
  });
  byId.forEach((c) => clients.push(c));
  const kept = clients.filter((c) => !trashedClients.has(c.id))
    .map((c) => Object.assign({}, c, { debts: c.debts.filter((d) => !trashedDebts.has(d.id)) }));
  const tids = new Set(), trash = [];
  local.trash.concat(remote.trash).forEach((e) => { if (!tids.has(e.id)) { tids.add(e.id); trash.push(e); } });
  return Object.assign({}, local, { clients: kept, trash });
}
