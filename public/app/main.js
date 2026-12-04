import { h, icon, clear } from './ui/dom.js';
import { startRouter, hashPath } from './router.js';
import { loadStore } from './store.js';
import { loadProgress } from './progress.js';
import { runSync } from './sync.js';
import { getSettings } from './settings.js';

const view = document.getElementById('view');
const tabbar = document.getElementById('tabbar');

const TABS = [
  { href: '#/', label: 'Domů', icon: 'home', match: (p) => p === '/' || p === '' },
  { href: '#/lessons', label: 'Lekce', icon: 'book', match: (p) => p.startsWith('/lessons') },
  { href: '#/stats', label: 'Statistiky', icon: 'chart', match: (p) => p.startsWith('/stats') },
  { href: '#/settings', label: 'Nastavení', icon: 'gear', match: (p) => p.startsWith('/settings') },
];

function renderTabbar(route) {
  tabbar.hidden = !!route.full;
  document.body.classList.toggle('full', !!route.full);
  if (route.full) return;
  const p = hashPath();
  clear(tabbar).append(...TABS.map((t) => h('a', { href: t.href, class: 'tab' + (t.match(p) ? ' on' : ''), 'aria-current': t.match(p) ? 'page' : null }, icon(t.icon, 20), h('span', null, t.label))));
}

async function boot() {
  view.append(h('p', { class: 'boot' }, '> caricamento_'));
  try {
    await Promise.all([loadStore(), loadProgress()]);
  } catch (e) {
    clear(view).append(h('div', { class: 'error-box' }, h('h1', null, 'Nelze načíst data'), h('p', null, String(e.message || e)), h('p', { class: 'muted' }, 'Spusť npm run build, aby vznikl public/data.json.')));
    return;
  }
  await startRouter(view, renderTabbar);
  getSettings();
  runSync();
  window.addEventListener('online', () => runSync());
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
boot();
