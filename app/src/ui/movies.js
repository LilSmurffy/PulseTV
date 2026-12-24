import { h, icon, fill } from './dom.js';
import { t, num, minutes, day, genreName } from '../core/i18n.js';
import { state, isWatchlisted, toggleWatchlist } from '../core/state.js';
import { unfinished, resumePoint } from '../core/history.js';
import { lib, videos, removeMedia } from '../core/library.js';
import { matches } from '../core/util.js';
import { fetchJson } from '../core/net.js';
import { findFilms } from '../providers/films-query.js';
import * as catalogue from '../providers/catalogue.js';
import { art, btn, chips, closeDialog, confirm, dialog, empty, haptic, heart, hue, iconBtn, rail, searchBox, section, skeleton, toast, virtualList } from './components.js';
import { enableProvider, importMedia, openPage, playItem, posterCard, subtitleOf } from './actions.js';
import { player, open } from './player.js';

const f = { view: 'films', q: '', genre: '', lang: '', length: '', era: '' };
let online = [];
const eras = { silent: [0, 1929], '30s': [1930, 1939], '40s': [1940, 1949], '50s': [1950, 1959], '60s': [1960, 9999] };
const lengths = { short: [0, 1200], mid: [1200, 4200], long: [4200, 1e9] };

export function filterFilms(all, { q, genre, lang, length, era }) {
  const [a, b] = lengths[length] || [0, 1e9], [y0, y1] = eras[era] || [0, 99999];
  return all.filter((x) => (!genre || x.genres.includes(genre)) && (!lang || x.lang.split(', ').includes(lang)) && x.duration >= a && x.duration < b && (!era || (x.year >= y0 && x.year <= y1)) && (!q || matches(`${x.title} ${x.subtitle} ${x.year} ${x.genres.join(' ')}`, q)));
}
/** Titles with a real poster and feature length come first, then by how complete the details are. */
const rank = (x) => (x.poster ? 4 : 0) + (x.duration > 2700 ? 2 : 0) + (x.subtitle ? 1 : 0) + (x.genres.length ? 1 : 0);
let ranked;
export const allFilms = () => (ranked ??= catalogue.films().slice().sort((a, b) => rank(b) - rank(a) || hue(a.id) - hue(b.id)));

export function renderMovies(root, params = {}) {
  if (params.view) f.view = params.view;
  if (params.genre) Object.assign(f, { view: 'films', genre: params.genre, q: '', lang: '', length: '', era: '' });
  const body = h('div');
  const paint = () => ({ films: filmView, mine: mineView, list: listView, store: storeView }[f.view])(body, paint);
  fill(root, h('div', { class: 'pageHead' }, h('h1', { class: 'pageTitle' }, t('Movies')), iconBtn('plus', t('Add videos'), () => importMedia('video/*,.mkv,.srt,.vtt'))),
    chips([['films', t('Free films')], ['mine', t('My videos')], ['list', t('Watchlist')], state.prefs.providers.store && ['store', t('Store listings')]].filter(Boolean), f.view, (v) => { f.view = v; paint(); }, t('Movie sections')), body);
  paint();
  if (params.listing) listing(catalogue.store().find((x) => x.id === params.listing));
}

