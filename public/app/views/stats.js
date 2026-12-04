import { h } from '../ui/dom.js';
import { pageHead } from '../ui/header.js';
import { store } from '../store.js';
import { state } from '../progress.js';
import { State, startOfDay } from '../srs.js';

const DAY = 86400000;
const dayKey = (d) => { const x = startOfDay(d); return x.getTime(); };
const label = (t) => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}.`; };

function bars(values, labels, title, sub) {
  const max = Math.max(1, ...values);
  return h('div', { class: 'chart' }, h('h3', null, title), h('p', null, sub),
    h('div', { class: 'bars' }, values.map((v, i) => h('div', { title: `${labels[i]}: ${v}` }, h('i', { class: v ? '' : 'z', style: { height: `${(v / max) * 100}%` } })))),
    h('div', { class: 'labels' }, labels.map((l, i) => h('span', null, i % 2 === 0 ? l : ''))));
}

export default async function stats() {
  const now = new Date();
  const today = dayKey(now);
  const days = Array.from({ length: 14 }, (_, i) => today - (13 - i) * DAY);
  const perDay = new Map(days.map((d) => [d, 0]));
  let ok = 0, tot = 0;
  const reviewedDays = new Set();
  for (const e of state.log) {
    const k = dayKey(new Date(e.at));
    reviewedDays.add(k);
    if (perDay.has(k)) perDay.set(k, perDay.get(k) + 1);
    if (Date.parse(e.at) >= today - 29 * DAY) { tot += 1; if (e.rating >= 2) ok += 1; }
  }
  let streak = 0;
  for (let d = reviewedDays.has(today) ? today : today - DAY; reviewedDays.has(d); d -= DAY) streak += 1;

  const forecast = Array.from({ length: 14 }, () => 0);
  let learned = 0, learning = 0, fresh = 0;
  for (const c of store.cards) {
    const r = state.cards.get(c.id);
    if (!r || r.state === State.New) { fresh += 1; continue; }
    if (r.state === State.Review) learned += 1; else learning += 1;
    const idx = Math.max(0, Math.floor((dayKey(new Date(r.due)) - today) / DAY));
    if (idx < 14) forecast[idx] += 1;
  }
  const fdays = Array.from({ length: 14 }, (_, i) => today + i * DAY);
  const total = days.reduce((s, d) => s + perDay.get(d), 0);

  return {
    el: h('div', { class: 'page' },
      pageHead({ title: 'Statistiky', sub: `${state.log.length} hodnocení celkem · série ${streak} d` }),
      h('section', { class: 'section wide' },
        h('div', { class: 'stat-grid' },
          h('div', { class: 'stat' }, h('b', null, tot ? `${Math.round((ok / tot) * 100)} %` : '–'), h('small', null, 'úspěšnost (30 dní)')),
          h('div', { class: 'stat' }, h('b', null, String(total)), h('small', null, 'opakování za 14 dní')),
          h('div', { class: 'stat' }, h('b', null, String(learned)), h('small', null, 'karet v dlouhodobé paměti')),
          h('div', { class: 'stat' }, h('b', null, `${learning} / ${fresh}`), h('small', null, 'v učení / nových')))),
      h('section', { class: 'section' }, bars(days.map((d) => perDay.get(d)), days.map(label), 'Opakování za den', 'posledních 14 dní')),
      h('section', { class: 'section' }, bars(forecast, fdays.map(label), 'Předpověď', 'karty k opakování na příštích 14 dní (dnes vč. zpožděných)'))),
  };
}
