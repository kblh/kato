// Hash router: '#/', '#/lessons', '#/lessons/<id>', '#/review[/<id>'], '#/listen/<id>', '#/stats', '#/settings'
const routes = [
  { re: /^\/?$/, name: 'home', load: () => import('./views/home.js') },
  { re: /^\/lessons\/?$/, name: 'lessons', load: () => import('./views/lessons.js') },
  { re: /^\/lessons\/([^/]+)\/?$/, name: 'lesson', load: () => import('./views/lesson.js') },
  { re: /^\/revision\/?$/, name: 'revision', load: () => import('./views/revision.js') },
  { re: /^\/review(?:\/([^/]+))?(?:\/(early))?\/?$/, name: 'review', load: () => import('./views/review.js'), full: true },
  { re: /^\/listen\/([^/]+)\/?$/, name: 'listen', load: () => import('./views/listen.js'), full: true, sidebar: true },
  { re: /^\/stats\/?$/, name: 'stats', load: () => import('./views/stats.js') },
  { re: /^\/settings\/?$/, name: 'settings', load: () => import('./views/settings.js') },
];

let current = null;
let token = 0;

export const hashPath = () => decodeURIComponent((location.hash || '#/').slice(1)) || '/';
export const go = (path) => { location.hash = '#' + path; };

let rerender = () => {};
/** Znovu vykreslí aktuální stránku (bez skoku na začátek). */
export const refresh = () => rerender(true);

export function startRouter(root, onChange) {
  async function render(keepScroll) {
    const t = ++token;
    const path = hashPath();
    let route = null, params = [];
    for (const r of routes) { const m = path.match(r.re); if (m) { route = r; params = m.slice(1).map((x) => (x == null ? x : decodeURIComponent(x))); break; } }
    if (!route) route = { name: 'home', load: routes[0].load };
    if (current?.destroy) { try { current.destroy(); } catch (e) { console.error(e); } }
    current = null;
    onChange(route);
    const mod = await route.load();
    if (t !== token) return;
    const view = await mod.default({ params, path });
    if (t !== token) { view?.destroy?.(); return; }
    current = view;
    root.textContent = '';
    root.append(view.el);
    if (keepScroll !== true) window.scrollTo(0, 0);
  }
  rerender = render;
  window.addEventListener('hashchange', () => render());
  return render();
}
