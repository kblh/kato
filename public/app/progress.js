// Lokální průběh v IndexedDB (stav karet + log). Funguje i offline.
import { emptyProgress } from './merge.js';

const DB = 'kato';
let db = null;
export const state = { cards: new Map(), log: [], resets: {} };
const listeners = new Set();
export const onProgress = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => { for (const fn of listeners) fn(); };

function open() {
  if (db) return Promise.resolve(db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('cards')) d.createObjectStore('cards', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('log')) d.createObjectStore('log', { keyPath: 'key' });
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => { db = req.result; resolve(db); };
    req.onerror = () => reject(req.error);
  });
}

const done = (tx) => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });
const getAll = (store) => new Promise((res, rej) => { const r = store.getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function loadProgress() {
  try {
    const d = await open();
    const tx = d.transaction(['cards', 'log', 'meta'], 'readonly');
    const [cards, log, meta] = await Promise.all([getAll(tx.objectStore('cards')), getAll(tx.objectStore('log')), getAll(tx.objectStore('meta'))]);
    state.resets = meta.find((m) => m.key === 'resets')?.value ?? {};
    state.cards = new Map(cards.map(({ id, ...rec }) => [id, rec]));
    state.log = log.map(({ key, ...e }) => e).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  } catch (e) {
    console.warn('IndexedDB není k dispozici, průběh se neukládá', e);
  }
  emit();
}

/** Zapíše jedno hodnocení (stav karty + záznam do logu) okamžitě do IndexedDB. */
export async function recordReview(cardId, rec, entry) {
  state.cards.set(cardId, rec);
  state.log.push(entry);
  emit();
  try {
    const d = await open();
    const tx = d.transaction(['cards', 'log'], 'readwrite');
    tx.objectStore('cards').put({ id: cardId, ...rec });
    tx.objectStore('log').put({ key: `${entry.card}|${entry.at}`, ...entry });
    await done(tx);
  } catch (e) { console.warn('Zápis do IndexedDB selhal', e); }
}

/** Nahradí lokální průběh sloučeným (po synchronizaci). */
export async function replaceProgress(p) {
  state.cards = new Map(Object.entries(p.cards));
  state.log = [...p.log];
  state.resets = { ...(p.resets ?? {}) };
  emit();
  try {
    const d = await open();
    const tx = d.transaction(['cards', 'log', 'meta'], 'readwrite');
    tx.objectStore('cards').clear(); tx.objectStore('log').clear();
    tx.objectStore('meta').put({ key: 'resets', value: state.resets });
    for (const [id, rec] of state.cards) tx.objectStore('cards').put({ id, ...rec });
    for (const e of state.log) tx.objectStore('log').put({ key: `${e.card}|${e.at}`, ...e });
    await done(tx);
  } catch (e) { console.warn('Zápis do IndexedDB selhal', e); }
}

export function snapshot() {
  const p = emptyProgress();
  for (const [id, rec] of state.cards) p.cards[id] = rec;
  p.log = [...state.log];
  p.resets = { ...state.resets };
  return p;
}

/**
 * Vynuluje statistiky položek (stav karet i log). Čas resetu se zapíše do `resets`,
 * aby se starší data po synchronizaci z jiného zařízení nevrátila.
 */
export async function resetItems(itemIds, now = new Date()) {
  const at = now.toISOString();
  const ids = new Set(itemIds);
  const itemOf = (c) => c.slice(0, c.lastIndexOf(':'));
  for (const id of ids) state.resets[id] = at;
  for (const c of [...state.cards.keys()]) if (ids.has(itemOf(c))) state.cards.delete(c);
  state.log = state.log.filter((e) => !ids.has(itemOf(e.card)));
  emit();
  try {
    const d = await open();
    const tx = d.transaction(['cards', 'log', 'meta'], 'readwrite');
    tx.objectStore('meta').put({ key: 'resets', value: state.resets });
    tx.objectStore('cards').clear(); tx.objectStore('log').clear();
    for (const [id, rec] of state.cards) tx.objectStore('cards').put({ id, ...rec });
    for (const e of state.log) tx.objectStore('log').put({ key: `${e.card}|${e.at}`, ...e });
    await done(tx);
  } catch (e) { console.warn('Zápis do IndexedDB selhal', e); }
}
