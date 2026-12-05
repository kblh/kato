// Obal nad ts-fsrs: plánování, náhled intervalů, fronta sezení a přepočet z logu.
import { fsrs, generatorParameters, createEmptyCard, Rating, State } from '../vendor/ts-fsrs.mjs';

export { Rating, State };
export const RATINGS = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];
export const RATING_LABELS = { 1: 'Znovu', 2: 'Těžké', 3: 'Dobré', 4: 'Snadné' };

/** Výchozí parametry FSRS, cílová retence 0,9. Fuzz je vypnutý, aby šel stav vždy přesně přepočítat z logu. */
export function makeScheduler(retention = 0.9) {
  return fsrs(generatorParameters({ request_retention: retention, enable_fuzz: false }));
}

const iso = (d) => (d ? new Date(d).toISOString() : undefined);

/** Záznam karty (JSON v progress.json) → Card z ts-fsrs. */
export function toCard(rec, now = new Date()) {
  if (!rec) return createEmptyCard(now);
  return {
    due: new Date(rec.due),
    stability: rec.stability,
    difficulty: rec.difficulty,
    elapsed_days: rec.elapsed_days ?? 0,
    scheduled_days: rec.scheduled_days ?? 0,
    learning_steps: rec.learning_steps ?? 0,
    reps: rec.reps,
    lapses: rec.lapses,
    state: rec.state,
    last_review: rec.last_review ? new Date(rec.last_review) : undefined,
  };
}

/** Card → záznam karty (schéma progress.json + pomocná pole potřebná pro learning kroky). */
export function toRec(card) {
  const r = {
    due: iso(card.due),
    stability: card.stability,
    difficulty: card.difficulty,
    state: card.state,
    reps: card.reps,
    lapses: card.lapses,
    last_review: iso(card.last_review),
    scheduled_days: card.scheduled_days,
    elapsed_days: card.elapsed_days,
    learning_steps: card.learning_steps,
  };
  return r;
}

/** Ohodnotí kartu; vrací nový záznam. */
export function applyRating(scheduler, rec, rating, now = new Date()) {
  const { card } = scheduler.next(toCard(rec, now), now, rating);
  return toRec(card);
}

