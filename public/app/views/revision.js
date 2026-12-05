import { h, icon, plural } from '../ui/dom.js';
import { pageHead } from '../ui/header.js';
import { store } from '../store.js';
import { queueFor } from '../overview.js';
import { pileRows, itemRow } from '../ui/itemlist.js';
import { cancel } from '../tts.js';

export default async function revision() {
  const now = new Date();
  const q = queueFor(null, now);
  const ids = new Set([...q.learning, ...q.review, ...q.fresh].map((x) => (x.card || x).itemId));
  const items = [...store.items.values()].filter((it) => ids.has(it.id));
  const rows = pileRows(items, now);
  const el = h('div', null,
    pageHead({
      title: 'Revize', back: '#/',
      sub: `${rows.length} ${plural(rows.length, 'položka', 'položky', 'položek')} ze všech lekcí`,
      extra: h('div', { class: 'chips' }, h('a', { class: 'chip on', href: '#/review' }, icon('play', 14), 'Zkoušet')),
    }),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Položky')),
      rows.length
        ? h('div', { class: 'list' }, rows.map((r) => itemRow(r, { now, lesson: store.lessonById.get(r.it.lessonId)?.title })))
        : h('p', { class: 'empty' }, 'Dnes není co opakovat.')));
  return { el, destroy: cancel };
}
