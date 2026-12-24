import { $, $$, h, icon, fill } from './ui/dom.js';
import { on } from './core/bus.js';
import { t, language } from './core/i18n.js';
import { openDb } from './core/db.js';
import { state, loadState } from './core/state.js';
import { loadHistory } from './core/history.js';
import { loadLibrary, lib } from './core/library.js';
import { migrateV3 } from './core/migrate.js';
import * as catalogue from './providers/catalogue.js';
import { native } from './core/native.js';
import { contacted } from './core/net.js';
import { debounce } from './core/util.js';
import { route, go, goBack, restoreScroll, resetScroll } from './ui/router.js';
import { closeDialog, haptic, initDialog, toast } from './ui/components.js';
import { initPlayer, player, isOpen, close as closePlayer } from './ui/player.js';
import { closeStage, stageOpen } from './karaoke/stage.js';
import { initFocus } from './ui/focus.js';
import { importMedia } from './ui/actions.js';
import { renderHome } from './ui/home.js';
import { renderLive, checkReminders } from './ui/live.js';
import { renderMusic } from './ui/music.js';
import { renderMovies } from './ui/movies.js';
import { renderKaraoke } from './ui/karaoke.js';
import { renderSearch } from './ui/search.js';
import { renderLibrary } from './ui/library.js';
import { renderSettings } from './ui/settings.js';

const pages = { home: renderHome, live: renderLive, music: renderMusic, movies: renderMovies, karaoke: renderKaraoke, search: renderSearch, library: renderLibrary, settings: renderSettings };
const TABS = [['home', 'home', 'Home'], ['live', 'tv', 'Live TV'], ['music', 'music', 'Music'], ['movies', 'film', 'Movies'], ['karaoke', 'mic', 'Karaoke']];
const TOOLS = [['search', 'search', 'Search'], ['library', 'heart', 'Library'], ['settings', 'settings', 'Settings']];

const navButton = ([tab, ic, label]) => h('button', { type: 'button', data: { tab }, 'aria-label': t(label), title: t(label), onclick: () => { haptic(); if (route.tab === tab) { resetScroll(); go(tab); } else go(tab); } }, icon(ic), h('span', {}, t(label)));

// The Pulse mark, carried over from earlier versions.
const markIcon = () => { const el = h('span', { class: 'mark', 'aria-hidden': 'true' }); el.innerHTML = '<svg viewBox="12 14 78 68" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 39v18m14-29v40m15-46 29 18q11 8 0 16L49 74"/><path d="M49 41v14l11-7z" stroke-width="5" fill="currentColor"/></svg>'; return el; };

const brand = () => h('div', { class: 'brand' }, markIcon(), h('b', {}, 'Pulse', h('i', {}, 'TV')));

