// KrediTrack : notifications du matin les jours d'échéance + rappel de sauvegarde chaque semaine.
// Tout est programmé sur le téléphone : aucune connexion n'est nécessaire.

import { t, tn } from './i18n.js';
import { debtRest, balance } from './domain.js';
import { money, dayDiff, addDays } from './utils.js';
import { notificationsAvailable, replaceNotifications, notificationsGranted } from './native.js';

const HORIZON = 45; // on programme les 45 prochains jours

/** Reprogramme toutes les notifications d'après les données actuelles. */
export async function reschedule(data) {
  if (!notificationsAvailable()) return;
  const p = data.profile;
  if (!p.notifOn || !(await notificationsGranted())) { await replaceNotifications([]); return; }

  const byDay = {};
  data.clients.forEach((c) => {
    c.debts.forEach((d) => {
      if (!d.due || debtRest(d) <= 0) return;
      const diff = dayDiff(d.due);
      if (diff < 0 || diff > HORIZON) return;
      (byDay[d.due] = byDay[d.due] || []).push(c);
    });
  });

  const list = [];
  let id = 100;
  Object.keys(byDay).sort().forEach((day) => {
    const clients = Array.from(new Set(byDay[day]));
    const [y, m, dd] = day.split('-').map(Number);
    const at = new Date(y, m - 1, dd, p.notifHeure, 0, 0);
    if (at.getTime() <= Date.now()) return;
    const body = clients.length === 1
      ? t('{nom} doit payer aujourd’hui : {reste}', { nom: clients[0].nom, reste: money(Math.max(balance(clients[0]), 0)) })
      : tn(clients.length, '{n} client doit payer aujourd’hui|{n} clients doivent payer aujourd’hui');
    list.push({ id: id++, title: 'KrediTrack', body, at });
  });

  // rappel de sauvegarde : chaque dimanche à 18 h
  list.push({ id: 9001, title: 'KrediTrack', body: t('Pense à sauvegarder ton cahier (Profil → Sauvegarde).'), on: { weekday: 1, hour: 18, minute: 0 } });
  await replaceNotifications(list);
}
