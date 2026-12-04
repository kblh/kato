// Čisté funkce pro slučování průběhu (bez DOM/IDB, testovatelné v Node).
export const logKey = (e) => `${e.card}|${e.at}`;

export function emptyProgress() { return { version: 1, cards: {}, log: [] }; }

const ts = (s) => (s ? Date.parse(s) || 0 : 0);

/**
 * Sloučí dva průběhy: logy se sjednotí podle (card, at) a seřadí podle času,
 * u každé karty vyhraje stav s novějším last_review.
 */
export function mergeProgress(a, b) {
  const A = a ?? emptyProgress();
  const B = b ?? emptyProgress();
  const seen = new Map();
  for (const e of [...(A.log ?? []), ...(B.log ?? [])]) {
    const k = logKey(e);
    if (!seen.has(k)) seen.set(k, e);
  }
  const log = [...seen.values()].sort((x, y) => ts(x.at) - ts(y.at) || (x.card < y.card ? -1 : x.card > y.card ? 1 : 0));
  const cards = {};
  for (const id of new Set([...Object.keys(A.cards ?? {}), ...Object.keys(B.cards ?? {})])) {
    const ca = A.cards?.[id];
    const cb = B.cards?.[id];
    if (!ca) cards[id] = cb;
    else if (!cb) cards[id] = ca;
    else cards[id] = ts(cb.last_review) > ts(ca.last_review) ? cb : ca;
  }
  return { version: 1, cards, log };
}

/** Jsou dva průběhy stejné (stejný log a stav karet)? */
export function sameProgress(a, b) {
  if ((a.log?.length ?? 0) !== (b.log?.length ?? 0)) return false;
  const ka = Object.keys(a.cards ?? {});
  if (ka.length !== Object.keys(b.cards ?? {}).length) return false;
  for (const id of ka) {
    if (a.cards[id].last_review !== b.cards[id]?.last_review) return false;
  }
  return true;
}
