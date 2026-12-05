import { h, plural } from '../ui/dom.js';
import { pageHead } from '../ui/header.js';
import { lessonCard } from '../ui/lessoncard.js';
import { store, allTags } from '../store.js';
import { lessonSummary } from '../overview.js';

const SORTS = {
  oldest: ['Od nejstarších', (a, b) => a.l.order - b.l.order],
  newest: ['Od nejnovějších', (a, b) => b.l.order - a.l.order],
  due: ['Nejvíc k opakování', (a, b) => b.s.due - a.s.due || a.l.order - b.l.order],
  fresh: ['Nejvíc nových karet', (a, b) => b.s.fresh - a.s.fresh || a.l.order - b.l.order],
  title: ['Podle názvu', (a, b) => a.l.title.localeCompare(b.l.title, 'cs')],
};
const KEY = 'kato.lessonSort';

export default async function lessons() {
  const sel = new Set();
  let sort = localStorage.getItem(KEY);
  if (!SORTS[sort]) sort = 'oldest';
  const tags = allTags();
  const grid = h('div', { class: 'grid' });
  const draw = () => {
    const list = store.lessons.filter((l) => !sel.size || [...sel].every((t) => l.tags.includes(t)))
      .map((l) => ({ l, s: lessonSummary(l) })).sort(SORTS[sort][1]).map((x) => x.l);
    grid.replaceChildren(...(list.length ? list.map((l) => lessonCard(l, store.lessons.indexOf(l))) : [h('p', { class: 'empty', style: { gridColumn: '1 / -1' } }, 'Žádná lekce neodpovídá filtru.')]));
  };
  const chips = h('div', { class: 'chips' }, tags.map((t) => {
    const b = h('button', { class: 'chip', 'aria-pressed': 'false', onClick: () => { sel.has(t) ? sel.delete(t) : sel.add(t); b.classList.toggle('on', sel.has(t)); b.setAttribute('aria-pressed', sel.has(t)); draw(); } }, '#' + t);
    return b;
  }));
  const sorter = h('select', { class: 'sortsel', 'aria-label': 'Řazení lekcí', onChange: (e) => { sort = e.target.value; localStorage.setItem(KEY, sort); draw(); } },
    Object.entries(SORTS).map(([k, [label]]) => h('option', { value: k, selected: k === sort }, label)));
  const extra = h('div', { class: 'lessons-tools' }, sorter, tags.length ? chips : null);
  draw();
  const n = store.lessons.length;
  return {
    el: h('div', null,
      pageHead({ title: 'Lekce', sub: `${n} ${plural(n, 'lekce', 'lekce', 'lekcí')}`, extra }),
      h('section', { class: 'section' }, grid)),
  };
}
