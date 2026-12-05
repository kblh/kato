// Souhrny nad store + průběhem (Domů, Lekce, Statistiky).
import { store } from './store.js';
import { state } from './progress.js';
import { getSettings } from './settings.js';
import { buildQueue, State, endOfDay } from './srs.js';

export function queueFor(lessonId = null, now = new Date(), early = false) {
  return buildQueue({ cards: store.cards, states: state.cards, log: state.log, settings: getSettings(), now, lessonId, early });
}

/** Dnešní počty: k opakování (učení + opakování) a nových karet. */
export function todayOverview(now = new Date()) {
  const q = queueFor(null, now);
  return { due: q.learning.length + q.review.length, fresh: q.fresh.length };
}

export function lessonSummary(lesson, now = new Date()) {
  const eod = endOfDay(now).getTime();
  let fresh = 0, learned = 0, learning = 0, due = 0;
  for (const it of lesson.items) {
    for (const dir of ['it-cs', 'cs-it']) {
      const rec = state.cards.get(`${it.id}:${dir}`);
      if (!rec || rec.state === State.New) { fresh += 1; continue; }
      if (rec.state === State.Review) learned += 1; else learning += 1;
      const d = Date.parse(rec.due);
      if (rec.state === State.Review ? d <= eod : d <= now.getTime()) due += 1;
    }
  }
  const total = lesson.items.length * 2;
  const touched = total - fresh;
  return { items: lesson.items.length, cards: total, fresh, learned, learning, due, started: touched > 0 };
}
