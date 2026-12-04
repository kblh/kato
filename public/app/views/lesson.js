import { h, icon, plural } from '../ui/dom.js';
import { pageHead } from '../ui/header.js';
import { store } from '../store.js';
import { lessonSummary } from '../overview.js';
import { state, resetItems } from '../progress.js';
import { runSync } from '../sync.js';
import { say, cancel } from '../tts.js';

export default async function lesson({ params: [id] }) {
  const l = store.lessonById.get(id);
  if (!l) return { el: h('div', null, pageHead({ title: 'Lekce nenalezena', back: '#/lessons' }), h('p', { class: 'empty' }, `Lekce „${id}“ neexistuje.`)) };
  const s = lessonSummary(l);
  const eid = encodeURIComponent(l.id);
  const status = (it) => {
    const a = state.cards.get(`${it.id}:cs-it`), b = state.cards.get(`${it.id}:it-cs`);
    return !a && !b ? 'nová' : '';
  };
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
      h('div', { class: 'list' }, l.items.map((it, i) =>
        h('div', { class: 'row' },
          h('span', { class: 'num' }, String(i + 1).padStart(2, '0')),
          h('div', { class: 'txt' }, h('b', null, it.it), h('small', null, it.cs), it.note && h('em', null, it.note)),
          h('button', { class: 'iconbtn', 'aria-label': `Přehrát: ${it.it}`, onClick: () => say(it.it) }, icon('speaker', 16)),
          status(it) && h('span', { class: 'muted', style: { fontSize: '10px' } }, status(it)))))),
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
