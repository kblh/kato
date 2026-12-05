import { h, pad2 } from './dom.js';
import { lessonSummary } from '../overview.js';

export function lessonCard(lesson, index) {
  const s = lessonSummary(lesson);
  const isNew = !s.started;
  const sub = isNew ? `${s.items} položek · ${s.fresh} nových` : `${s.items} položek · ${s.due} k opak.`;
  return h('a', { class: 'lcard' + (isNew ? ' new' : ''), href: `#/lessons/${encodeURIComponent(lesson.id)}` },
    h('div', { class: 'top' },
      isNew ? h('span', { class: 'badge' }, 'NOVÁ') : h('span', { class: 'no' }, pad2(lesson.order))),
    h('div', null, h('b', null, lesson.title), h('small', null, sub)));
}
