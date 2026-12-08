import { h, icon, plural } from '../ui/dom.js';
import { topbar } from '../ui/header.js';
import { lessonCard } from '../ui/lessoncard.js';
import { store } from '../store.js';
import { todayOverview } from '../overview.js';
import { onProgress } from '../progress.js';

const WORDS_L = 'ciao ·\ngrazie\n· prego\nallora ·\n· magari\ndai ·\nboh';
const WORDS_R = '· ecco\npiano ·\n· basta\ndunque\n· anzi ·\nmica\n· però';

function greeting(now = new Date()) {
  const hr = now.getHours();
  return hr < 5 ? 'BUONANOTTE' : hr < 13 ? 'BUONGIORNO' : hr < 18 ? 'BUON POMERIGGIO' : 'BUONASERA';
}

export default async function home() {
  const { due, fresh } = todayOverview();
  const total = due + fresh;
  const title = total
    ? h('h1', null, 'Dnes tě čeká', h('br'), `${total} ${plural(total, 'karta', 'karty', 'karet')}.`)
    : h('h1', null, 'Dnes máš', h('br'), 'hotovo.');
  const lessons = [...store.lessons].reverse().slice(0, 4);

  const el = h('div', { class: 'home' },
    h('section', { class: 'panel' },
      topbar(),
      h('div', { class: 'hero' },
        h('div', { class: 'words l', 'aria-hidden': 'true' }, WORDS_L),
        h('div', { class: 'words r', 'aria-hidden': 'true' }, WORDS_R),
        h('div', { class: 'sphere', 'aria-hidden': 'true' }),
        h('div', { class: 'orbit', 'aria-hidden': 'true' }),
        h('div', { class: 'dot', 'aria-hidden': 'true' })),
      h('a', { class: 'banner-link', href: '#/revision', 'aria-label': 'Zobrazit karty k revizi', style: { display: 'flex', flexDirection: 'column', gap: '8px', color: 'inherit', textDecoration: 'none' } },
        h('span', { class: 'prompt' }, `> ${greeting()}_`),
        title,
        h('span', { class: 'sub' }, `${due} k opakování · ${fresh} ${plural(fresh, 'nová', 'nové', 'nových')}`)),
      h('div', { class: 'chips' },
        h('a', { class: 'chip', href: '#/review' }, icon('play', 14), 'Zkoušet'),
        h('a', { class: 'chip', href: '#/revision' }, icon('book', 14), 'Revize'),
        h('a', { class: 'chip', href: store.lessons[0] ? `#/listen/${encodeURIComponent(store.lessons[0].id)}` : '#/lessons' }, icon('headphones', 14), 'Poslech'),
        h('a', { class: 'chip', href: '#/stats' }, icon('chart', 14), 'Statistiky'))),
    h('div', { class: 'home-side' },
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', null, 'Lekce'), h('a', { href: '#/lessons' }, 'Všechny →')),
      lessons.length ? h('div', { class: 'grid' }, lessons.map((l, i) => lessonCard(l, i))) : h('p', { class: 'empty' }, 'Zatím žádné lekce. Přidej je skillem kato-add.'))));

  return { el };
}
