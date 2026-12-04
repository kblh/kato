// Nastavení zařízení v localStorage (token se nikdy neposílá nikam jinam než na api.github.com).
const KEY = 'kato.settings';

const guessDevice = () => (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobil' : 'desktop');

export const defaults = () => ({
  token: '',
  gistId: '',
  device: guessDevice(),
  newPerDay: 20,
  reviewsPerDay: 200,
  retention: 0.9,
  voiceURI: '',
  rate: 1,
  pause: 3,
  autoSpeak: true,
  lastSync: '',
});

let cache = null;
const listeners = new Set();

export function getSettings() {
  if (cache) return cache;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* ignore */ }
  cache = { ...defaults(), ...saved };
  return cache;
}

export function saveSettings(patch) {
  cache = { ...getSettings(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* ignore */ }
  for (const fn of listeners) fn(cache);
  return cache;
}

export const onSettings = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