function filmView(body, repaint) {
  if (!state.prefs.providers.films) {
    fill(body, empty('pic:film', t('Thousands of free films'), t('Browse {n} public-domain and openly licensed films. Posters and video come from Wikimedia Commons, which sees your network address.', { n: num(catalogue.films().length) }), btn(t('Turn on free films'), async () => { await enableProvider('films'); repaint(); }, { kind: 'primary', icon: 'film' }), btn(t('Add videos'), () => importMedia('video/*,.mkv,.srt,.vtt'), { icon: 'plus' })));
    return;
  }
  const all = [...online, ...allFilms().filter((x) => !online.some((o) => o.id === x.id))], box = h('div'), filters = h('div', { class: 'filters' });
  const tally = (get) => { const m = new Map(); all.forEach((x) => get(x).forEach((v) => v && m.set(v, (m.get(v) || 0) + 1))); return [...m].filter((x) => x[1] > 3).sort((a, b) => b[1] - a[1]); };
  const pick = (key, title, options) => dialog(title, h('div', { class: 'menu tall' }, [['', t('All')], ...options].map(([v, l, n]) => h('button', { type: 'button', onclick: () => { f[key] = v; closeDialog(); paint(); } }, h('span', { class: 'grow' }, l), n ? h('small', {}, num(n)) : null, f[key] === v ? icon('check', 'accent') : null))));
  const lenNames = { short: t('Under 20 min'), mid: t('20 to 70 min'), long: t('Over 70 min') }, eraNames = { silent: t('Before 1930'), '30s': '1930–39', '40s': '1940–49', '50s': '1950–59', '60s': t('1960 and later') };
  const chip = (ic, name, value, fn) => h('button', { class: 'filter' + (value ? ' on' : ''), type: 'button', onclick: fn }, icon(ic), h('span', { class: 'cut' }, value || name), icon('down'));
  const paint = () => {
    const list = filterFilms(all, f), plain = !f.q && !f.genre && !f.lang && !f.length && !f.era;
    fill(filters, chip('grid', t('Genre'), f.genre && genreName(f.genre), () => pick('genre', t('Genre'), tally((x) => x.genres).slice(0, 60).map(([v, n]) => [v, genreName(v), n]))), chip('language', t('Language'), f.lang, () => pick('lang', t('Language'), tally((x) => x.lang.split(', ')).map(([v, n]) => [v, v, n]))),
      chip('clock', t('Length'), lenNames[f.length], () => pick('length', t('Length'), Object.entries(lenNames))), chip('calendar', t('Year'), eraNames[f.era], () => pick('era', t('Year'), Object.entries(eraNames))), plain ? null : h('button', { class: 'link', type: 'button', onclick: () => { Object.assign(f, { q: '', genre: '', lang: '', length: '', era: '' }); repaint(); } }, t('Reset')));
    const pickRow = (title, g) => { const l = filterFilms(all, { ...g, q: '' }).slice(0, 14); return l.length > 5 ? section(title, rail(l.map(card), title), h('button', { class: 'link', type: 'button', onclick: () => { Object.assign(f, g); paint(); } }, t('See all'))) : null; };
    const grid = virtualList({ items: list, rowHeight: 292, label: t('Films'), columns: (w) => Math.max(2, Math.floor(w / 156)), render: (x) => h('div', { class: 'cell' }, card(x)) });
    fill(box, plain ? [pickRow(t('Laugh'), { genre: 'comedy film', length: 'long' }), pickRow(t('Shivers'), { genre: 'horror film' }), pickRow(t('Short and quick'), { length: 'short', genre: 'animated cartoon' })] : null, h('div', { class: 'listHead' }, h('span', {}, t('{n} films', { n: num(list.length) }))),
      list.length ? grid : empty('search', t('No films match'), t('Try another genre or search Wikidata online.')), f.q ? h('div', { class: 'row center' }, btn(t('Search online for “{q}”', { q: f.q }), () => searchOnline(f.q, repaint), { icon: 'globe' })) : null);
  };
  fill(body, searchBox(t('Search films, directors or years'), f.q, (q) => { f.q = q; paint(); }), filters, box); paint();
}
const card = (x) => posterCard(x, () => filmPage(x));

export async function searchOnline(q, done) {
  toast(t('Searching…'));
  try {
    const found = (await findFilms((u) => fetchJson(u, { maxBytes: 8e6, timeout: 45000 }), { search: q, limit: 30 })).map(catalogue.filmItem);
    online = [...found, ...online.filter((o) => !found.some((x) => x.id === o.id))].slice(0, 200);
    toast(found.length ? t('{n} films found', { n: found.length }) : t('No open films found for that search')); if (found.length) done?.(found);
  } catch (err) { toast(t(err.message)); }
}

