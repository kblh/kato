import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeProgress, sameProgress } from '../public/app/merge.js';
import { replayLog, makeScheduler, applyRating, Rating, State } from '../public/app/srs.js';

const rec = (last, extra = {}) => ({ due: '2026-12-07T08:00:00Z', stability: 3, difficulty: 5, state: 2, reps: 1, lapses: 0, last_review: last, ...extra });

test('merge: logy se sjednotí podle card+at a seřadí', () => {
  const a = { version: 1, cards: {}, log: [{ card: 'x:cs-it', rating: 3, at: '2026-12-04T09:00:00Z', device: 'mobil' }, { card: 'x:cs-it', rating: 3, at: '2026-12-04T08:00:00Z', device: 'mobil' }] };
  const b = { version: 1, cards: {}, log: [{ card: 'x:cs-it', rating: 3, at: '2026-12-04T08:00:00Z', device: 'mobil' }, { card: 'y:cs-it', rating: 1, at: '2026-12-04T08:30:00Z', device: 'desktop' }] };
  const m = mergeProgress(a, b);
  assert.deepEqual(m.log.map((e) => e.at), ['2026-12-04T08:00:00Z', '2026-12-04T08:30:00Z', '2026-12-04T09:00:00Z']);
  assert.equal(m.log.length, 3); // duplicitní záznam jen jednou
});

test('merge: u karty vyhraje novější last_review, žádná karta se neztratí', () => {
  const a = { cards: { 'x:cs-it': rec('2026-12-04T08:00:00Z', { reps: 1 }), 'only-a:cs-it': rec('2026-12-01T00:00:00Z') }, log: [] };
  const b = { cards: { 'x:cs-it': rec('2026-12-04T09:00:00Z', { reps: 2 }), 'only-b:it-cs': rec('2026-12-02T00:00:00Z') }, log: [] };
  const m = mergeProgress(a, b);
  assert.equal(m.cards['x:cs-it'].reps, 2);
  assert.ok(m.cards['only-a:cs-it'] && m.cards['only-b:it-cs']);
  assert.equal(mergeProgress(b, a).cards['x:cs-it'].reps, 2); // komutativní
});

test('merge: s prázdným/chybějícím průběhem a idempotence', () => {
  const a = { cards: { 'x:cs-it': rec('2026-12-04T08:00:00Z') }, log: [{ card: 'x:cs-it', rating: 3, at: '2026-12-04T08:00:00Z' }] };
  assert.deepEqual(mergeProgress(a, null).cards, a.cards);
  const m = mergeProgress(a, a);
  assert.ok(sameProgress(m, a));
});

test('replay: stav z logu odpovídá postupnému hodnocení', () => {
  const s = makeScheduler(0.9);
  const log = [
    { card: 'k:cs-it', rating: Rating.Good, at: '2026-12-04T08:00:00Z' },
    { card: 'k:cs-it', rating: Rating.Good, at: '2026-12-04T08:10:00Z' },
    { card: 'k:cs-it', rating: Rating.Good, at: '2026-12-07T08:00:00Z' },
  ];
  let r = null;
  for (const e of log) r = applyRating(s, r, e.rating, new Date(e.at));
  const replayed = replayLog([...log].reverse(), s); // pořadí v logu nehraje roli
  assert.deepEqual(replayed['k:cs-it'], r);
  assert.equal(r.state, State.Review);
  assert.equal(r.last_review, '2026-12-07T08:00:00.000Z');
});

test('replay: stejný stav po změně pořadí zařízení (dvě zařízení)', () => {
  const s = makeScheduler(0.9);
  const mob = { cards: {}, log: [{ card: 'k:cs-it', rating: 3, at: '2026-12-04T08:00:00Z', device: 'mobil' }] };
  const desk = { cards: {}, log: [{ card: 'k:it-cs', rating: 2, at: '2026-12-04T08:05:00Z', device: 'desktop' }] };
  const m = mergeProgress(mob, desk);
  const cards = replayLog(m.log, s);
  assert.deepEqual(Object.keys(cards).sort(), ['k:cs-it', 'k:it-cs']);
});

test('merge: reset položky se nevrátí z druhého zařízení, novější hodnocení po resetu ano', () => {
  const old = { card: 'x:cs-it', rating: 3, at: '2026-12-04T08:00:00Z' };
  const fresh = { card: 'x:cs-it', rating: 3, at: '2026-12-06T08:00:00Z' };
  const other = { card: 'y:cs-it', rating: 3, at: '2026-12-04T08:00:00Z' };
  const rec = (last) => ({ due: '2026-12-09T00:00:00Z', stability: 1, difficulty: 5, state: 2, reps: 1, lapses: 0, last_review: last });
  const reset = { cards: {}, log: [], resets: { x: '2026-12-05T00:00:00Z' } }; // zařízení A resetovalo
  const stale = { cards: { 'x:cs-it': rec(old.at), 'y:cs-it': rec(other.at) }, log: [old, other] }; // zařízení B ještě ne
  const m = mergeProgress(reset, stale);
  assert.deepEqual(m.log, [other]);
  assert.deepEqual(Object.keys(m.cards), ['y:cs-it']);
  const later = mergeProgress(m, { cards: { 'x:cs-it': rec(fresh.at) }, log: [fresh] });
  assert.equal(later.log.length, 2);
  assert.ok(later.cards['x:cs-it']);
  assert.ok(!sameProgress(m, { ...m, resets: {} }));
});

import { parseProgress } from '../public/app/merge.js';
test('parseProgress: platná záloha a odmítnutí cizích souborů', () => {
  const ok = parseProgress(JSON.stringify({ version: 1, cards: { 'a:b:0': { last_review: '2026-01-01T00:00:00Z' } }, log: [{ card: 'a:b:0', at: '2026-01-01T00:00:00Z' }] }));
  assert.deepEqual(ok.resets, {});
  assert.throws(() => parseProgress('nejson'), /JSON/);
  assert.throws(() => parseProgress('{"a":1}'), /nevypadá/);
  assert.throws(() => parseProgress('{"version":2,"cards":{},"log":[]}'), /verze/);
  assert.throws(() => parseProgress('{"cards":{},"log":[{"card":"x"}]}'), /log/);
});
