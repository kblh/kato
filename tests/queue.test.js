import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQueue, Session, makeScheduler, applyRating, previewIntervals, formatInterval, Rating, State } from '../public/app/srs.js';

const mk = (lessonId, ids) => ids.flatMap((id, i) => ['it-cs', 'cs-it'].map((dir) => ({ id: `${id}:${dir}`, itemId: id, dir, lessonId, itemIndex: i })));
const NOW = new Date('2026-12-04T12:00:00');
const base = { settings: { newPerDay: 20, reviewsPerDay: 200 }, now: NOW };

test('fronta: nové karty v pořadí, jedna strana položky denně (sourozenec se odloží)', () => {
  const cards = mk('l1', ['aaaaa', 'bbbbb', 'ccccc']);
  const q = buildQueue({ ...base, cards, states: new Map(), log: [] });
  assert.deepEqual(q.fresh.map((x) => x.card.id), ['aaaaa:it-cs', 'bbbbb:it-cs', 'ccccc:it-cs']);
});

test('fronta: cs→it se odemkne až po zahájení it→cs', () => {
  const cards = mk('l1', ['aaaaa']);
  const rev = '2026-12-01T08:00:00';
  const states = new Map([['aaaaa:it-cs', { due: '2026-12-20T08:00:00', state: State.Review, reps: 2, lapses: 0, stability: 5, difficulty: 5, last_review: rev }]]);
  const q = buildQueue({ ...base, cards, states, log: [] });
  assert.deepEqual(q.fresh.map((x) => x.card.id), ['aaaaa:cs-it']);
});

test('fronta: limit nových karet se odečítá od dnešních', () => {
  const cards = mk('l1', ['aaaaa', 'bbbbb', 'ccccc']);
  const log = [{ card: 'aaaaa:it-cs', rating: 3, at: new Date(NOW.getTime() - 3600e3).toISOString() }];
  const states = new Map([['aaaaa:it-cs', { due: '2026-12-04T11:10:00', state: State.Learning, reps: 1, lapses: 0, stability: 1, difficulty: 5, last_review: new Date(NOW.getTime() - 3600e3).toISOString() }]]);
  const q = buildQueue({ ...base, settings: { newPerDay: 2, reviewsPerDay: 200 }, cards, states, log });
  assert.equal(q.fresh.length, 1); // 2 − 1 dnes založená
  assert.equal(q.learning.length, 1);
  assert.equal(q.fresh[0].card.id, 'bbbbb:it-cs'); // sourozenec aaaaa:cs-it je odložen
});

test('fronta: sourozenec zkoušený dnes se odkládá na zítřek', () => {
  const cards = mk('l1', ['aaaaa']);
  const rev = new Date(NOW.getTime() - 3600e3).toISOString();
  const states = new Map([
    ['aaaaa:cs-it', { due: '2026-12-10T08:00:00', state: State.Review, reps: 3, lapses: 0, stability: 5, difficulty: 5, last_review: rev }],
    ['aaaaa:it-cs', { due: '2026-12-03T08:00:00', state: State.Review, reps: 3, lapses: 0, stability: 5, difficulty: 5, last_review: '2026-12-01T08:00:00' }],
  ]);
  const log = [{ card: 'aaaaa:cs-it', rating: 3, at: rev }];
  const q = buildQueue({ ...base, cards, states, log });
  assert.equal(q.review.length, 0);
  // druhý den už přijde na řadu
  const q2 = buildQueue({ ...base, now: new Date('2026-12-05T08:00:00'), cards, states, log });
  assert.deepEqual(q2.review.map((x) => x.card.id), ['aaaaa:it-cs']);
});

