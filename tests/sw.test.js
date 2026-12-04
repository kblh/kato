import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('service worker předcachuje všechny moduly aplikace (offline)', () => {
  const sw = readFileSync('public/sw.js', 'utf8');
  for (const dir of ['app', 'app/views', 'app/ui']) {
    for (const f of readdirSync(`public/${dir}`).filter((x) => x.endsWith('.js'))) {
      assert.ok(sw.includes(`'${dir}/${f}'`), `${dir}/${f} chybí v SHELL`);
    }
  }
});
