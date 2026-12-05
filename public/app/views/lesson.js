import { h, icon, plural } from '../ui/dom.js';
import { pageHead } from '../ui/header.js';
import { store } from '../store.js';
import { lessonSummary } from '../overview.js';
import { state, resetItems } from '../progress.js';
import { State, endOfDay } from '../srs.js';
import { runSync } from '../sync.js';
import { say, cancel } from '../tts.js';

export default async function lesson({ params: [id] }) {
  const l = store.lessonById.get(id);
  if (!l) return { el: h('div', null, pageHead({ title: 'Lekce nenalezena', back: '#/lessons' }), h('p', { class: 'empty' }, `Lekce „${id}“ neexistuje.`)) };
  const s = lessonSummary(l);
  const eid = encodeURIComponent(l.id);
  const now = new Date();
  const eod = endOfDay(now).getTime();
  const PILES = {
    due: { label: 'k opakování', rank: 0 },
    learning: { label: 'učím se', rank: 1 },
    fresh: { label: 'nová', rank: 2 },
    learned: { label: 'naučená', rank: 3 },
  };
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
  const rows = l.items.map((it) => ({ it, ...pileOf(it) }))
    .sort((x, y) => PILES[x.key].rank - PILES[y.key].rank || x.due - y.due);
  const el = h('div', null,
    pageHead({
      title: l.title, back: '#/lessons',
      sub: `${s.items} ${plural(s.items, 'položka', 'položky', 'položek')} · ${s.fresh} nových · ${s.learned} naučených karet`,
      extra: h('div', { class: 'chips' },
        h('a', { class: 'chip on', href: `#/review/${eid}` }, icon('play', 14), 'Zkoušet'),
        h('a', { class: 'chip', href: `#/listen/${eid}` }, icon('headphones', 14), 'Poslech'),
        ...l.tags.map((t) => h('span', { class: 'chip', style: { color: '#9A9A9A' } }, '#' + t))),
    }),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Položky')),
      h('div', { class: 'list' }, rows.map(({ it, key }) =>
        h('div', { class: `row pile-${key}` },
          h('div', { class: 'txt' }, h('b', null, it.it), h('small', null, it.cs), it.note && h('em', null, it.note)),
          h('span', { class: `pile pile-${key}` }, PILES[key].label),
          h('button', { class: 'iconbtn', 'aria-label': `Přehrát: ${it.it}`, onClick: () => say(it.it) }, icon('speaker', 16)))))),
    h('section', { class: 'section' },
      h('button', { class: 'btn ghost', disabled: !s.started, onClick: async () => {
        if (!window.confirm(`Resetovat statistiky lekce „${l.title}“? Smaže se průběh a historie hodnocení všech karet této lekce (na všech zařízeních po synchronizaci). Nelze vrátit.`)) return;
        await resetItems(l.items.map((i) => i.id));
        runSync();
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      } }, 'Resetovat statistiky lekce')),
    l.notesHtml && h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Poznámky')),
      h('div', { class: 'prose', html: l.notesHtml })));
  return { el, destroy: cancel };
}
