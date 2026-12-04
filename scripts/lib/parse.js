// Parser lekcí kato: frontmatter + položky `česky — italsky ^id` + poznámky.
import YAML from 'yaml';
import { readdirSync, readFileSync } from 'node:fs';
import { join, basename } from 'node:path';

export const SEP = ' — ';
export const ID_RE = /^[a-z0-9]{5}$/;
const ITEM_RE = /^[-*]\s+(.*)$/;
const NOTE_RE = /^\s+[-*]\s+pozn\.:\s*(.*)$/i;

export function splitFrontmatter(text) {
  const m = text.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { meta: null, body: text };
  return { meta: YAML.parse(m[1]) ?? {}, body: m[2] };
}

/** Rozdělí tělo na sekce podle nadpisů `## `. */
export function sections(body) {
  const out = {};
  let cur = null;
  for (const line of body.split(/\r?\n/)) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) { cur = h[1]; out[cur] = []; continue; }
    if (cur) out[cur].push(line);
  }
  return out;
}

/** Zpracuje jednu položku `česky — italsky ^id`; vrací {cs,it,id,error}. */
export function parseItemText(raw) {
  let text = raw.trim();
  let id = null;
  const idm = text.match(/\s\^([A-Za-z0-9_-]+)$/);
  if (idm) { id = idm[1]; text = text.slice(0, idm.index).trim(); }
  const m = text.match(/(?:^|\s)—(?:\s|$)/); // dlouhá pomlčka s mezerami (na kraji řádku jde o prázdnou stranu)
  if (!m) return { id, error: 'chybí oddělovač „ — “' };
  const cs = text.slice(0, m.index).trim();
  const it = text.slice(m.index + m[0].length).trim();
  if (!cs) return { id, cs, it, error: 'prázdná česká strana' };
  if (!it) return { id, cs, it, error: 'prázdná italská strana' };
  return { id, cs, it };
}

/** Rozparsuje položky ze sekce `## Položky` (řádky). */
export function parseItems(lines) {
  const items = [];
  const errors = [];
  let current = null; // poslední platná položka (kvůli vnořené poznámce)
  lines.forEach((line, idx) => {
    if (!line.trim()) return;
    const nm = line.match(NOTE_RE);
    if (nm) {
      if (current) current.note = nm[1].trim();
      return;
    }
    const im = line.match(ITEM_RE);
    if (!im || /^\s/.test(line)) return; // ostatní řádky se ignorují
    current = null;
    const r = parseItemText(im[1]);
    if (r.error) { errors.push({ line: idx, message: `${r.error}: „${im[1]}“` }); return; }
    if (!r.id) errors.push({ line: idx, message: `chybí ID: „${im[1]}“ (spusť npm run add-ids)`, kind: 'missing-id' });
    else if (!ID_RE.test(r.id)) { errors.push({ line: idx, message: `neplatné ID ^${r.id} (5 znaků a-z0-9)` }); return; }
    current = { id: r.id, cs: r.cs, it: r.it };
    items.push(current);
  });
  return { items, errors };
}

// --- minimální Markdown → HTML pro sekci Poznámky ---
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
}
export function mdToHtml(lines) {
  const html = [];
  let para = [];
  let list = null;
  const flushP = () => { if (para.length) { html.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const flushL = () => { if (list) { html.push(`<${list.t}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.t}>`); list = null; } };
  for (const line of lines) {
    const t = line.trim();
    let m;
    if (!t) { flushP(); flushL(); continue; }
    if ((m = t.match(/^(#{3,6})\s+(.*)$/))) { flushP(); flushL(); const n = m[1].length; html.push(`<h${n}>${inline(m[2])}</h${n}>`); continue; }
    if ((m = t.match(/^[-*]\s+(.*)$/))) { flushP(); if (!list || list.t !== 'ul') { flushL(); list = { t: 'ul', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = t.match(/^\d+[.)]\s+(.*)$/))) { flushP(); if (!list || list.t !== 'ol') { flushL(); list = { t: 'ol', items: [] }; } list.items.push(m[1]); continue; }
    flushL(); para.push(t);
  }
  flushP(); flushL();
  return html.join('');
}

/** Rozparsuje jeden soubor lekce. */
export function parseLesson(text, filename) {
  const errors = [];
  const fileId = basename(filename).replace(/\.md$/, '');
  let meta, body;
  try { ({ meta, body } = splitFrontmatter(text)); }
  catch (e) { return { lesson: null, errors: [`${filename}: neplatný frontmatter (${e.message})`] }; }
  if (!meta) return { lesson: null, errors: [`${filename}: chybí frontmatter`] };
  if (meta.id !== fileId) errors.push(`${filename}: ID lekce „${meta.id}“ se neshoduje s názvem souboru „${fileId}“`);
  if (!meta.title) errors.push(`${filename}: chybí title`);
  const sec = sections(body);
  const { items, errors: ie } = parseItems(sec['Položky'] ?? []);
  for (const e of ie) errors.push(`${filename}:${e.message}`);
  const notes = sec['Poznámky'];
  const lesson = {
    id: String(meta.id ?? fileId),
    title: String(meta.title ?? fileId),
    order: Number(meta.order ?? 9999),
    tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
    notesHtml: notes && notes.some((l) => l.trim()) ? mdToHtml(notes) : '',
    items,
  };
  return { lesson, errors };
}

/** Sestaví data.json ze složky lekcí. Vrací {data, errors}. */
export function buildData(lessonsDir, now = new Date()) {
  const errors = [];
  const lessons = [];
  const files = readdirSync(lessonsDir).filter((f) => f.endsWith('.md')).sort();
  for (const f of files) {
    const text = readFileSync(join(lessonsDir, f), 'utf8');
    const r = parseLesson(text, f);
    errors.push(...r.errors);
    if (!r.lesson) continue;
    lessons.push(r.lesson);
  }
  const seen = new Map();
  for (const l of lessons) for (const it of l.items) {
    if (!it.id) continue;
    if (seen.has(it.id)) errors.push(`duplicitní ID ^${it.id} (${seen.get(it.id)} a ${l.id})`);
    else seen.set(it.id, l.id);
  }
  lessons.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return { data: { builtAt: now.toISOString(), lessons }, errors };
}

