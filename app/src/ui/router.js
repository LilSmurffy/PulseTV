import { emit } from '../core/bus.js';
import { $ } from './dom.js';

const scroll = {};
export const route = { tab: 'home', params: {} };
const trail = [];

/** Moves to a section. Each section keeps its own scroll position and filters. */
export function go(tab, params = {}, { back = false } = {}) {
  const main = $('#main');
  if (main) scroll[route.tab] = main.scrollTop;
  if (!back && route.tab !== tab) { trail.push(route.tab); if (trail.length > 30) trail.shift(); }
  const same = route.tab === tab;
  route.tab = tab; route.params = params;
  emit('route', { same });
}
export const restoreScroll = () => { const y = scroll[route.tab] || 0; const main = $('#main'); main.scrollTop = y; requestAnimationFrame(() => { if (Math.abs(main.scrollTop - y) > 2) main.scrollTop = y; }); };
export const resetScroll = () => { $('#main').scrollTop = 0; };
export function goBack() { const tab = trail.pop(); if (tab) { go(tab, {}, { back: true }); return true; } if (route.tab !== 'home') { go('home', {}, { back: true }); return true; } return false; }
