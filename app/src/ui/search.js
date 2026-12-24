import { h, fill } from './dom.js';
import { t } from '../core/i18n.js';
import { state } from '../core/state.js';
import { fold, matches } from '../core/util.js';
import { channels, tracks, videos, lib, searchLyrics } from '../core/library.js';
import * as catalogue from '../providers/catalogue.js';
import { demos } from '../karaoke/songs.js';
import { btn, empty, iconBtn, rail, searchBox, section } from './components.js';
import { mediaRow, posterCard, playItem } from './actions.js';
import { filmPage, searchOnline, allFilms } from './movies.js';
import { goBack } from './router.js';

let q = '';
const top = (list, text, n) => { const f = fold(q); return list.filter((x) => matches(text(x), q)).sort((a, b) => fold(b.title).startsWith(f) - fold(a.title).startsWith(f)).slice(0, n); };

/** Searches what is already on the device. The online search is a separate, explicit step. */
export function renderSearch(root) {
  const out = h('div');
  const paint = () => {
    if (q.trim().length < 2) { fill(out, empty('search', t('Search everything'), t('Channels, radio, tracks, lyrics, films and karaoke songs. This search stays on your device.'))); return; }
    const rows = (list, more) => h('div', { class: 'stackRows' }, list.map((x) => mediaRow(x, { queue: () => list, ...more })));
    const tv = top(channels(), (c) => `${c.title} ${c.genres.join(' ')}`, 8), radio = state.prefs.providers.radio ? top(catalogue.radio(), (s) => `${s.title} ${s.area}`, 6) : [], music = top(tracks(), (x) => `${x.title} ${x.artist} ${x.album}`, 10),
      films = state.prefs.providers.films ? top(allFilms(), (x) => `${x.title} ${x.subtitle} ${x.year}`, 12) : [], mine = top(videos(), (x) => x.title, 8), songs = top([...lib.songs.values(), ...demos], (s) => `${s.title} ${s.artist}`, 6), lines = searchLyrics(q, fold).slice(0, 5);
    const parts = [music.length && section(t('Tracks'), rows(music)), lines.length && section(t('In lyrics'), h('div', { class: 'stackRows' }, lines.map((l) => mediaRow(l.item, { sub: '“' + l.line + '”' })))), tv.length && section(t('Live TV'), rows(tv)), (films.length || mine.length) && section(t('Movies'), rail([...mine.map((x) => posterCard(x)), ...films.map((x) => posterCard(x, () => filmPage(x)))], t('Movies'))),
      songs.length && section(t('Karaoke'), h('div', { class: 'stackRows' }, songs.map((s) => mediaRow({ ...s, kind: 'song' })))), radio.length && section(t('Radio'), rows(radio))].filter(Boolean);
    fill(out, parts.length ? parts : empty('search', t('Nothing on this device matches'), t('Check the spelling, or look for open films online.')), state.prefs.localOnly ? null : h('div', { class: 'row center' }, btn(t('Search open films online'), () => searchOnline(q, (found) => out.prepend(section(t('Found online'), rail(found.map((x) => posterCard(x, () => filmPage(x))), t('Found online'))))), { icon: 'globe' })));
  };
  const box = searchBox(t('Search PulseTV'), q, (v) => { q = v; paint(); });
  fill(root, h('div', { class: 'pageHead' }, iconBtn('back', t('Back'), () => goBack()), h('div', { class: 'grow' }, box)), out);
  paint(); box.querySelector('input').focus();
}
void playItem;
