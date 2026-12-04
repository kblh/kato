import { randomInt } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ID_RE, SEP } from './parse.js';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Náhodné ID (nikdy z textu), unikátní vůči `used`. `rand(n)` vrací 0..n-1. */
export function newId(used, rand = randomInt) {
  for (;;) {
    let id = '';
    for (let i = 0; i < 5; i++) id += ALPHABET[rand(ALPHABET.length)];
    if (!used.has(id)) { used.add(id); return id; }
  }
}

/** Najde všechna ID použitá v textu (položky tvaru `… ^id`). */
export function collectIds(text) {
  const ids = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^[-*]\s+.*\s\^([a-z0-9]{5})\s*$/);
    if (m) ids.push(m[1]);
  }
  return ids;
}

/** Doplní chybějící ID u položek sekce `## Položky`. Vrací {text, added}. */
export function addIdsToText(text, used, rand = randomInt) {
  const lines = text.split('\n');
  let inItems = false;
  let added = 0;
  const out = lines.map((line) => {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) { inItems = h[1] === 'Položky'; return line; }
    if (!inItems) return line;
    const m = line.match(/^([-*]\s+)(.*?)(\r?)$/);
    if (!m || !m[2].includes(SEP)) return line;
    if (/\s\^[A-Za-z0-9_-]+$/.test(m[2])) return line;
    added += 1;
    return `${m[1]}${m[2].trimEnd()} ^${newId(used, rand)}${m[3]}`;
  });
  return { text: out.join('\n'), added };
}

/** Projde složku lekcí, doplní chybějící ID přímo do souborů. */
export function addIdsInDir(dir, rand = randomInt) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
  const texts = new Map(files.map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
  const used = new Set();
  for (const t of texts.values()) for (const id of collectIds(t)) used.add(id);
  let total = 0;
  for (const [f, t] of texts) {
    const r = addIdsToText(t, used, rand);
    if (r.added) { writeFileSync(join(dir, f), r.text); total += r.added; }
  }
  return total;
}
export { ID_RE };
