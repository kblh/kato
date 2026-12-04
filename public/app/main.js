import { h, icon, clear } from './ui/dom.js';
import { startRouter, hashPath, refresh } from './router.js';
import { loadStore } from './store.js';
import { loadProgress } from './progress.js';
import { runSync, onSync, sync, syncLabel } from './sync.js';
import { getSettings } from './settings.js';

const view = document.getElementById('view');
const tabbar = document.getElementById('tabbar');

const TABS = [
  { href: '#/', label: 'Domů', icon: 'home', match: (p) => p === '/' || p === '' },
  { href: '#/lessons', label: 'Lekce', icon: 'book', match: (p) => p.startsWith('/lessons') || p.startsWith('/listen') },
  { href: '#/stats', label: 'Statistiky', icon: 'chart', match: (p) => p.startsWith('/stats') },
  { href: '#/settings', label: 'Nastavení', icon: 'gear', match: (p) => p.startsWith('/settings') },
];

const syncLbl = h('span', { class: 'lbl' }, 'Synchronizovat');
const syncBtn = h('button', { class: 'tab sync', type: 'button', onClick: async () => { await runSync(); refresh(); } }, icon('sync', 20), syncLbl);
function paintSync() {
  syncBtn.classList.toggle('busy', sync.status === 'syncing');
  syncBtn.classList.toggle('bad', ['auth', 'error', 'nogist'].includes(sync.status));
  const l = syncLabel().replace(/^[●○]\s*/, '');
  syncBtn.setAttribute('aria-label', `Synchronizovat (${l})`);
  syncBtn.title = `Synchronizovat – ${l}`;
  syncLbl.textContent = l;
}
onSync(paintSync);
paintSync();

function renderTabbar(route) {
  // zkoušení je celoobrazovkové všude; poslech jen na mobilu (na desktopu zůstává postranní navigace)
  tabbar.hidden = !!route.full && !route.sidebar;
  document.body.classList.toggle('full', !!route.full && !route.sidebar);
  document.body.classList.toggle('full-m', !!route.sidebar);
  if (route.full && !route.sidebar) return;
  const p = hashPath();
  clear(tabbar).append(
    h('div', { class: 'side-brand' }, h('img', { class: 'logo', src: 'icons/icon.svg', alt: '' }), h('b', null, 'kato')),
    ...TABS.map((t) => h('a', { href: t.href, class: 'tab' + (t.match(p) ? ' on' : ''), 'aria-label': t.label, title: t.label, 'aria-current': t.match(p) ? 'page' : null }, icon(t.icon, 20), h('span', { class: 'lbl' }, t.label))),
    syncBtn);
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
