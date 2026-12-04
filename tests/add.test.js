import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseBlock, addBlock, slugify, appendToItems } from '../scripts/lib/add.js';
import { addIdsInDir } from '../scripts/lib/ids.js';
import { buildData } from '../scripts/lib/parse.js';

const block = `=== kato
lekce: Cestování
- nádraží — la stazione
- Kdy jede vlak? — Quando parte il treno?
- jízdenka — il biglietto
    - pozn.: v Italsku nutno označit před jízdou
`;

test('parseBlock: lekce, položky, poznámky', () => {
  const b = parseBlock(block);
  assert.equal(b.lekce, 'Cestování');
  assert.equal(b.items.length, 3);
  assert.equal(b.items[2].note, 'v Italsku nutno označit před jízdou');
  assert.deepEqual(b.errors, []);
});

test('slugify odstraní diakritiku', () => {
  assert.equal(slugify('Cestování a doprava!'), 'cestovani-a-doprava');
});

test('addBlock: nová lekce, pak duplicity napříč lekcemi a přidání do existující', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kato-add-'));
  const r1 = addBlock(dir, block);
  assert.equal(r1.created, true);
  assert.equal(r1.lesson, 'cestovani');
  assert.equal(r1.added.length, 3);
  assert.equal(addIdsInDir(dir), 3);
  assert.deepEqual(buildData(dir).errors, []);

  const idsBefore = readFileSync(join(dir, 'cestovani.md'), 'utf8').match(/\^[a-z0-9]{5}/g);
  const r2 = addBlock(dir, '=== kato\nlekce: Cestování\n- nádraží — la stazione\n- letiště — l\'aeroporto\n');
  assert.equal(r2.created, false);
  assert.equal(r2.added.length, 1);
  assert.equal(r2.skipped.length, 1);
  assert.equal(r2.skipped[0].where, 'Cestování');
  addIdsInDir(dir);
  const after = readFileSync(join(dir, 'cestovani.md'), 'utf8');
  for (const id of idsBefore) assert.ok(after.includes(id), 'existující ID se nesmí změnit');
  assert.equal(buildData(dir).data.lessons[0].items.length, 4);

  // duplicita v jiné lekci
  const r3 = addBlock(dir, "=== kato\nlekce: Jiná\n- vlak — il treno\n- letiště — L'aeroporto\n");
  assert.equal(r3.created, true);
  assert.equal(r3.added.length, 1);
  assert.equal(r3.skipped[0].where, 'Cestování');
});

test('addBlock: bez lekce vrací needsLesson, nic nezapíše', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kato-add-'));
  const r = addBlock(dir, '- a — b\n');
  assert.equal(r.ok, false);
  assert.equal(r.needsLesson, true);
});

test('appendToItems: vloží před sekci Poznámky', () => {
  const t = '---\nid: x\n---\n## Položky\n\n- a — b ^aaaaa\n\n## Poznámky\n\ntext\n';
  const out = appendToItems(t, '- c — d');
  assert.match(out, /- a — b \^aaaaa\n- c — d\n\n## Poznámky\n\ntext\n$/);
});
