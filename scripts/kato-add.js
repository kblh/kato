// CLI skillu kato-add:  node scripts/kato-add.js [--lesson "Název"] [--tags a1,jidlo] [--dry-run] [soubor]
// Blok `=== kato` se čte ze souboru nebo ze stdin. Po zápisu doplní ID (add-ids) a spustí build.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { addBlock } from './lib/add.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = { tags: [] };
let file = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--lesson') opt.lessonTitle = args[++i];
  else if (args[i] === '--tags') opt.tags = args[++i].split(',').map((s) => s.trim()).filter(Boolean);
  else if (args[i] === '--dry-run') opt.dryRun = true;
  else file = args[i];
}
const text = readFileSync(file ?? 0, 'utf8');
const r = addBlock(join(root, 'kato-data', 'lessons'), text, opt);
if (!r.ok) {
  console.error('Chyba: ' + r.errors.join('; '));
  process.exit(r.needsLesson ? 2 : 1); // 2 = zeptej se, kam položky patří
}
const sum = `Lekce „${r.title}“ (${r.lesson}${r.created ? ', nová' : ''}): přidáno ${r.added.length}, přeskočeno ${r.skipped.length}.`;
console.log(sum);
for (const s of r.skipped) console.log(`  přeskočeno: ${s.it} (už je v: ${s.where})`);
if (opt.dryRun || !r.added.length) process.exit(0);
for (const script of ['add-ids.js', 'build.js']) {
  const p = spawnSync(process.execPath, [join(root, 'scripts', script)], { stdio: 'inherit' });
  if (p.status) process.exit(p.status);
}
