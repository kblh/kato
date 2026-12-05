import { h, icon, plural } from './dom.js';
import { State, endOfDay, formatInterval } from '../srs.js';
import { state } from '../progress.js';
import { say } from '../tts.js';

export const PILES = {
  due: { label: 'k opakování', rank: 0 },
  learning: { label: 'učím se', rank: 1 },
  fresh: { label: 'nová', rank: 2 },
  learned: { label: 'naučená', rank: 3 },
};

/** Řádky položek s hromadou, seřazené podle potřeby opakování. */
export function pileRows(items, now = new Date()) {
  const eod = endOfDay(now).getTime();
  /** Hromada položky podle stavu obou karet (cs→it, it→cs) + nejbližší termín. */
  const pileOf = (it) => {
    const recs = ['cs-it', 'it-cs'].map((d) => state.cards.get(`${it.id}:${d}`)).filter((r) => r && r.state !== State.New);
    if (!recs.length) return { key: 'fresh', due: Infinity };
    let due = Infinity, isDue = false;
    for (const r of recs) {
      const d = Date.parse(r.due);
      due = Math.min(due, d);
      if (r.state === State.Review ? d <= eod : d <= now.getTime()) isDue = true;
    }
    if (isDue) return { key: 'due', due };
    if (recs.length < 2 || recs.some((r) => r.state !== State.Review)) return { key: 'learning', due };
    return { key: 'learned', due };
  };
  return items.map((it) => ({ it, ...pileOf(it) }))
    .sort((x, y) => PILES[x.key].rank - PILES[y.key].rank || x.due - y.due);
}

/** Za jak dlouho má přijít opakování: „teď“ (už je po termínu), „za 5 min“, „za 2 dny“. */
export function when(due, now = new Date()) {
  const diff = due - now.getTime();
  if (diff < 60000) return 'teď';
  const t = formatInterval(diff);
  const d = /^(\d+) d$/.exec(t);
  return d ? `za ${d[1]} ${plural(Number(d[1]), 'den', 'dny', 'dní')}` : `za ${t}`;
}

/** Jeden řádek seznamu položek; `lesson` (volitelně) přidá název lekce. */
export function itemRow({ it, key, due }, { lesson = null, now = new Date() } = {}) {
  const label = key === 'due' || key === 'learning' ? when(due, now) : PILES[key].label;
  return h('div', { class: `row pile-${key}` },
    h('div', { class: 'txt' }, h('b', null, it.it), h('small', null, it.cs), it.note && h('em', null, it.note),
      lesson && h('small', { class: 'from' }, lesson)),
    h('span', { class: `pile pile-${key}`, title: PILES[key].label }, label),
    h('button', { class: 'iconbtn', 'aria-label': `Přehrát: ${it.it}`, onClick: () => say(it.it) }, icon('speaker', 16)));
}
