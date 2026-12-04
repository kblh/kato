import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseLesson, buildData } from '../scripts/lib/parse.js';

const good = `---
id: cestovani
title: Cestování
order: 3
tags: [a2, cestovani]
---
## Položky

- nádraží — la stazione ^k7f2a
- Kdy jede vlak? — Quando parte il treno? ^m3q9z
- jízdenka — il biglietto ^p8d1c
    - pozn.: v Italsku nutno označit před jízdou

## Poznámky

Volný text ke **gramatice**.
`;

test('parser: platná lekce', () => {
  const { lesson, errors } = parseLesson(good, 'cestovani.md');
  assert.deepEqual(errors, []);
  assert.equal(lesson.title, 'Cestování');
  assert.equal(lesson.order, 3);
  assert.deepEqual(lesson.tags, ['a2', 'cestovani']);
  assert.equal(lesson.items.length, 3);
  assert.deepEqual(lesson.items[0], { id: 'k7f2a', cs: 'nádraží', it: 'la stazione' });
  assert.equal(lesson.items[2].note, 'v Italsku nutno označit před jízdou');
  assert.equal(lesson.items[1].note, undefined);
  assert.match(lesson.notesHtml, /<strong>gramatice<\/strong>/);
});

test('parser: chybějící ID zastaví build', () => {
  const { errors } = parseLesson(good.replace(' ^k7f2a', ''), 'cestovani.md');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /chybí ID/);
});

test('parser: chybějící oddělovač, prázdná strana', () => {
  const a = parseLesson(good.replace('nádraží — la stazione', 'nádraží la stazione'), 'cestovani.md');
  assert.match(a.errors.join('\n'), /oddělovač/);
  const b = parseLesson(good.replace('nádraží — la stazione', 'nádraží —  '), 'cestovani.md');
  assert.ok(b.errors.length > 0);
  const c = parseLesson(good.replace('nádraží — la stazione', ' — la stazione'), 'cestovani.md');
  assert.match(c.errors.join('\n'), /prázdná česká/);
});

test('parser: ID lekce musí odpovídat názvu souboru', () => {
  const { errors } = parseLesson(good, 'jidlo.md');
  assert.match(errors.join('\n'), /neshoduje/);
});

test('parser: neplatný formát ID', () => {
  const { errors } = parseLesson(good.replace('^k7f2a', '^ABC'), 'cestovani.md');
  assert.match(errors.join('\n'), /neplatné ID/);
});

test('parser: poznámka se nepřilepí k položce s chybou', () => {
  const t = good.replace('- jízdenka — il biglietto ^p8d1c', '- jízdenka il biglietto ^p8d1c');
  const { lesson } = parseLesson(t, 'cestovani.md');
  assert.equal(lesson.items.some((i) => i.note), false);
});

test('buildData: duplicitní ID napříč lekcemi', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kato-'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'cestovani.md'), good);
  writeFileSync(join(dir, 'jidlo.md'), good.replace('id: cestovani', 'id: jidlo').replace('order: 3', 'order: 1'));
  const { errors, data } = buildData(dir, new Date('2026-12-04T10:00:00Z'));
  assert.ok(errors.some((e) => /duplicitní ID/.test(e)));
  assert.deepEqual(data.lessons.map((l) => l.id), ['jidlo', 'cestovani']); // řazení podle order
  assert.equal(data.builtAt, '2026-12-04T10:00:00.000Z');
});
