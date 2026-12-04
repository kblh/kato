// Logika skillu kato-add: blok `=== kato` → soubory lekcí.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEP, parseLesson, splitFrontmatter } from './parse.js';

export const norm = (s) => s.toLowerCase().normalize('NFC').replace(/[.!?…]+$/u, '').replace(/\s+/g, ' ').trim();

export function slugify(title) {
  return title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'lekce';
}

/** Rozparsuje blok z ita-voc/ita-tra. Tolerantní: odrážky `-`/`*`, oddělovač —, –, =. */
export function parseBlock(text) {
  const items = [];
  const errors = [];
  let lekce = null;
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim() || /^```/.test(line.trim()) || /^===\s*kato\s*$/i.test(line.trim())) continue;
    const lm = line.match(/^lekce:\s*(.+)$/i);
    if (lm) { lekce = lm[1].trim(); continue; }
    const nm = line.match(/^\s+[-*]\s+pozn\.:\s*(.+)$/i);
    if (nm) { if (cur) cur.note = nm[1].trim(); continue; }
    const im = line.match(/^[-*]\s+(.+)$/);
    if (!im) { errors.push(`nerozpoznaný řádek: „${line.trim()}“`); continue; }
    const body = im[1].replace(/\s\^[a-z0-9]{5}$/, ''); // případné existující ID se zahodí
    const m = body.match(/^(.+?)\s+(?:—|–|=)\s+(.+)$/);
    if (!m) { errors.push(`chybí oddělovač „ — “: „${body}“`); cur = null; continue; }
    cur = { cs: m[1].trim(), it: m[2].trim() };
    items.push(cur);
  }
  return { lekce, items, errors };
}

/** Načte existující lekce: [{file,id,title,order,text, items:[{it}]}] */
export function loadLessons(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const text = readFileSync(join(dir, f), 'utf8');
    const { lesson } = parseLesson(text, f);
    const meta = splitFrontmatter(text).meta ?? {};
    return { file: f, id: String(meta.id ?? f.replace(/\.md$/, '')), title: String(meta.title ?? ''), order: Number(meta.order ?? 0), text, items: lesson?.items ?? [] };
  });
}

export function formatItem(it) {
  return `- ${it.cs}${SEP}${it.it}` + (it.note ? `\n    - pozn.: ${it.note}` : '');
}

/**
 * Přidá položky do lekcí. `lessonTitle` přebíjí řádek `lekce:` z bloku.
 * Vrací souhrn; nic nezapisuje, když chybí název lekce (needsLesson).
 */
export function addBlock(dir, blockText, { lessonTitle, tags = [], dryRun = false } = {}) {
  const block = parseBlock(blockText);
  const title = lessonTitle || block.lekce;
  if (block.errors.length) return { ok: false, errors: block.errors };
  if (!block.items.length) return { ok: false, errors: ['v bloku nejsou žádné položky'] };
  if (!title) return { ok: false, needsLesson: true, errors: ['chybí název lekce (řádek „lekce:“)'] };

  const lessons = loadLessons(dir);
  const known = new Map();
  for (const l of lessons) for (const it of l.items) known.set(norm(it.it), l.title || l.id);

  const added = [];
  const skipped = [];
  const seen = new Set();
  for (const it of block.items) {
    const k = norm(it.it);
    if (known.has(k)) skipped.push({ ...it, where: known.get(k) });
    else if (seen.has(k)) skipped.push({ ...it, where: 'tento blok' });
    else { seen.add(k); added.push(it); }
  }

  const slug = slugify(title);
  const existing = lessons.find((l) => l.id === slug || norm(l.title) === norm(title));
  const id = existing ? existing.id : slug;
  const file = join(dir, `${id}.md`);
  const result = { ok: true, lesson: id, title: existing?.title || title, created: !existing, added, skipped, errors: [] };
  if (dryRun || !added.length) return result;

  const lines = added.map(formatItem).join('\n');
  if (existing) {
    result.file = file;
    writeFileSync(file, appendToItems(existing.text, lines));
  } else {
    const order = lessons.reduce((m, l) => Math.max(m, l.order), 0) + 1;
    const tagStr = tags.length ? `[${tags.join(', ')}]` : '[]';
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, `---\nid: ${yq(id)}\ntitle: ${yq(title)}\norder: ${order}\ntags: ${tagStr}\n---\n## Položky\n\n${lines}\n`);
    result.file = file;
    result.order = order;
  }
  return result;
}

/** Vloží řádky na konec sekce `## Položky` (před další `##`). */
export function appendToItems(text, lines) {
  const arr = text.split('\n');
  const start = arr.findIndex((l) => /^##\s+Položky\s*$/.test(l));
  if (start < 0) return text.replace(/\s*$/, '\n') + `\n## Položky\n\n${lines}\n`;
  let end = arr.findIndex((l, i) => i > start && /^##\s+/.test(l));
  if (end < 0) end = arr.length;
  let last = end - 1;
  while (last > start && !arr[last].trim()) last -= 1;
  const tail = arr.slice(last + 1, end);
  const out = [...arr.slice(0, last + 1), ...lines.split('\n')];
  if (end < arr.length) out.push('', ...arr.slice(end)); else out.push(...(tail.length ? [''] : []));
  return out.join('\n').replace(/\n*$/, '\n');
}

/** Uvozovky okolo hodnot, které by YAML četlo jako číslo/bool/null (např. „001“). */
function yq(v) {
  return /^[\d.+-]|^(true|false|null|yes|no|on|off|~)$/i.test(v) ? JSON.stringify(v) : v;
}
