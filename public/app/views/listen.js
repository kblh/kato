import { h, icon } from '../ui/dom.js';
import { store } from '../store.js';
import { getSettings, saveSettings } from '../settings.js';
import { Player, supported, hasItalianVoice, onVoicesChanged } from '../tts.js';

export default async function listen({ params: [id] }) {
  const lesson = store.lessonById.get(id);
  if (!lesson) return { el: h('div', { class: 'error-box' }, h('h1', null, 'Lekce nenalezena'), h('a', { class: 'btn small', href: '#/lessons' }, 'Zpět')) };
  const items = lesson.items;
  let pause = Math.min(10, Math.max(1, Number(getSettings().pause) || 3));

  const player = new Player(() => update());
  const rows = new Map();

  const warnNoSynth = h('p', { class: 'warn', hidden: supported }, 'Tento prohlížeč nepodporuje syntézu řeči.');
  const warnNoIt = h('p', { class: 'warn', hidden: true }, 'Italský hlas není k dispozici – přehrává se výchozím hlasem. Nainstaluj italský hlas v systému.');
  const checkVoice = () => { warnNoIt.hidden = !supported || hasItalianVoice(); };
  const offVoices = onVoicesChanged(checkVoice);
  checkVoice();

  const out = h('output', null, `${pause} s`);
  const slider = h('input', { type: 'range', min: 1, max: 10, step: 1, value: pause, 'aria-label': 'Mezera mezi větami (s)', onInput: (e) => { pause = Number(e.target.value); out.textContent = `${pause} s`; saveSettings({ pause }); } });

  const playAll = h('button', { class: 'btn white', onClick: () => (player.allRunning ? player.togglePause() : player.playAll(items, () => pause * 1000)) });
  const stop = h('button', { class: 'btn outline-d', onClick: () => player.stop() }, icon('stop', 14), 'Stop');

  const list = h('div', { class: 'listen-body' }, items.map((it) => {
    const btn = h('button', { class: 'iconbtn', onClick: () => (player.playingId === it.id ? player.stop() : player.playOne(it)) });
    const row = h('div', { class: 'litem' }, btn, h('div', { class: 'txt' }, h('b', { lang: 'it' }, it.it), h('small', null, it.cs)));
    rows.set(it.id, { row, btn });
    return row;
  }));
  if (!items.length) list.append(h('p', { class: 'empty' }, 'Lekce nemá žádné položky.'));

  let shownId = null;
  function update() {
    // zvýraznění zůstává na poslední větě i během pauzy mezi větami
    const hlId = player.playingId ?? (player.allRunning ? player.lastId : null);
    for (const [itemId, { row, btn }] of rows) {
      const active = itemId === player.playingId;
      row.classList.toggle('playing', itemId === hlId);
      row.classList.toggle('last', itemId === player.lastId && itemId !== hlId);
      btn.replaceChildren(icon(active ? 'stop' : 'play', 16));
      btn.setAttribute('aria-label', active ? 'Zastavit' : 'Přehrát větu');
    }
    playAll.replaceChildren(!player.allRunning ? icon('play', 14) : player.allPaused ? icon('play', 14) : icon('pause', 14), !player.allRunning ? 'Přehrát vše' : player.allPaused ? 'Pokračovat' : 'Pauza');
    if (hlId !== null && hlId !== shownId) {
      const r = rows.get(hlId)?.row;
      if (r) {
        r.style.scrollMarginTop = `${(head.offsetHeight || 0) + 24}px`;
        r.style.scrollMarginBottom = '24px';
        r.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
    shownId = hlId;
    stop.disabled = !player.allRunning && player.playingId === null;
    playAll.disabled = !supported || !items.length;
  }
  update();

  const head = h('section', { class: 'listen-head' },
      h('div', { class: 'topbar' },
        h('a', { class: 'round', href: `#/lessons/${encodeURIComponent(lesson.id)}`, 'aria-label': 'Zpět' }, icon('back')),
        h('span', { class: 'prompt' }, '> ASCOLTO_')),
      h('h1', null, lesson.title),
      h('div', { class: 'slider' }, h('span', null, 'pauza'), slider, out),
      h('div', { class: 'ctrls' }, playAll, stop),
      warnNoSynth, warnNoIt);
  const el = h('div', null, head, list);
  return { el, destroy() { player.stop(); offVoices(); } };
}