export function filmPage(x) {
  if (x.kind === 'listing') { listing(x); return; }
  const at = resumePoint(x.id);
  const watch = iconBtn('bookmark', '', async () => { haptic(); mark(await toggleWatchlist(x)); }, 'watch'), mark = (on) => { watch.classList.toggle('on', on); watch.title = on ? t('Remove from watchlist') : t('Add to watchlist'); watch.setAttribute('aria-label', watch.title); watch.setAttribute('aria-pressed', on); };
  mark(isWatchlisted(x.id));
  const start = (restart) => { closeDialog(); playItem(x, null, { restart }); open(); };
  dialog(x.title, h('div', { class: 'film' }, h('div', { class: 'heroArt' }, art(x, 'poster')), h('div', { class: 'stack' }, h('p', { class: 'facts' }, [x.year, x.duration && minutes(x.duration), x.lang].filter(Boolean).join(' · ')), x.genres?.length ? h('p', { class: 'dim' }, x.genres.map(genreName).join(', ')) : null,
    x.about ? h('p', {}, x.about[0].toUpperCase() + x.about.slice(1)) : null, x.kind === 'film' && x.subtitle ? h('p', {}, t('Directed by {name}', { name: x.subtitle })) : null,
    h('div', { class: 'row wrap' }, btn(at ? t('Resume at {time}', { time: Math.floor(at / 60) + ':' + String(Math.floor(at % 60)).padStart(2, '0') }) : t('Play'), () => start(false), { kind: 'primary', icon: 'play' }), at ? btn(t('Start again'), () => start(true)) : null, watch, heart(x)),
    x.rights ? h('div', { class: 'rights' }, h('b', {}, t('Rights')), h('p', {}, `${x.rights}. `, t('Checked on Wikimedia Commons. Rules can differ in your country.')), x.credit ? h('p', { class: 'dim' }, t('Credit: {name}', { name: x.credit })) : null, h('div', { class: 'row wrap' }, btn(t('Source page'), () => openPage(x.page), { icon: 'external' }), x.rightsUrl ? btn(t('Licence'), () => openPage(x.rightsUrl)) : null)) : null)), { wide: true });
}

function listing(x) {
  if (!x) return;
  dialog(x.title, [h('p', {}, [x.year, x.genres[0], x.subtitle].filter(Boolean).join(' · ')), h('p', { class: 'dim' }, t('This is a store listing. Watching it may need an account, payment or a supported country.')), h('div', { class: 'row wrap' }, btn(t('View on Apple TV'), () => openPage(x.page), { kind: 'primary', icon: 'external' }), btn(isWatchlisted(x.id) ? t('Remove from watchlist') : t('Add to watchlist'), async () => { await toggleWatchlist(x); closeDialog(); }, { icon: 'bookmark' }))]);
}

function mineView(body) {
  const list = videos().sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
  fill(body, list.length ? [h('div', { class: 'row wrap' }, btn(t('Add videos'), () => importMedia('video/*,.mkv,.srt,.vtt'), { icon: 'plus' })), h('div', { class: 'grid posters' }, list.map((x) => h('div', { class: 'cell' }, posterCard(x, () => { playItem(x, list); open(); }), iconBtn('trash', t('Remove {name}', { name: x.title }), () => confirm(t('Remove {name}?', { name: x.title }), t('The copy inside PulseTV is deleted. Your original file stays where it is.'), t('Remove'), () => { if (player.item?.id === x.id) player.stop(); return removeMedia(x.id); }), 'float'))))] :
    empty('film', t('Your own videos'), t('Add videos from this device. Choose subtitle files with the same name to add captions.'), btn(t('Add videos'), () => importMedia('video/*,.mkv,.srt,.vtt'), { kind: 'primary', icon: 'plus' })));
  void lib;
}

function listView(body) {
  const going = unfinished().map((p) => p.item);
  fill(body, going.length ? section(t('Continue watching'), rail(going.map(card), t('Continue watching'))) : null,
    state.watchlist.length ? section(t('Watchlist'), h('div', { class: 'grid posters' }, state.watchlist.map((x) => h('div', { class: 'cell' }, card(x))))) : going.length ? null : empty('bookmark', t('Your watchlist is empty'), t('Open a film and tap the bookmark to keep it here.'), btn(t('Browse films'), () => { f.view = 'films'; renderMovies(document.getElementById('main')); })));
}

function storeView(body) {
  const box = h('div'), paint = (q = '') => { const l = catalogue.store().filter((x) => !q || matches(`${x.title} ${x.subtitle} ${x.genres[0]} ${x.year}`, q)); fill(box, h('p', { class: 'dim' }, t('Links to Apple TV. These titles do not play inside PulseTV.')), h('div', { class: 'grid posters' }, l.map((x) => h('div', { class: 'cell' }, posterCard(x, () => listing(x)))))); };
  fill(body, searchBox(t('Search store listings'), '', paint), box); paint();
}
void skeleton; void day; void subtitleOf;