function chrome() {
  const root = document.documentElement, p = state.prefs;
  root.lang = language(); root.dataset.theme = p.theme; root.dataset.accent = p.accent;
  root.toggleAttribute('data-still', p.reduceMotion);
  const dark = p.theme === 'dark' || p.theme === 'black' || (p.theme === 'system' && !matchMedia('(prefers-color-scheme: light)').matches);
  $('meta[name=theme-color]').content = p.theme === 'black' ? '#000000' : dark ? '#0D1017' : '#F6F7FA';
  native.tell('chrome', { dark });
  fill($('#nav'), brand(), TABS.map(navButton), h('span', { class: 'gap' }), h('button', { class: 'collapse', type: 'button', 'aria-label': t('Collapse the menu'), onclick: () => { const on_ = document.body.classList.toggle('slim'); try { localStorage.setItem('pulsetv.slim', on_ ? '1' : ''); } catch { /* optional */ } } }, icon('list'), h('span', {}, t('Collapse'))));
  fill($('#tools'), brand(), TOOLS.map(navButton));
  mark();
}
const mark = () => $$('[data-tab]').forEach((b) => { if (b.dataset.tab === route.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });

function draw({ same } = {}) {
  const main = $('#main'), y = main.scrollTop;
  main.dataset.page = route.tab;
  try { pages[route.tab](main, route.params); } catch (err) { console.error(err); fill(main, h('div', { class: 'empty' }, icon('alert'), h('h3', {}, t('This page could not open')), h('p', {}, t('Your library is safe. Try again or open another section.')), h('button', { class: 'btn primary', type: 'button', onclick: () => draw() }, t('Try again')))); }
  route.params = {};
  mark();
  if (same) main.scrollTop = y; else restoreScroll();
}

function back() {
  if ($('#dialog').open) closeDialog();
  else if (stageOpen()) closeStage();
  else if (isOpen()) closePlayer();
  else if (!goBack()) native.tell('exit');
}

function shortcuts(e) {
  if (e.key === 'Escape' && !e.defaultPrevented) { if ($('#dialog').open || stageOpen()) return; if (isOpen()) { e.preventDefault(); closePlayer(); } else if (route.tab !== 'home') { e.preventDefault(); goBack(); } return; }
  if (e.target.matches?.('input:not([type=checkbox]):not([type=range]),textarea,select') || $('#dialog').open || stageOpen()) return;
  if (e.ctrlKey || e.metaKey) { if (e.key === 'k' || e.key === 'f') { e.preventDefault(); closePlayer(); go('search'); } return; }
  if (e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === '/') { e.preventDefault(); closePlayer(); go('search'); }
  else if (k >= '1' && k <= '5') { closePlayer(); go(TABS[k - 1][0]); }
  else if (!player.item) return;
  else if (k === ' ' && !e.target.closest?.('button,[role=tab]')) { e.preventDefault(); player.toggle(); } else if (k === 'k') player.toggle();
  else if (k === 'n') player.step(1); else if (k === 'p') player.step(-1); else if (k === 'm') player.setMuted(!player.muted);
  else if (k === 'j') player.seek(player.position - 10); else if (k === 'l') player.seek(player.position + 10);
}

async function boot() {
  const persistent = await openDb();
  await loadState();
  const upgrade = await migrateV3({ storage: safeStorage(), idb: persistent ? indexedDB : null, findItem: (id) => catalogue.malaysia.find((c) => c.id === id) || catalogue.radio().find((c) => c.id === id) || catalogue.directory().find((c) => c.id === id) || catalogue.store().find((c) => c.id === id) }).catch((err) => { console.error('upgrade', err); return null; });
  await Promise.all([loadHistory(), loadLibrary()]);
  try { if (localStorage.getItem('pulsetv.slim')) document.body.classList.add('slim'); } catch { /* optional */ }
  initDialog(); chrome(); initPlayer(); initFocus(); draw();
  document.body.classList.add('ready'); $('#boot')?.remove();
  if (upgrade) toast(t('Welcome to PulseTV 4. Brought over {a} saved items, {b} files and {c} playlists.', { a: upgrade.favourites, b: upgrade.files, c: upgrade.playlists }));
  native.tell('ready');

  on('route', draw);
  on('pref', (k) => { if (['theme', 'accent', 'language', 'reduceMotion', 'name'].includes(k)) chrome(); });
  const refresh = debounce(() => { if (!['search', 'settings'].includes(route.tab)) draw({ same: true }); }, 150);
  on('library', refresh);
  on('playing', () => { for (const el of $$('.mrow[data-id]')) el.classList.toggle('on', el.dataset.id === player.item?.id); });
  on('native:back', back);
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', chrome);
  document.addEventListener('keydown', shortcuts);
  window.addEventListener('popstate', back);
  window.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); document.body.classList.add('drop'); } });
  window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
  window.addEventListener('drop', (e) => { document.body.classList.remove('drop'); if (e.dataTransfer?.files.length) { e.preventDefault(); importMedia(undefined, [...e.dataTransfer.files]); } });
  setInterval(checkReminders, 30000); checkReminders();
  navigator.storage?.persist?.().catch(() => {});
  if (/^https?:$/.test(location.protocol) && native.platform === 'web') navigator.serviceWorker?.register('sw.js').catch(() => {});
}
const safeStorage = () => { try { localStorage.getItem('x'); return localStorage; } catch { return { getItem: () => null }; } };

// Read-only hooks for the automated tests and the native shells' self-check.
globalThis.__pulseTest = { state, player, lib, go, contacted, health: () => ({ ready: document.body.classList.contains('ready'), platform: native.platform, main: $('#main').childElementCount }) };

boot().catch((err) => { console.error(err); const b = $('#boot'); if (b) b.textContent = 'PulseTV could not start. Reload to try again.'; });
