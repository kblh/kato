// GitHub Gist API: čtení, zápis a založení gistu s průběhem (progress.json).
const API = 'https://api.github.com';
export const FILE = 'progress.json';
export const DESCRIPTION = 'kato-progress';

export class GistError extends Error {
  constructor(kind, message, status) { super(message); this.kind = kind; this.status = status; }
}

const headers = (token) => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
});

async function call(token, path, init = {}) {
  let res;
  try { res = await fetch(API + path, { ...init, headers: { ...headers(token), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } }); }
  catch (e) { throw new GistError('offline', 'Bez připojení', 0); }
  if (res.status === 401 || res.status === 403) throw new GistError('auth', 'Token je neplatný nebo nemá oprávnění Gists', res.status);
  if (res.status === 404) throw new GistError('notfound', 'Gist nebyl nalezen', 404);
  if (!res.ok) throw new GistError('http', `GitHub API: ${res.status}`, res.status);
  return res.json();
}

/** Načte průběh z gistu (při zkrácení souboru dotáhne raw_url). Vrací objekt nebo null, když je soubor prázdný. */
export async function readGist(token, id) {
  const g = await call(token, `/gists/${encodeURIComponent(id)}`);
  const f = g.files?.[FILE];
  if (!f) return null;
  let text = f.content;
  if (f.truncated && f.raw_url) {
    const r = await fetch(f.raw_url);
    if (!r.ok) throw new GistError('http', `raw: ${r.status}`, r.status);
    text = await r.text();
  }
  if (!text || !text.trim()) return null;
  try { return JSON.parse(text); } catch { throw new GistError('parse', 'progress.json v gistu je poškozený'); }
}

export async function writeGist(token, id, progress) {
  await call(token, `/gists/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify(progress) } } }),
  });
}

/** Založí nový secret gist. Vrací jeho ID. */
export async function createGist(token, progress) {
  const g = await call(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({ description: DESCRIPTION, public: false, files: { [FILE]: { content: JSON.stringify(progress) } } }),
  });
  return g.id;
}

/** Najde gist podle popisu `kato-progress`. Vrací ID nebo null. */
export async function findGist(token) {
  for (let page = 1; page <= 10; page++) {
    const list = await call(token, `/gists?per_page=100&page=${page}`);
    const hit = list.find((g) => g.description === DESCRIPTION && g.files?.[FILE]);
    if (hit) return hit.id;
    if (list.length < 100) break;
  }
  return null;
}
