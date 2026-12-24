import { h, icon, fill } from './dom.js';
import { t, minutes } from '../core/i18n.js';
import { state, save, HOME_SECTIONS } from '../core/state.js';
import { recent, unfinished, progress } from '../core/history.js';
import { lib, tracks, videos, channels } from '../core/library.js';
import { surprise, whyNothing } from '../core/surprise.js';
import * as catalogue from '../providers/catalogue.js';
import { demos } from '../karaoke/songs.js';
import { nowNext } from '../parse/xmltv.js';
import { player, open } from './player.js';
import { art, btn, chips, closeDialog, dialog, haptic, iconBtn, rail, section, toast } from './components.js';
import { addChannels, enableProvider, importMedia, playItem, posterCard, subtitleOf } from './actions.js';
import { allFilms, filmPage } from './movies.js';
import { resumeMusic } from './music.js';
import { go } from './router.js';

const seen = new Set();
const ask = { mode: 'any', limit: 0 };
const NAMES = { continue: 'Continue', surprise: 'Surprise me', live: 'Live favourites', films: 'Free films', music: 'Your music', radio: 'Radio', karaoke: 'Karaoke' };

/** What to offer first: an unfinished film, then the last live favourite, then the music queue. */
export function leadItem() {
  const film = unfinished()[0]; if (film) return { type: 'film', item: film.item, pos: film.pos, dur: film.dur };
  const last = state.lastChannel; if (last) return { type: 'live', item: last };
  const q = state.sessions.music; if (q?.items?.[q.index]) return { type: 'music', item: q.items[q.index], count: q.items.length };
  return null;
}

export function renderHome(root) {
  const hour = new Date().getHours(), greet = hour < 12 ? t('Good morning') : hour < 18 ? t('Good afternoon') : t('Good evening'), lead = leadItem();
  const order = [...state.home.pinned.filter((k) => state.home.order.includes(k)), ...state.home.order.filter((k) => !state.home.pinned.includes(k))].filter((k) => !state.home.hidden.includes(k));
  fill(root, h('div', { class: 'pageHead' }, h('h1', { class: 'pageTitle' }, state.prefs.name ? `${greet}, ${state.prefs.name}` : greet), iconBtn('filter', t('Arrange Home'), arrange)),
    lead ? leadCard(lead) : tracks().length || videos().length || Object.values(state.prefs.providers).some(Boolean) || lib.lists.length ? null : welcome(), order.map((k) => ({ continue: continuing, surprise: () => surpriseCard(), live, films, music, radio, karaoke }[k]?.())));
}

function leadCard({ type, item, pos, dur, count }) {
  const { now } = nowNext(state.guide[item.id]);
  const act = { film: () => { playItem(item); open(); }, live: () => playItem(item, state.favourites.filter((x) => x.kind === item.kind && x.url)), music: resumeMusic }[type];
  return h('button', { class: 'lead pic-' + { film: 'film', live: item.kind === 'radio' ? 'radio' : 'tv', music: 'music' }[type], type: 'button', onclick: () => { haptic(); act(); } }, art(item, type === 'film' ? 'poster' : type === 'live' ? 'logo' : 'cover'),
    h('span', { class: 'grow' }, h('small', {}, { film: t('Pick up where you stopped'), live: now ? now.title : t('Back to your last channel'), music: t('Your queue, {n} tracks', { n: count }) }[type]), h('strong', {}, item.title), h('small', {}, type === 'film' ? t('{time} left', { time: minutes(dur - pos) }) : subtitleOf(item)), dur ? h('progress', { max: dur, value: pos, 'aria-label': t('Watched') }) : null),
    h('span', { class: 'go' }, icon('play', 'solid'), h('span', {}, { film: t('Resume'), live: t('Watch'), music: t('Play') }[type])));
}

const welcome = () => h('div', { class: 'welcome' }, [
  ['film', t('Explore free films'), t('Public-domain classics, ready to play'), async () => { await enableProvider('films'); go('movies', { view: 'films' }); }],
  ['tv', t('Add channels'), t('Your playlist, or the world directory'), () => addChannels()],
  ['folder', t('Open your library'), t('Music, videos and karaoke songs'), () => importMedia()],
].map(([ic, a, b, fn]) => h('button', { type: 'button', class: 'pic-' + (ic === 'folder' ? 'music' : ic), onclick: fn }, icon(ic), h('b', {}, a), h('small', {}, b))));

