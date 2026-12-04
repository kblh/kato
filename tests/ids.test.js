import test from 'node:test';
import assert from 'node:assert/strict';
import { addIdsToText, newId, collectIds } from '../scripts/lib/ids.js';
import { parseLesson, ID_RE } from '../scripts/lib/parse.js';

const text = `---
id: x
title: X
order: 1
---
## Položky

- a — b ^aaaaa
- c — d
    - pozn.: poznámka
- e — f

## Poznámky

- ne — položka
`;

test('add-ids: doplní jen chybějící ID, existující nezmění, poznámky a sekci Poznámky nechá být', () => {
  const used = new Set(collectIds(text));
  const r = addIdsToText(text, used);
  assert.equal(r.added, 2);
  assert.match(r.text, /- a — b \^aaaaa\n/);
  assert.match(r.text, /- c — d \^[a-z0-9]{5}\n    - pozn\.: poznámka\n/);
  assert.match(r.text, /- ne — položka\n/); // sekce Poznámky bez ID
  const { errors, lesson } = parseLesson(r.text, 'x.md');
  assert.deepEqual(errors, []);
  assert.equal(new Set(lesson.items.map((i) => i.id)).size, 3);
});

test('add-ids: ID jsou náhodná, 5 znaků a unikátní', () => {
  const used = new Set(['aaaaa']);
  let i = 0;
  const seq = [0, 0, 0, 0, 0, 1, 2, 3, 4, 5]; // první pokus kolize s „aaaaa“
  const id = newId(used, () => seq[i++]);
  assert.equal(id, 'bcdef');
  assert.ok(ID_RE.test(id));
  assert.ok(used.has('bcdef'));
});

test('add-ids: druhé spuštění nic nemění', () => {
  const used = new Set(collectIds(text));
  const once = addIdsToText(text, used).text;
  const twice = addIdsToText(once, new Set(collectIds(once)));
  assert.equal(twice.added, 0);
  assert.equal(twice.text, once);
});
