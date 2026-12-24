// Commands shared by several screens.
import { h, icon } from './dom.js';
import { t, countryName, minutes, genreName } from '../core/i18n.js';
import { player } from './player.js';
import { lib, alternates, addFiles, addList, savePlaylist, tracks, channels, channelById } from '../core/library.js';
import { state, save, setPref } from '../core/state.js';
import { resumePoint } from '../core/history.js';
import { btn, closeDialog, dialog, field, menu, pickFiles, toast, art, heart } from './components.js';
import { native } from '../core/native.js';
import { go } from './router.js';

export const subtitleOf = (i) => ({
  tv: () => [countryName(i.country), i.genres?.[0], i.lang].filter(Boolean).join(' · '), radio: () => [i.area, countryName(i.country), i.genres?.[0]].filter(Boolean).join(' · '),
  film: () => [i.year, i.duration && minutes(i.duration), i.genres?.[0] && genreName(i.genres[0])].filter(Boolean).join(' · '), video: () => (i.duration ? minutes(i.duration) : t('On this device')),
  track: () => [i.artist || i.subtitle, i.album].filter(Boolean).join(' · ') || t('Unknown artist'), song: () => i.artist || i.subtitle || '', listing: () => [i.year, i.genres?.[0]].join(' · ') }[i.kind]?.() || '');

export function openPage(url) { if (native.has('openPage')) native.tell('openPage', { url }); else window.open(url, '_blank', 'noopener,noreferrer'); }

/** Plays an item, or explains the next step when it has no direct stream. */
export function playItem(item, queue, options = {}) {
  if (item.kind === 'song') { import('./karaoke.js').then((m) => m.openSong(item.id)); return; }
  if (item.kind === 'listing') { go('movies', { listing: item.id }); return; }
  if (!item.url && item.page && item.kind === 'tv') { providerChoice(item); return; }
  const position = ['film', 'video'].includes(item.kind) && !options.restart ? resumePoint(item.id) : 0;
  return player.play(item, { queue, position, ...options });
}

function providerChoice(item) {
  const own = alternates(item)[0];
  const match = own && channels().find((c) => c.url === own);
  if (match) { toast(t('Playing {name} from your channels', { name: match.title })); playItem(match); return; }
  if (state.prefs.localOnly) { toast(t('Local-only mode is on')); return; }
  dialog(item.title, [
    h('p', {}, t('{name} has no direct stream. You can watch it on the broadcaster’s own page, which may ask you to sign in or limit access by country.', { name: item.title })),
    h('p', { class: 'dim' }, t('If you have an authorised stream link, add it with the same name and it will play here.')),
    h('div', { class: 'row end' }, btn(t('Add a link'), () => addChannels('link', item.title)), btn(t('Open broadcaster'), () => { closeDialog(); openPage(item.page); }, { kind: 'primary', icon: 'external' })),
  ]);
}

export const AUDIO_TYPES = 'audio/*,.mp3,.m4a,.aac,.flac,.ogg,.oga,.opus,.wav,.lrc,.txt';
export async function importMedia(accept = AUDIO_TYPES + ',video/*,.mkv,.srt,.vtt,image/*', given) {
  const files = given || await pickFiles({ accept });
  if (!files.length) return null;
  toast(t('Adding files…'));
  const r = await addFiles(files, { onProgress: (n, of) => { if (of > 5) toast(t('Adding {n} of {of}…', { n, of })); } });
  const added = [r.tracks && t('{n} tracks', { n: r.tracks }), r.videos && t('{n} videos', { n: r.videos }), r.songs && t('{n} karaoke songs', { n: r.songs }), r.lyrics && t('{n} lyrics', { n: r.lyrics }), r.captions && t('{n} captions', { n: r.captions })].filter(Boolean).join(', ');
  toast(added ? t('Added {list}', { list: added }) + (r.unsaved ? '. ' + t('Storage is full, so some files are available for this session only') : '') : t('No supported files were found'),
    r.skipped.length ? { label: t('Details'), run: () => dialog(t('Files not added'), h('ul', { class: 'plain' }, r.skipped.map((s) => h('li', {}, h('b', {}, s.name), h('small', {}, t(s.why)))))) } : undefined);
  return r;
}