function continuing() {
  const list = unfinished().slice(leadItem()?.type === 'film' ? 1 : 0, 13).map((p) => p.item);
  return list.length ? section(t(NAMES.continue), rail(list.map((x) => posterCard(x, () => { playItem(x); open(); })), t(NAMES.continue))) : null;
}
function live() {
  const list = state.favourites.filter((x) => x.kind === 'tv').slice(0, 12);
  if (list.length) return section(t(NAMES.live), rail(list.map(chan), t(NAMES.live)), seeAll('live'));
  const some = channels().filter((c) => c.kind === 'tv' && c.country === (state.prefs.country || 'MY')).slice(0, 10);
  return some.length ? section(t('Live TV'), rail(some.map(chan), t('Live TV')), seeAll('live')) : null;
}
const chan = (c) => { const { now } = nowNext(state.guide[c.id]); return h('button', { class: 'chan', type: 'button', onclick: () => playItem(c, state.favourites.filter((x) => x.kind === 'tv' && x.url)) }, art(c, 'logo'), h('b', {}, c.title), h('small', {}, now ? now.title : c.genres?.[0] || '')); };
function films() {
  if (!state.prefs.providers.films) return null;
  const day = Math.floor(Date.now() / 864e5), pool = allFilms().filter((x) => x.poster && x.duration > 3000).slice(0, 240), list = Array.from({ length: 12 }, (_, i) => pool[(day * 13 + i * 17) % pool.length]).filter((x, i, a) => x && a.indexOf(x) === i);
  return list.length ? section(t(NAMES.films), rail(list.map((x) => posterCard(x, () => filmPage(x))), t(NAMES.films)), seeAll('movies', { view: 'films' })) : null;
}
function music() {
  const all = tracks(); if (!all.length) return null;
  const last = recent.filter((r) => r.item.kind === 'track').map((r) => all.find((x) => x.id === r.id)).filter(Boolean), list = [...last, ...all.filter((x) => !last.includes(x)).sort((a, b) => (b.added || 0) - (a.added || 0))].slice(0, 12);
  return section(t(NAMES.music), rail(list.map((x) => h('button', { class: 'ccard', type: 'button', onclick: () => playItem(x, list) }, art(x), h('b', {}, x.title), h('small', {}, x.artist || ''))), t(NAMES.music)), seeAll('music', { view: 'home' }));
}
function radio() {
  const saved = state.favourites.filter((x) => x.kind === 'radio'), list = (saved.length ? saved : state.prefs.providers.radio ? catalogue.radio().filter((s) => s.country === (state.prefs.country || 'MY')) : []).slice(0, 12);
  return list.length ? section(t(NAMES.radio), rail(list.map((s) => h('button', { class: 'chan', type: 'button', onclick: () => playItem(s, list) }, art(s, 'logo'), h('b', {}, s.title), h('small', {}, s.area || s.lang || ''))), t(NAMES.radio)), seeAll('music', { view: 'radio' })) : null;
}
function karaoke() {
  const list = [...lib.songs.values()].sort((a, b) => b.added - a.added).concat(demos).slice(0, 10);
  return section(t(NAMES.karaoke), rail(list.map((s) => h('button', { class: 'ccard', type: 'button', onclick: () => import('./karaoke.js').then((m) => m.openSong(s.id)) }, art({ kind: 'song', title: s.title }), h('b', {}, s.title), h('small', {}, s.artist || ''))), t(NAMES.karaoke)), seeAll('karaoke'));
}
const seeAll = (tab, params) => h('button', { class: 'link', type: 'button', onclick: () => go(tab, params) }, t('See all'));

