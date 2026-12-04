// Synchronizace průběhu s gistem: načíst → sloučit → zapsat → uložit lokálně.
import { getSettings, saveSettings } from './settings.js';
import { snapshot, replaceProgress } from './progress.js';
import { mergeProgress, sameProgress } from './merge.js';
import { readGist, writeGist, findGist, GistError } from './gist.js';

export const sync = { status: 'off', at: '', message: 'Synchronizace není nastavená' };
const listeners = new Set();
export const onSync = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
function set(patch) { Object.assign(sync, patch); for (const fn of listeners) fn(sync); }

let running = null;

/** status: off | syncing | ok | offline | auth | nogist | error */
export function runSync() {
  if (running) return running;
  running = doSync().finally(() => { running = null; });
  return running;
}

async function doSync() {
  const s = getSettings();
  if (!s.token) { set({ status: 'off', message: 'Chybí token – průběh se ukládá jen v tomto zařízení' }); return sync; }
  if (!navigator.onLine) { set({ status: 'offline', message: 'Bez připojení – synchronizuji později' }); return sync; }
  set({ status: 'syncing', message: 'Synchronizuji…' });
  try {
    let gistId = s.gistId;
    if (!gistId) {
      gistId = await findGist(s.token);
      if (!gistId) { set({ status: 'nogist', message: 'Gist neexistuje – založ ho v Nastavení' }); return sync; }
      saveSettings({ gistId });
    }
    const remote = await readGist(s.token, gistId);
    const local = snapshot();
    const merged = mergeProgress(local, remote);
    if (!remote || !sameProgress(merged, remote)) await writeGist(s.token, gistId, merged);
    await replaceProgress(merged);
    const at = new Date().toISOString();
    saveSettings({ lastSync: at });
    set({ status: 'ok', at, message: 'Synchronizováno' });
  } catch (e) {
    if (e instanceof GistError) set({ status: e.kind === 'offline' ? 'offline' : e.kind === 'auth' ? 'auth' : 'error', message: e.message });
    else set({ status: 'error', message: e.message || 'Synchronizace selhala' });
  }
  return sync;
}

export function relTime(iso, now = Date.now()) {
  if (!iso) return '';
  const m = Math.round((now - Date.parse(iso)) / 60000);
  if (m < 1) return 'právě teď';
  if (m < 60) return `před ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `před ${h} h`;
  return `před ${Math.round(h / 24)} d`;
}

export function syncLabel() {
  const s = getSettings();
  switch (sync.status) {
    case 'syncing': return '● sync · probíhá';
    case 'ok': return `● sync · ${relTime(sync.at || s.lastSync)}`;
    case 'offline': return '○ offline';
    case 'auth': return '○ neplatný token';
    case 'nogist': return '○ bez gistu';
    case 'error': return '○ chyba sync';
    default: return '○ jen lokálně';
  }
}
