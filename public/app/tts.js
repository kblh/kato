// Řeč (převzato z Narratore): it-IT hlas, fronta „přehrát vše“ s pauzou a mezerou mezi větami.
import { getSettings } from './settings.js';

export const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
export const supported = !!synth;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function voices() { return synth ? synth.getVoices() : []; }
export function italianVoices() { return voices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('it')); }

const normLang = (v) => v.lang.toLowerCase().replace('_', '-');

/** Kvalita hlasu odhadem z názvu: prémiové/vylepšené/neurální > ostatní. */
export function voiceScore(v) {
  const n = v.name.toLowerCase();
  let s = 0;
  if (/premium|prémiov/.test(n)) s += 100;
  else if (/enhanced|vylepšen|neural|natural|siri/.test(n)) s += 80;
  else if (/google|online/.test(n)) s += 40;
  if (/compact|kompakt|espeak/.test(n)) s -= 30;
  if (normLang(v) === 'it-it') s += 10;
  if (v.localService) s += 1;
  return s;
}

/** Italské hlasy seřazené od nejkvalitnějšího. */
export function rankedItalianVoices() { return italianVoices().sort((a, b) => voiceScore(b) - voiceScore(a)); }

/** Ručně vybraný hlas, jinak nejkvalitnější italský (prémiový přednostně). */
export function italianVoice() {
  const want = getSettings().voiceURI;
  return (want && voices().find((v) => v.voiceURI === want)) || rankedItalianVoices()[0];
}

/** Hlasy se načítají asynchronně (voiceschanged). */
export function onVoicesChanged(fn) {
  if (!synth) return () => {};
  synth.addEventListener('voiceschanged', fn);
  return () => synth.removeEventListener('voiceschanged', fn);
}

export function hasItalianVoice() { return !!italianVoice(); }

export function speak(text) {
  return new Promise((resolve) => {
    if (!synth) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'it-IT';
    u.rate = getSettings().rate || 1;
    const v = italianVoice();
    if (v) u.voice = v;
    u.onend = u.onerror = () => resolve();
    synth.speak(u);
  });
}

export function cancel() { if (synth) { synth.cancel(); synth.resume(); } }

/** Přečte jeden text hned (přeruší předchozí). */
export function say(text) { cancel(); return speak(text); }

/**
 * Přehrávač lekce – logika z app.js Narratore.
 * state: {playingId, lastId, allRunning, allPaused}; onUpdate se volá po každé změně.
 */
export class Player {
  constructor(onUpdate = () => {}) {
    this.onUpdate = onUpdate;
    this.playingId = null;
    this.lastId = null;
    this.token = 0;
    this.allRunning = false;
    this.allPaused = false;
  }

  _set(id) { this.playingId = id; if (id !== null) this.lastId = id; this.onUpdate(); }

  stop() {
    this.token++;
    this.allRunning = false;
    this.allPaused = false;
    this.playingId = null;
    cancel();
    this.onUpdate();
  }

  async playOne(item) {
    if (!synth) return;
    this.stop();
    const t = this.token;
    this._set(item.id);
    await speak(item.it);
    if (t === this.token) this._set(null);
  }

  async _gap(t, ms) {
    let left = ms;
    while (left > 0 && t === this.token) { await sleep(100); if (!this.allPaused) left -= 100; }
  }

  async _waitWhilePaused(t) { while (this.allPaused && t === this.token) await sleep(100); }

  async playAll(items, gapMs) {
    if (!synth) return;
    this.stop();
    const t = this.token;
    this.allRunning = true;
    this.onUpdate();
    for (let i = 0; i < items.length; i++) {
      await this._waitWhilePaused(t);
      if (t !== this.token) return;
      this._set(items[i].id);
      await speak(items[i].it);
      if (t !== this.token) return;
      if (i < items.length - 1) {
        this._set(null);
        await this._gap(t, typeof gapMs === 'function' ? gapMs() : gapMs);
        if (t !== this.token) return;
      }
    }
    this.allRunning = false;
    this._set(null);
  }

  togglePause() {
    if (!this.allRunning) return;
    if (this.allPaused) { this.allPaused = false; synth.resume(); }
    else { this.allPaused = true; if (synth.speaking) synth.pause(); }
    this.onUpdate();
  }
}
