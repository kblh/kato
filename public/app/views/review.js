import { h, icon, plural } from '../ui/dom.js';
import { store } from '../store.js';
import { state, recordReview } from '../progress.js';
import { getSettings } from '../settings.js';
import { Session, makeScheduler, todayStats, previewIntervals, RATINGS, RATING_LABELS, State } from '../srs.js';
import { queueFor } from '../overview.js';
import { say, cancel } from '../tts.js';
import { runSync, syncLabel } from '../sync.js';

const KIND = { new: 'NOVÁ', learn: 'UČENÍ', review: 'OPAKOVÁNÍ' };
const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export default async function review({ params: [lessonId, mode] }) {
  const lesson = lessonId ? store.lessonById.get(lessonId) : null;
  const settings = getSettings();
  const sched = makeScheduler(settings.retention);
  const queue = queueFor(lessonId || null, new Date(), mode === 'early');
  const session = new Session(queue, sched);
  // Přerušené zkoušení: dnes už hotové položky se započítají do ukazatele, takže navazuješ tam, kde jsi skončil.
  const inQueue = new Set([...queue.learning, ...queue.review, ...queue.fresh].map((x) => x.card.itemId));
  const preDone = mode === 'early' ? 0 : [...todayStats(state.log).itemCards.keys()]
    .filter((id) => !inQueue.has(id) && store.items.has(id) && (!lessonId || store.items.get(id).lessonId === lessonId)).length;
  const backHref = lesson ? `#/lessons/${encodeURIComponent(lesson.id)}` : '#/revision';
  const root = h('div', { class: 'review' });
  let cur = null;
  let flipped = false;
  let timer = null;
  let answered = 0;

  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };

  function header() {
    const total = preDone + session.total;
    const done = preDone + Math.max(0, session.total - session.remaining);
    return h('div', { class: 'head' },
      h('a', { class: 'round', href: backHref, 'aria-label': 'Přerušit zkoušení (průběh se ukládá)' }, icon('close')),
      h('div', { class: 'track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done }, h('i', { style: { width: total ? `${(done / total) * 100}%` : '0%' } })),
      h('span', { class: 'count' }, `${done} / ${total}`));
  }

  function show(ahead = false) {
    stopTimer();
    const n = session.next(new Date(), ahead);
    if (!n) return finish();
    if (n.wait != null) return waiting(n.wait);
    cur = n;
    flipped = false;
    render();
    const it = store.items.get(cur.card.itemId);
    if (settings.autoSpeak && cur.card.dir === 'it-cs') say(it.it);
  }

  function flip() {
    if (flipped || !cur) return;
    flipped = true;
    render();
    const it = store.items.get(cur.card.itemId);
    if (settings.autoSpeak && cur.card.dir === 'cs-it') say(it.it);
  }

  function rate(r) {
    if (!flipped || !cur) return;
    const { rec, entry } = session.answer(cur, r, new Date());
    entry.device = settings.device;
    recordReview(cur.card.id, rec, entry);
    answered += 1;
    cur = null;
    show();
  }

  function render() {
    const it = store.items.get(cur.card.itemId);
    const csFirst = cur.card.dir === 'cs-it';
    const front = csFirst ? it.cs : it.it;
    const back = csFirst ? it.it : it.cs;
    const kind = !cur.rec || cur.rec.state === State.New ? 'new' : cur.rec.state === State.Review ? 'review' : 'learn';
    const lessonTitle = store.lessonById.get(cur.card.lessonId)?.title ?? '';

    const card = h('div', { class: 'flash' + (flipped ? ' flipped' : ''), onClick: flip, role: 'button', tabindex: '0', 'aria-label': flipped ? 'Odpověď' : 'Otočit kartu' },
      h('button', { class: 'snd', 'aria-label': 'Přehrát italsky', onClick: (e) => { e.stopPropagation(); say(it.it); } }, icon('speaker', 18)),
      h('div', { class: 'q', lang: csFirst ? 'cs' : 'it' }, front),
      flipped && [h('hr'), h('div', { class: 'a', lang: csFirst ? 'it' : 'cs' }, back), it.note && h('div', { class: 'n' }, it.note)],
      !flipped && h('div', { class: 'hint' }, 'klepni nebo mezerník'));

    let footer;
    if (!flipped) footer = h('button', { class: 'reveal', onClick: flip }, 'Ukázat odpověď');
    else {
      const iv = previewIntervals(sched, cur.rec, new Date());
      footer = h('div', { class: 'rates' }, RATINGS.map((r) =>
        h('button', { class: 'rate' + (r === 3 ? ' good' : ''), onClick: () => rate(r), 'aria-label': `${RATING_LABELS[r]} (${r}), příště za ${iv[r]}` },
          h('span', null, RATING_LABELS[r]), h('small', null, iv[r]), h('kbd', null, String(r)))));
    }
    root.replaceChildren(
      header(),
      h('div', { class: 'meta' }, h('span', { class: 'dir' }, csFirst ? 'CS → IT' : 'IT → CS'), h('span', null, `${lessonTitle} · ${KIND[kind]}`)),
      card, footer);
  }

  function waiting(ms) {
    const label = h('b', { style: { fontSize: '30px', fontWeight: 500 } }, mmss(ms));
    const target = Date.now() + ms;
    timer = setInterval(() => {
      const left = target - Date.now();
      if (left <= 0) show(); else label.textContent = mmss(left);
    }, 500);
    root.replaceChildren(header(),
      h('div', { class: 'done' },
        h('p', null, 'Další karta se vrací za'), label,
        h('button', { class: 'btn white small', onClick: () => show(true) }, 'Pokračovat hned'),
        h('a', { class: 'btn outline-d small', href: backHref }, 'Ukončit')));
  }

  function finish() {
    const empty = session.total === 0;
    runSync();
    const status = h('p', null, syncLabel());
    root.replaceChildren(
      h('div', { class: 'head' }, h('a', { class: 'round', href: backHref, 'aria-label': 'Zavřít' }, icon('close')), h('div', { class: 'track' }), h('span', { class: 'count' })),
      h('div', { class: 'done' },
        h('span', { class: 'prompt' }, '> FATTO_'),
        h('h1', null, empty ? 'Dnes tu nic není.' : 'Hotovo.'),
        h('p', null, empty ? 'Nic ke zopakování ani nové karty (zkontroluj denní limity v Nastavení).' : `Ohodnoceno ${answered} ${plural(answered, 'karta', 'karty', 'karet')}.`),
        status,
        h('a', { class: 'btn white small', href: '#/' }, 'Domů')));
  }

  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === ' ' || e.key === 'Enter') && !flipped && cur) { e.preventDefault(); flip(); return; }
    if (flipped && e.key >= '1' && e.key <= '4') rate(Number(e.key));
  };
  document.addEventListener('keydown', onKey);
  show();
  return { el: root, destroy() { stopTimer(); cancel(); document.removeEventListener('keydown', onKey); if (answered) runSync(); } };
}
