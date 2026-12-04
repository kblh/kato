import { h, plural } from '../ui/dom.js';
import { pageHead } from '../ui/header.js';
import { lessonCard } from '../ui/lessoncard.js';
import { store, allTags } from '../store.js';

export default async function lessons() {
  const sel = new Set();
  const tags = allTags();
  const grid = h('div', { class: 'grid' });
  const draw = () => {
    const list = store.lessons.filter((l) => !sel.size || [...sel].every((t) => l.tags.includes(t)));
    grid.replaceChildren(...(list.length ? list.map((l) => lessonCard(l, store.lessons.indexOf(l))) : [h('p', { class: 'empty', style: { gridColumn: '1 / -1' } }, 'Žádná lekce neodpovídá filtru.')]));
  };
  const chips = h('div', { class: 'chips' }, tags.map((t) => {
    const b = h('button', { class: 'chip', 'aria-pressed': 'false', onClick: () => { sel.has(t) ? sel.delete(t) : sel.add(t); b.classList.toggle('on', sel.has(t)); b.setAttribute('aria-pressed', sel.has(t)); draw(); } }, '#' + t);
    return b;
  }));
  draw();
  const n = store.lessons.length;
  return {
    el: h('div', null,
      pageHead({ title: 'Lekce', sub: `${n} ${plural(n, 'lekce', 'lekce', 'lekcí')}`, extra: tags.length ? chips : null }),
      h('section', { class: 'section' }, grid)),
  };
}