export function formatInterval(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} d`;
  const mo = Math.round(d / 30.4);
  if (mo < 12) return `${mo} měs`;
  return `${(d / 365).toFixed(1).replace('.', ',').replace(/,0$/, '')} r`;
}

/** Náhled příštích intervalů pro čtyři tlačítka: {1:'1 min',2:'…',3:'…',4:'…'} */
export function previewIntervals(scheduler, rec, now = new Date()) {
  const rep = scheduler.repeat(toCard(rec, now), now);
  const out = {};
  for (const r of RATINGS) out[r] = formatInterval(new Date(rep[r].card.due) - now);
  return out;
}

/** Přepočítá stav všech karet z logu (např. po změně parametrů FSRS). */
export function replayLog(log, scheduler = makeScheduler()) {
  const cards = {};
  const sorted = [...log].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const e of sorted) {
    const now = new Date(e.at);
    cards[e.card] = applyRating(scheduler, cards[e.card], e.rating, now);
  }
  return cards;
}

// ---------- fronta sezení ----------

export const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const endOfDay = (d) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };

export const cardId = (itemId, dir) => `${itemId}:${dir}`;
export const splitCardId = (id) => { const i = id.lastIndexOf(':'); return { itemId: id.slice(0, i), dir: id.slice(i + 1) }; };

/** Co se dnes už zkoušelo: nové karty (první záznam v logu dnes), počet opakování a strany položek. */
export function todayStats(log, now = new Date()) {
  const from = startOfDay(now).getTime();
  const firstSeen = new Map();
  for (const e of log) {
    const t = Date.parse(e.at);
    if (!firstSeen.has(e.card) || t < firstSeen.get(e.card)) firstSeen.set(e.card, t);
  }
  let newToday = 0;
  for (const t of firstSeen.values()) if (t >= from) newToday += 1;
  let reviewsToday = 0;
  const itemCards = new Map(); // itemId -> Set(cardId) zkoušených dnes
  for (const e of log) {
    const t = Date.parse(e.at);
    if (t < from) continue;
    if (firstSeen.get(e.card) < from) reviewsToday += 1;
    const { itemId } = splitCardId(e.card);
    if (!itemCards.has(itemId)) itemCards.set(itemId, new Set());
    itemCards.get(itemId).add(e.card);
  }
  return { newToday, reviewsToday, itemCards };
}

/**
 * Sestaví frontu. `cards` jsou karty z store (v pořadí lekcí a položek),
 * `states` mapa cardId → záznam, `log` celý log.
 * Pořadí: učení (due ≤ teď), opakování (due ≤ konec dneška), pak nové karty.
 * `early`: předčasné opakování – všechny již učené karty podle termínu, bez nových.
 * Pořadí stran: nejdřív it→cs, cs→it se odemkne po zahájení it→cs.
 * Sourozenci se odkládají: druhá strana položky přijde na řadu nejdřív další den.
 */
export function buildQueue({ cards, states, log, settings, now = new Date(), lessonId = null, early = false }) {
  const { newToday, reviewsToday, itemCards } = todayStats(log, now);
  const newLeft = Math.max(0, (settings.newPerDay ?? 20) - newToday);
  let reviewLeft = Math.max(0, (settings.reviewsPerDay ?? 200) - reviewsToday);
  const eod = endOfDay(now).getTime();
  const nowMs = now.getTime();

  const learning = [];
  const review = [];
  const fresh = [];
  const takenItems = new Set();
  const siblingDone = (c) => {
    const s = itemCards.get(c.itemId);
    if (!s) return false;
    for (const id of s) if (id !== c.id) return true;
    return false;
  };

  const ids = new Set(cards.map((c) => c.id));
  const pool = cards.filter((c) => !lessonId || c.lessonId === lessonId);
  const due = [];
  for (const c of pool) {
    const rec = states.get(c.id);
    if (!rec || rec.state === State.New) continue;
    const d = Date.parse(rec.due);
    if (early) due.push({ c, rec, d, learn: false });
    else if (rec.state === State.Learning || rec.state === State.Relearning) {
      if (d <= nowMs) due.push({ c, rec, d, learn: true });
    } else if (d <= eod) due.push({ c, rec, d, learn: false });
  }
  due.sort((a, b) => a.d - b.d);
  for (const x of due) {
    if (takenItems.has(x.c.itemId) || siblingDone(x.c)) continue;
    if (x.learn) { learning.push({ card: x.c, rec: x.rec }); takenItems.add(x.c.itemId); continue; }
    if (!early && reviewLeft <= 0) continue;
    reviewLeft -= 1;
    review.push({ card: x.c, rec: x.rec });
    takenItems.add(x.c.itemId);
  }
  let n = 0;
  for (const c of early ? [] : pool) {
    if (n >= newLeft) break;
    if (states.get(c.id)) continue;
    if (takenItems.has(c.itemId) || siblingDone(c)) continue;
    // cs→it se odemkne, až je it→cs zahájená (každý směr má vlastní záznam)
    if (c.dir === 'cs-it' && ids.has(cardId(c.itemId, 'it-cs')) && (!states.get(cardId(c.itemId, 'it-cs')) || states.get(cardId(c.itemId, 'it-cs')).state === State.New)) continue;
    // nová karta: jedna strana položky denně
    takenItems.add(c.itemId);
    fresh.push({ card: c, rec: null });
    n += 1;
  }
  return { learning, review, fresh };
}

/** Sezení: drží frontu a rozhoduje, která karta je na řadě. */
export class Session {
  constructor(queue, scheduler, nowFn = () => new Date()) {
    this.sched = scheduler;
    this.nowFn = nowFn;
    this.learning = [...queue.learning];
    this.review = [...queue.review];
    this.fresh = [...queue.fresh];
    this.total = this.learning.length + this.review.length + this.fresh.length;
    this.answered = 0;
  }

  get remaining() { return this.learning.length + this.review.length + this.fresh.length; }

  /** {card, rec} | {wait: ms} | null (hotovo). `ahead` ukáže kartu v učení dřív. */
  next(now = this.nowFn(), ahead = false) {
    const dueL = this.learning.filter((x) => Date.parse(x.rec.due) <= now.getTime()).sort((a, b) => Date.parse(a.rec.due) - Date.parse(b.rec.due));
    if (dueL.length) return dueL[0];
    if (this.review.length) return this.review[0];
    if (this.fresh.length) return this.fresh[0];
    if (this.learning.length) {
      const first = [...this.learning].sort((a, b) => Date.parse(a.rec.due) - Date.parse(b.rec.due))[0];
      if (ahead) return first;
      return { wait: Math.max(0, Date.parse(first.rec.due) - now.getTime()) };
    }
    return null;
  }

  /** Zapíše hodnocení; vrací {rec, entry}. Karta v učení se vrátí do fronty. */
  answer(item, rating, now = this.nowFn()) {
    const rec = applyRating(this.sched, item.rec, rating, now);
    this.learning = this.learning.filter((x) => x !== item);
    this.review = this.review.filter((x) => x !== item);
    this.fresh = this.fresh.filter((x) => x !== item);
    this.answered += 1;
    const learn = rec.state === State.Learning || rec.state === State.Relearning;
    if (learn && Date.parse(rec.due) <= endOfDay(now).getTime()) this.learning.push({ card: item.card, rec });
    return { rec, entry: { card: item.card.id, rating, at: now.toISOString() } };
  }
}