export function addChannels(mode = '', name = '') {
  if (!mode) {
    return menu(t('Add channels'), [
      ['link', t('Playlist address'), () => addChannels('url'), t('An M3U or M3U8 link')], ['file', t('Playlist file'), () => addChannels('file'), t('From this device')],
      ['tv', t('Single stream'), () => addChannels('link'), t('One HTTPS video address')],
      !state.prefs.providers.channels && ['globe', t('Worldwide directory'), async () => { await enableProvider('channels'); go('live'); }, t('Public channels by country, from IPTV-org')],
    ]);
  }
  if (mode === 'file') return pickFiles({ accept: '.m3u,.m3u8,.txt,audio/x-mpegurl,application/vnd.apple.mpegurl', multiple: false }).then(async ([f]) => { if (f) await runAdd({ name: f.name.replace(/\.[^.]+$/, ''), text: f }); });
  const url = field(t('Address'), { type: 'url', placeholder: 'https://', required: true, inputMode: 'url' });
  const label = field(t('Name'), { value: name, maxLength: 80, placeholder: mode === 'link' ? t('Channel name') : t('Optional') });
  const error = h('p', { class: 'error', role: 'alert' });
  const form = h('form', { class: 'stack', onsubmit: async (e) => {
    e.preventDefault(); error.textContent = '';
    const u = url.querySelector('input').value.trim(), n = label.querySelector('input').value.trim(), go_ = form.querySelector('.primary');
    go_.disabled = true;
    try {
      if (mode === 'link') { const old = lib.lists.find((l) => l.id === 'links'); const text = '#EXTM3U\n' + [...(old?.channels || []).map((c) => [c.title, c.url]), [n || u, u]].map(([a, b]) => `#EXTINF:-1,${a.replace(/[\r\n]/g, ' ')}\n${b}`).join('\n'); await addList({ id: 'links', name: t('My streams'), text }); } else await addList({ name: n, url: u });
      closeDialog(); toast(t('Channels added')); go('live');
    } catch (err) { error.textContent = t(err.message); go_.disabled = false; }
  } }, mode === 'link' ? [label, url] : [url, label], h('small', { class: 'dim' }, t('Only use streams you are allowed to watch. The address is contacted from your device.')), error,
  h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'submit' }, t('Add'))));
  dialog(mode === 'link' ? t('Add a stream') : t('Add a playlist'), form);
  url.querySelector('input').focus();
}
async function runAdd(data) { try { const l = await addList(data); toast(t('{n} channels added', { n: l.channels.length })); go('live'); } catch (err) { toast(t(err.message)); } }

const PROVIDER_NOTES = { channels: 'raw.githubusercontent.com', radio: 'Radio Browser', films: 'commons.wikimedia.org', guide: 'weareblahs.github.io', store: 'Apple TV' };
export async function enableProvider(key) { state.prefs.providers[key] = true; await setPref('providers', state.prefs.providers); void PROVIDER_NOTES; }

export function addToPlaylist(item) {
  const make = () => {
    const f = field(t('Playlist name'), { maxLength: 80, required: true });
    dialog(t('New playlist'), h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); await savePlaylist({ name: f.querySelector('input').value, ids: item ? [item.id] : [] }); closeDialog(); toast(t('Playlist created')); } }, f, h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'submit' }, t('Create')))));
    f.querySelector('input').focus();
  };
  if (!item) return make();
  menu(t('Add to playlist'), [['plus', t('New playlist'), make], ...lib.playlists.map((p) => [p.ids.includes(item.id) ? 'check' : 'list', p.name, async () => { if (!p.ids.includes(item.id)) await savePlaylist({ ...p, ids: [...p.ids, item.id] }); toast(t('Added to {name}', { name: p.name })); }, t('{n} tracks', { n: p.ids.length })])]);
}

/** Compact row used for channels, stations and tracks. */
export function mediaRow(item, { queue, extra, onplay, sub, more } = {}) {
  const on = player.item?.id === item.id;
  return h('div', { class: 'mrow' + (on ? ' on' : ''), data: { id: item.id } },
    h('button', { class: 'main', type: 'button', onclick: () => (onplay ? onplay(item) : playItem(item, queue?.())), 'aria-label': t('Play {name}', { name: item.title }) }, art(item, item.kind === 'track' ? 'cover' : 'logo'), h('span', { class: 'grow' }, h('b', {}, item.title), h('small', {}, sub ?? subtitleOf(item))), on ? icon('wave', 'accent') : null),
    extra, heart(item), more && h('button', { class: 'ib', type: 'button', 'aria-label': t('More for {name}', { name: item.title }), onclick: () => more(item) }, icon('more')));
}

export function posterCard(item, onclick = () => playItem(item)) {
  const p = resumePoint(item.id), dur = item.duration || 0;
  return h('button', { class: 'pcard', type: 'button', onclick }, art(item, 'poster'), p && dur ? h('progress', { max: dur, value: p, 'aria-label': t('Watched') }) : null, h('b', {}, item.title), h('small', {}, subtitleOf(item)));
}

export const lookup = (id) => channelById(id) || tracks().find((x) => x.id === id);
void save;
