// Zvaliduje lekce a vytvoří public/data.json.
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildData } from './lib/parse.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { data, errors } = buildData(join(root, 'kato-data', 'lessons'));
if (errors.length) {
  console.error(`Build selhal – ${errors.length} chyb:`);
  for (const e of errors) console.error('  • ' + e);
  process.exit(1);
}
// číslo verze = počet commitů + krátký hash (v CI je potřeba fetch-depth: 0)
const git = (c) => { try { return execSync(`git ${c}`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const count = git('rev-list --count HEAD');
const sha = git('rev-parse --short HEAD');
if (count) data.version = `${count}${sha ? ` (${sha})` : ''}`;
writeFileSync(join(root, 'public', 'data.json'), JSON.stringify(data, null, 2) + '\n');
const n = data.lessons.reduce((s, l) => s + l.items.length, 0);
console.log(`OK: ${data.lessons.length} lekcí, ${n} položek → public/data.json`);