// ── Surprise me ──────────────────────────────────────────────────────────────
function pools() {
  return { live: channels().filter((c) => c.kind === 'tv' && c.url), music: tracks().filter((x) => x.duration > 0), movies: [...(state.prefs.providers.films ? allFilms().filter((x) => x.poster || x.duration < 1800) : []), ...videos()].filter((x) => !progress.has(x.id)), karaoke: demos.map((d) => ({ ...d, kind: 'song', duration: 45, genres: [] })).concat([...lib.songs.values()].filter((s) => s.audio || s.instrumental).map((s) => ({ id: s.id, kind: 'song', title: s.title, artist: s.artist, duration: 240, genres: [] }))) };
}
function knowledge() {
  const genres = new Map(); for (const r of recent) for (const g of r.item.genres || []) genres.set(g, (genres.get(g) || 0) + r.count / 3);
  return { seen, hidden: new Set(state.home.hidden), plays: new Map(recent.map((r) => [r.id, r.count])), favourites: new Set(state.favourites.map((x) => x.id)), genres, country: state.prefs.country || 'MY', failed: new Set(Object.entries(state.checks).filter(([, c]) => !c.ok && Date.now() - c.at < 864e5).map(([id]) => id)) };
}
const MODES = () => [['any', t('Anything')], ['movies', t('A film')], ['music', t('A song')], ['live', t('Live TV')], ['karaoke', t('Something to sing')]];
const TIMES = () => [[0, t('Any length')], [15, t('15 min')], [30, t('30 min')], [60, t('1 hour')], [120, t('2 hours')]];

function surpriseCard() {
  const out = h('div', { class: 'pick', 'aria-live': 'polite' });
  const draw = () => {
    haptic(); const p = pools(), k = knowledge(), found = surprise(p, ask, k);
    if (!found) {
      const why = whyNothing(p, ask, k);
      fill(out, h('p', {}, { none: t('Nothing here yet. Turn on free films, add channels or add your own files, then try again.'), seen: t('You have seen every pick for this session.'), time: t('Nothing fits that time. Try a longer limit or another kind.') }[why]), why === 'seen' ? btn(t('Start over'), () => { seen.clear(); draw(); }) : null);
      return;
    }
    seen.add(found.item.id); const { item, reason } = found;
    fill(out, h('div', { class: 'reveal' }, art(item, item.kind === 'film' || item.kind === 'video' ? 'poster' : item.kind === 'tv' ? 'logo' : 'cover'), h('div', { class: 'grow' }, h('small', { class: 'accent' }, t(reason[0], reason[1])), h('h3', {}, item.title), h('p', {}, item.kind === 'song' ? item.artist : subtitleOf(item)),
      h('div', { class: 'row wrap' }, btn(item.kind === 'song' ? t('Sing') : t('Play'), () => { playItem(item); if (item.kind !== 'song' && item.kind !== 'track') open(); }, { kind: 'primary', icon: item.kind === 'song' ? 'mic' : 'play' }), btn(t('Pick again'), draw, { icon: 'refresh' })))));
  };
  return h('section', { class: 'surprise' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('h2', {}, t('Surprise me')), h('p', {}, t('One thing to play, chosen on this device.'))), h('button', { class: 'dice', type: 'button', 'aria-label': t('Surprise me'), onclick: draw }, icon('spark'))),
    chips(MODES(), ask.mode, (v) => { ask.mode = v; }, t('Kind')), chips(TIMES(), ask.limit, (v) => { ask.limit = v; }, t('Time you have')), out);
}

export function arrange() {
  const box = h('div', { class: 'arrange' });
  const paint = () => fill(box, state.home.order.map((k, i) => { const hidden = state.home.hidden.includes(k), pinned = state.home.pinned.includes(k), flip = async (key) => { state.home[key] = state.home[key].includes(k) ? state.home[key].filter((x) => x !== k) : [...state.home[key], k]; await save('home'); paint(); };
    return h('div', { class: 'opt' + (hidden ? ' off' : '') }, h('b', { class: 'grow' }, t(NAMES[k])), iconBtn('pin', pinned ? t('Unpin') : t('Pin to top'), () => flip('pinned'), pinned ? 'on' : ''), iconBtn(hidden ? 'eyeOff' : 'eye', hidden ? t('Show') : t('Hide'), () => flip('hidden')), iconBtn('up', t('Move up'), async () => { if (!i) return; const o = state.home.order; [o[i - 1], o[i]] = [o[i], o[i - 1]]; await save('home'); paint(); })); }));
  paint();
  dialog(t('Arrange Home'), [box, h('div', { class: 'row end' }, btn(t('Reset'), async () => { state.home = { order: [...HOME_SECTIONS], hidden: [], pinned: [] }; await save('home'); paint(); }), btn(t('Done'), closeDialog, { kind: 'primary' }))], { onclose: () => go('home') });
}
void player; void toast;
