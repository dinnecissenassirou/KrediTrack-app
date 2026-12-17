// KrediTrack : code secret (4 chiffres). Le code n'est jamais gardé en clair : on garde seulement une empreinte.

const KEY = 'kredtrack-pin-v1';
const TRY_KEY = 'kredtrack-pin-essais';
export const PIN_LENGTH = 4;

function read(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
function write(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* tant pis */ } }

export function hasPin() { const p = read(KEY); return !!(p && p.hash && p.salt); }

function toHex(buf) { return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join(''); }

async function hashPin(pin, salt) {
  if (window.crypto && crypto.subtle) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
    return toHex(bits);
  }
  // secours (très ancien navigateur) : empreinte simple
  let h = 5381;
  const t = salt + pin;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
  return 'x' + h.toString(16);
}

export async function setPin(pin) {
  const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
  write(KEY, { salt, hash: await hashPin(pin, salt) });
  write(TRY_KEY, null);
}

export function removePin() { write(KEY, null); write(TRY_KEY, null); }

/** Secondes à attendre avant le prochain essai (0 = on peut essayer). */
export function waitSeconds() {
  const t = read(TRY_KEY);
  if (!t || !t.until) return 0;
  return Math.max(0, Math.ceil((t.until - Date.now()) / 1000));
}

/** Vérifie le code. Après 5 erreurs de suite, il faut attendre 30 secondes (puis 60, 120…). */
export async function checkPin(pin) {
  if (waitSeconds() > 0) return false;
  const p = read(KEY);
  if (!p) return true;
  const ok = (await hashPin(pin, p.salt)) === p.hash;
  if (ok) { write(TRY_KEY, null); return true; }
  const t = read(TRY_KEY) || { n: 0, rounds: 0 };
  t.n += 1;
  if (t.n >= 5) { t.n = 0; t.rounds += 1; t.until = Date.now() + 30000 * Math.pow(2, t.rounds - 1); }
  write(TRY_KEY, t);
  return false;
}