test('fronta: limit opakování; učení před opakováním před novými; jen jedna lekce', () => {
  const cards = [...mk('l1', ['aaaaa', 'bbbbb']), ...mk('l2', ['ccccc'])];
  const old = '2026-11-01T08:00:00';
  const states = new Map([
    ['aaaaa:cs-it', { due: '2026-12-03T08:00:00', state: State.Review, reps: 3, lapses: 0, stability: 5, difficulty: 5, last_review: old }],
    ['bbbbb:cs-it', { due: '2026-12-02T08:00:00', state: State.Review, reps: 3, lapses: 0, stability: 5, difficulty: 5, last_review: old }],
    ['ccccc:cs-it', { due: '2026-12-04T11:59:00', state: State.Relearning, reps: 3, lapses: 1, stability: 5, difficulty: 5, last_review: old }],
  ]);
  const q = buildQueue({ ...base, settings: { newPerDay: 20, reviewsPerDay: 1 }, cards, states, log: [] });
  assert.equal(q.review.length, 1);
  assert.equal(q.review[0].card.id, 'bbbbb:cs-it'); // nejdřív nejstarší due
  assert.equal(q.learning.length, 1); // učení se do limitu opakování nepočítá
  const only = buildQueue({ ...base, cards, states, log: [], lessonId: 'l2' });
  const all = [...only.learning, ...only.review, ...only.fresh];
  assert.ok(all.length > 0 && all.every((x) => x.card.lessonId === 'l2'));
});

test('sezení: „Znovu“ vrátí kartu až po vypršení krátkého intervalu', () => {
  const cards = mk('l1', ['aaaaa']);
  const sched = makeScheduler(0.9);
  const s = new Session(buildQueue({ ...base, cards, states: new Map(), log: [] }), sched);
  const first = s.next(NOW);
  assert.equal(first.card.id, 'aaaaa:it-cs');
  const { rec, entry } = s.answer(first, Rating.Again, NOW);
  assert.equal(rec.state, State.Learning);
  assert.equal(entry.rating, 1);
  const w = s.next(NOW);
  assert.ok(w.wait > 0 && w.wait <= 2 * 60e3, 'čeká na krátký interval');
  const later = new Date(NOW.getTime() + 2 * 60e3);
  assert.equal(s.next(later).card.id, 'aaaaa:it-cs');
  const r2 = s.answer(s.next(later), Rating.Easy, later);
  assert.equal(r2.rec.state, State.Review);
  assert.equal(s.next(later), null);
});

test('náhled intervalů: čtyři tlačítka, rostoucí intervaly', () => {
  const sched = makeScheduler(0.9);
  const iv = previewIntervals(sched, null, NOW);
  assert.deepEqual(Object.keys(iv), ['1', '2', '3', '4']);
  assert.equal(iv[1], '1 min');
  assert.equal(iv[3], '10 min');
  assert.match(iv[4], /(d|měs)$/);
  const rec = applyRating(sched, null, Rating.Easy, NOW);
  assert.match(previewIntervals(sched, rec, new Date(rec.due))[3], /(d|měs)$/);
});

test('formatInterval', () => {
  assert.equal(formatInterval(30e3), '1 min');
  assert.equal(formatInterval(10 * 60e3), '10 min');
  assert.equal(formatInterval(5 * 3600e3), '5 h');
  assert.equal(formatInterval(3 * 86400e3), '3 d');
  assert.equal(formatInterval(90 * 86400e3), '3 měs');
});

test('early: všechny učené karty bez nových, bez limitu', () => {
  const cards = [
    { id: 'a:cs-it', itemId: 'a', lessonId: 'l1' }, { id: 'b:cs-it', itemId: 'b', lessonId: 'l1' }, { id: 'c:cs-it', itemId: 'c', lessonId: 'l1' },
  ];
  const states = new Map([['a:cs-it', { state: State.Review, due: '2027-03-01T00:00:00Z' }], ['b:cs-it', { state: State.Learning, due: '2026-12-31T00:00:00Z' }]]);
  const q = buildQueue({ cards, states, log: [], settings: { newPerDay: 20, reviewsPerDay: 0 }, now: new Date('2026-12-05T10:00:00'), early: true });
  assert.equal(q.review.length, 2);
  assert.equal(q.fresh.length, 0);
  assert.equal(q.review[0].card.id, 'b:cs-it');
});
