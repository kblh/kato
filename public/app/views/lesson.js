import { h, icon, plural } from '../ui/dom.js';
import { pageHead } from '../ui/header.js';
import { store } from '../store.js';
import { lessonSummary } from '../overview.js';
import { state, resetItems } from '../progress.js';
import { pileRows, itemRow } from '../ui/itemlist.js';
import { runSync } from '../sync.js';
import { say, cancel } from '../tts.js';

export default async function lesson({ params: [id] }) {
  const l = store.lessonById.get(id);
  if (!l) return { el: h('div', null, pageHead({ title: 'Lekce nenalezena', back: '#/lessons' }), h('p', { class: 'empty' }, `Lekce „${id}“ neexistuje.`)) };
  const s = lessonSummary(l);
  const eid = encodeURIComponent(l.id);
  const now = new Date();
  const rows = pileRows(l.items, now);
  const el = h('div', null,
    pageHead({
      title: l.title, back: '#/lessons',
      sub: `${s.items} ${plural(s.items, 'položka', 'položky', 'položek')} · ${s.fresh} nových · ${s.learned} naučených karet`,
      extra: h('div', { class: 'chips' },
        h('a', { class: 'chip on', href: `#/review/${eid}` }, icon('play', 14), 'Zkoušet'),
        s.started && h('a', { class: 'chip', href: `#/review/${eid}/early`, title: 'Zopakovat všechny již učené karty i před termínem' }, icon('sync', 14), 'Předčasně'),
        h('a', { class: 'chip', href: `#/listen/${eid}` }, icon('headphones', 14), 'Poslech'),
        ...l.tags.map((t) => h('span', { class: 'chip', style: { color: '#9A9A9A' } }, '#' + t))),
    }),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Položky')),
      h('div', { class: 'list' }, rows.map((r) => itemRow(r, { now })))),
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
