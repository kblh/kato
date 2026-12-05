// Čisté funkce pro slučování průběhu (bez DOM/IDB, testovatelné v Node).
export const logKey = (e) => `${e.card}|${e.at}`;

export function emptyProgress() { return { version: 1, cards: {}, log: [], resets: {} }; }

const itemOf = (cardId) => cardId.slice(0, cardId.lastIndexOf(':'));

const ts = (s) => (s ? Date.parse(s) || 0 : 0);

/**
 * Sloučí dva průběhy: logy se sjednotí podle (card, at) a seřadí podle času,
 * u každé karty vyhraje stav s novějším last_review.
 */
export function mergeProgress(a, b) {
  const A = a ?? emptyProgress();
  const B = b ?? emptyProgress();
  // resets: položka vynulovaná v čase T přijde o log i stav z doby ≤ T (na všech zařízeních)
  const resets = { ...(A.resets ?? {}) };
  for (const [id, t] of Object.entries(B.resets ?? {})) if (!resets[id] || ts(t) > ts(resets[id])) resets[id] = t;
  const wiped = (cardId, at) => { const r = resets[itemOf(cardId)]; return !!r && ts(at) <= ts(r); };
  const seen = new Map();
  for (const e of [...(A.log ?? []), ...(B.log ?? [])]) {
    if (wiped(e.card, e.at)) continue;
    const k = logKey(e);
    if (!seen.has(k)) seen.set(k, e);
  }
  const log = [...seen.values()].sort((x, y) => ts(x.at) - ts(y.at) || (x.card < y.card ? -1 : x.card > y.card ? 1 : 0));
  const cards = {};
  for (const id of new Set([...Object.keys(A.cards ?? {}), ...Object.keys(B.cards ?? {})])) {
    const ca = A.cards?.[id];
    const cb = B.cards?.[id];
    let pick;
    if (!ca) pick = cb;
    else if (!cb) pick = ca;
    else pick = ts(cb.last_review) > ts(ca.last_review) ? cb : ca;
    if (!wiped(id, pick.last_review)) cards[id] = pick;
  }
  return { version: 1, cards, log, resets };
}

/** Jsou dva průběhy stejné (stejný log a stav karet)? */
export function sameProgress(a, b) {
  if ((a.log?.length ?? 0) !== (b.log?.length ?? 0)) return false;
  const ka = Object.keys(a.cards ?? {});
  if (ka.length !== Object.keys(b.cards ?? {}).length) return false;
  const ra = a.resets ?? {}, rb = b.resets ?? {};
  if (Object.keys(ra).length !== Object.keys(rb).length) return false;
  for (const id of Object.keys(ra)) if (ra[id] !== rb[id]) return false;
  for (const id of ka) {
    if (a.cards[id].last_review !== b.cards[id]?.last_review) return false;
  }
  return true;
}

/** Ověří a vyčistí průběh načtený ze souboru (záloha). Vrací průběh, nebo vyhodí Error s českou zprávou. */
export function parseProgress(text) {
  let p;
  try { p = JSON.parse(text); } catch { throw new Error('Soubor není platný JSON.'); }
  if (!p || typeof p !== 'object' || Array.isArray(p) || typeof p.cards !== 'object' || p.cards === null || Array.isArray(p.cards) || !Array.isArray(p.log)) {
    throw new Error('Soubor nevypadá jako záloha průběhu kato.');
  }
  if (p.version != null && p.version !== 1) throw new Error(`Nepodporovaná verze zálohy (${p.version}).`);
  for (const [id, c] of Object.entries(p.cards)) if (!c || typeof c !== 'object' || !id.includes(':')) throw new Error(`Poškozená karta „${id}“.`);
  for (const e of p.log) if (!e || typeof e.card !== 'string' || typeof e.at !== 'string' || !Date.parse(e.at)) throw new Error('Poškozený záznam v logu.');
  const resets = p.resets && typeof p.resets === 'object' && !Array.isArray(p.resets) ? p.resets : {};
  return { version: 1, cards: p.cards, log: p.log, resets };
}
