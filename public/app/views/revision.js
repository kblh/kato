import { h, icon, plural } from '../ui/dom.js';
import { pageHead } from '../ui/header.js';
import { store } from '../store.js';
import { queueFor } from '../overview.js';
import { pileRows, itemRow } from '../ui/itemlist.js';
import { cancel } from '../tts.js';
import { state } from '../progress.js';
import { todayStats } from '../srs.js';

export default async function revision() {
  const now = new Date();
  const q = queueFor(null, now);
  const ids = new Set([...q.learning, ...q.review, ...q.fresh].map((x) => (x.card || x).itemId));
  const items = [...store.items.values()].filter((it) => ids.has(it.id));
  const rows = pileRows(items, now);
  // dnes už zkoušené položky, které nejsou ve frontě (hotové nebo čekající na další termín)
  const doneItems = [...todayStats(state.log, now).itemCards.keys()].filter((id) => !ids.has(id) && store.items.has(id)).map((id) => store.items.get(id));
  const doneRows = pileRows(doneItems, now);
  const itemList = (rs) => h('div', { class: 'list' }, rs.map((r) => itemRow(r, { now, lesson: store.lessonById.get(r.it.lessonId)?.title })));
  const el = h('div', null,
    pageHead({
      title: 'Revize', back: '#/',
      sub: `${rows.length} ${plural(rows.length, 'položka', 'položky', 'položek')} zbývá · ${doneRows.length} dnes hotovo`,
      extra: h('div', { class: 'chips' }, h('a', { class: 'chip on', href: '#/review' }, icon('play', 14), doneRows.length && rows.length ? 'Pokračovat' : 'Zkoušet')),
    }),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Položky')),
      rows.length ? itemList(rows) : h('p', { class: 'empty' }, 'Dnes není co opakovat.')),
    doneRows.length > 0 && h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Dnes hotovo')),
      itemList(doneRows)));
  return { el, destroy: cancel };
}
