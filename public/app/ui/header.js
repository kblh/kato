import { h, icon } from './dom.js';
import { syncLabel, onSync } from '../sync.js';

/** Horní lišta tmavého panelu: štítek kato se stavem synchronizace. */
export function topbar() {
  const status = h('small', null, syncLabel());
  const off = onSync(() => { status.textContent = syncLabel(); if (!status.isConnected) off(); });

  return h('div', { class: 'topbar' },
    h('a', { class: 'brand only-m', href: '#/settings', 'aria-label': 'Stav synchronizace' },
      h('img', { class: 'logo', src: 'icons/icon.svg', alt: '' }),
      h('div', { class: 't' }, h('b', null, 'kato'), status)));
}

/** Jednoduchá hlavička podstránek: zpět + nadpis. */
export function pageHead({ title, sub, back = '#/', extra }) {
  return h('section', { class: 'panel' },
    h('div', { class: 'topbar' },
      h('a', { class: 'round', href: back, 'aria-label': 'Zpět' }, icon('back')),
      h('span', { class: 'prompt' }, '> kato_'),
      h('a', { class: 'round only-m', href: '#/settings', 'aria-label': 'Nastavení' }, icon('gear'))),
    h('div', null, h('h1', null, title), sub && h('p', { class: 'sub', style: { marginTop: '6px' } }, sub)),
    extra);
}
