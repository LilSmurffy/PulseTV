import { h, icon, fill } from './dom.js';
import { t, num, countryName, minutes } from '../core/i18n.js';
import { state } from '../core/state.js';
import { recent } from '../core/history.js';
import { lib, tracks, addServer, refreshServer, removeServer, removeMedia, removePlaylist, savePlaylist, channels, updateMedia, songFor } from '../core/library.js';
import { matches, shuffle, fold } from '../core/util.js';
import { buildMixes } from '../core/mixes.js';
import * as catalogue from '../providers/catalogue.js';
import { writeM3u } from '../parse/m3u.js';
import { art, btn, chips, closeDialog, confirm, dialog, empty, field, iconBtn, menu, rail, saveFile, searchBox, section, toast, virtualList } from './components.js';
import { addToPlaylist, AUDIO_TYPES, enableProvider, importMedia, mediaRow, playItem, addChannels } from './actions.js';
import { player } from './player.js';
import { go } from './router.js';

const f = { view: 'home', q: '', open: null, country: '', area: '', genre: '', sort: 'title' };
let mixes = null;

export function renderMusic(root, params = {}) {
  if (params.view) { f.view = params.view; f.open = params.open || null; if (params.country !== undefined) f.country = params.country; }
  if (f.open) { detail(root); return; }
  const body = h('div'), views = [['home', t('Library')], ['radio', t('Radio')], ['tracks', t('Tracks')], ['playlists', t('Playlists')], ['albums', t('Albums')], ['artists', t('Artists')]];
  const paint = () => { fill(body); ({ home: homeView, tracks: trackView, albums: () => groupView('album'), artists: () => groupView('artist'), playlists: playlistView, radio: radioView }[f.view])(body, () => renderMusic(root)); };
  fill(root, h('div', { class: 'pageHead' }, h('h1', { class: 'pageTitle' }, t('Music')), iconBtn('plus', t('Add music'), addMusic)), chips(views, f.view, (v) => { f.view = v; f.q = ''; paint(); }, t('Music sections')), body);
  paint();

  function groupView(key) {
    const groups = new Map();
    for (const x of tracks()) { const name = key === 'album' ? x.album : x.albumArtist || x.artist; if (!name) continue; if (!groups.has(name)) groups.set(name, []); groups.get(name).push(x); }
    const names = [...groups.keys()].sort((a, b) => a.localeCompare(b));
    fill(body, names.length ? h('div', { class: 'grid covers' }, names.slice(0, 600).map((n) => { const l = groups.get(n); return h('button', { class: 'ccard', type: 'button', onclick: () => { f.open = { key, name: n }; detail(root); } }, art({ ...l[0], title: n, album: n }, key === 'artist' ? 'round' : 'cover'), h('b', {}, n), h('small', {}, key === 'album' ? l[0].artist : t('{n} tracks', { n: l.length }))); })) :
      empty('music', key === 'album' ? t('No albums yet') : t('No artists yet'), t('Album and artist names come from the tags in your files.'), btn(t('Add music'), addMusic, { kind: 'primary', icon: 'plus' })));
  }
}

const noMusic = () => empty('pic:music', t('Your music, on your terms'), t('Add files from this device, or connect your own Jellyfin or Navidrome server. Nothing is uploaded.'), btn(t('Add music'), addMusic, { kind: 'primary', icon: 'plus' }), btn(t('Listen to radio'), () => go('music', { view: 'radio' }), { icon: 'radio' }));

function homeView(body) {
  const all = tracks();
  if (!all.length) { fill(body, noMusic()); return; }
  const q = player.queues.music, resume = q?.current;
  mixes = buildMixes(all, recent, state.favourites);
  const played = recent.filter((r) => r.item.kind === 'track').slice(0, 12).map((r) => all.find((x) => x.id === r.id)).filter(Boolean);
  fill(body, resume && player.item?.id !== resume.id ? h('button', { class: 'lastCh', type: 'button', onclick: () => resumeMusic() }, art(resume), h('span', { class: 'grow' }, h('small', {}, t('Continue your queue')), h('b', {}, resume.title)), icon('play', 'solid')) : null,
    h('div', { class: 'row wrap' }, btn(t('Shuffle all'), () => { const s = shuffle(all); playItem(s[0], s); }, { kind: 'primary', icon: 'shuffle' }), btn(t('Add music'), addMusic, { icon: 'plus' })),
    mixes.length ? section(t('Made on this device'), rail(mixes.map((m) => h('button', { class: 'mix', type: 'button', style: { '--h': (m.id.length * 47 + m.title.length * 91) % 360 }, onclick: () => playItem(m.items[0], m.items) }, h('b', {}, m.id.startsWith('artist-') ? m.title : t(m.title)), h('small', {}, t('{n} tracks', { n: m.items.length })), icon('play', 'solid'))), t('Mixes'))) : null,
    played.length ? section(t('Recently played'), rail(played.map((x) => h('button', { class: 'ccard', type: 'button', onclick: () => playItem(x, played) }, art(x), h('b', {}, x.title), h('small', {}, x.artist))), t('Recently played'))) : null,
    lib.playlists.length ? section(t('Playlists'), h('div', { class: 'stackRows' }, lib.playlists.slice(0, 4).map(playlistRow))) : null,
    lib.servers.length ? section(t('Connected libraries'), lib.servers.map((s) => h('button', { class: 'opt', type: 'button', onclick: () => serverMenu(s) }, icon('server'), h('span', { class: 'grow' }, h('b', {}, s.name), h('small', {}, t('{n} tracks', { n: num(lib.serverTracks.filter((x) => x.server === s.id).length) }))), icon('chevron')))) : null);
}
export function resumeMusic() { const q = player.queues.music; if (q?.current) player.play(q.current, { position: state.sessions.music?.position || 0, mode: 'music' }); }

function trackView(body) {
  const box = h('div'), sorts = { title: (a, b) => a.title.localeCompare(b.title), artist: (a, b) => (a.artist || '').localeCompare(b.artist || '') || (a.album || '').localeCompare(b.album || '') || a.track - b.track, added: (a, b) => (b.added || 0) - (a.added || 0) };
  const paint = () => {
    const list = tracks().filter((x) => !f.q || matches(`${x.title} ${x.artist} ${x.album}`, f.q)).sort(sorts[f.sort]);
    fill(box, list.length ? [h('div', { class: 'listHead' }, h('span', {}, t('{n} tracks', { n: num(list.length) })), h('button', { class: 'link', type: 'button', onclick: () => menu(t('Sort by'), [['title', t('Title')], ['artist', t('Artist')], ['added', t('Recently added')]].map(([k, l]) => [f.sort === k ? 'check' : 'filter', l, () => { f.sort = k; paint(); }])) }, icon('filter'), t('Sort'))),
      virtualList({ items: list, rowHeight: 68, label: t('Tracks'), columns: (w) => Math.floor(w / 480) || 1, render: (x) => mediaRow(x, { queue: () => list, more: trackMenu }) })] : f.q ? empty('search', t('No tracks match'), t('Try another word.')) : noMusic());
  };
  fill(body, searchBox(t('Search your music'), f.q, (q) => { f.q = q; paint(); }), box); paint();
}

export function trackMenu(x) {
  menu(x.title, [['play', t('Play next'), () => { if (player.queues.music?.items.length) { player.queues.music.insertNext(x); toast(t('Plays next')); } else playItem(x); }], ['queue', t('Add to queue'), () => { if (player.queues.music?.items.length) { player.queues.music.append(x); toast(t('Added to queue')); } else playItem(x); }],
    ['list', t('Add to playlist'), () => addToPlaylist(x)], ['mic', songFor(x) ? t('Sing with scoring') : t('Practise with lyrics'), () => { playItem(x); import('./player.js').then((p) => p.open()); }],
    lib.media.has(x.id) && ['info', t('Edit details'), () => editTrack(x)],
    lib.media.has(x.id) && ['trash', t('Remove from library'), () => confirm(t('Remove {name}?', { name: x.title }), t('The copy inside PulseTV is deleted. Your original file stays where it is.'), t('Remove'), () => { if (player.item?.id === x.id) player.stop(); return removeMedia(x.id); })]]);
}
function editTrack(x) {
  const fields = [['title', t('Title')], ['artist', t('Artist')], ['album', t('Album')]].map(([k, l]) => [k, field(l, { value: x[k] || '', maxLength: 200 })]);
  dialog(t('Edit details'), h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); const c = Object.fromEntries(fields.map(([k, el]) => [k, el.querySelector('input').value.trim()])); await updateMedia(x.id, { ...c, title: c.title || x.title, subtitle: c.artist }); closeDialog(); } }, fields.map((y) => y[1]), h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'submit' }, t('Save')))));
}

function playlistRow(p) {
  const list = resolve(p);
  return h('button', { class: 'mrow plain', type: 'button', onclick: () => { f.view = 'playlists'; f.open = { key: 'playlist', id: p.id }; go('music'); } }, art(list[0] || { title: p.name, kind: 'track' }), h('span', { class: 'grow' }, h('b', {}, p.name), h('small', {}, t('{n} tracks', { n: list.length }))), icon('chevron'));
}
const resolve = (p) => { const map = new Map(tracks().map((x) => [x.id, x])); return p.ids.map((id) => map.get(id)).filter(Boolean); };
function playlistView(body) { fill(body, h('div', { class: 'row wrap' }, btn(t('New playlist'), () => addToPlaylist(), { icon: 'plus' })), lib.playlists.length ? h('div', { class: 'stackRows' }, lib.playlists.map(playlistRow)) : empty('list', t('No playlists yet'), t('Create one, then add tracks from their menu.'))); }

function detail(root) {
  const { key, name, id } = f.open, p = key === 'playlist' && lib.playlists.find((x) => x.id === id);
  if (key === 'playlist' && !p) { f.open = null; renderMusic(root); return; }
  const list = p ? resolve(p) : tracks().filter((x) => (key === 'album' ? x.album : x.albumArtist || x.artist) === name).sort((a, b) => (a.album || '').localeCompare(b.album || '') || a.track - b.track);
  const title = p ? p.name : name, first = list[0] || { title, kind: 'track' };
  const move = async (i, by) => { const ids = list.map((x) => x.id); if (!ids[i + by]) return; [ids[i], ids[i + by]] = [ids[i + by], ids[i]]; await savePlaylist({ ...p, ids }); detail(root); };
  fill(root, h('div', { class: 'pageHead' }, iconBtn('back', t('Back'), () => { f.open = null; renderMusic(root); }), h('span', { class: 'grow' }), p ? iconBtn('more', t('More'), () => menu(p.name, [['info', t('Rename'), () => rename(p, root)], ['download', t('Export as M3U'), () => saveFile(p.name.replace(/[^\p{L}\p{N} _-]/gu, '') + '.m3u', writeM3u(p.name, list), 'audio/x-mpegurl')],
    ['trash', t('Delete playlist'), () => confirm(t('Delete {name}?', { name: p.name }), t('The tracks stay in your library.'), t('Delete'), async () => { await removePlaylist(p.id); f.open = null; renderMusic(root); })]])) : null),
  h('div', { class: 'detailHead', style: { '--h': title.length * 47 % 360 } }, art({ ...first, album: title }, key === 'artist' ? 'round' : 'cover'), h('div', {}, h('small', {}, { album: t('Album'), artist: t('Artist'), playlist: t('Playlist') }[key]), h('h1', {}, title), h('p', {}, [key === 'album' && first.artist, t('{n} tracks', { n: list.length }), minutes(list.reduce((s, x) => s + (x.duration || 0), 0))].filter(Boolean).join(' · ')),
    list.length ? h('div', { class: 'row wrap' }, btn(t('Play'), () => playItem(list[0], list), { kind: 'primary', icon: 'play' }), btn(t('Shuffle'), () => { const s = shuffle(list); playItem(s[0], s); }, { icon: 'shuffle' })) : null)),
  list.length ? h('div', { class: 'stackRows' }, list.map((x, i) => { const el = mediaRow(x, { queue: () => list, more: trackMenu, extra: p ? [iconBtn('up', t('Move up'), () => move(i, -1)), iconBtn('close', t('Remove from playlist'), async () => { await savePlaylist({ ...p, ids: p.ids.filter((y) => y !== x.id) }); detail(root); })] : null });
    if (p) { el.draggable = true; el.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', String(i))); el.addEventListener('dragover', (e) => e.preventDefault()); el.addEventListener('drop', async (e) => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'), ids = list.map((y) => y.id); if (!Number.isInteger(from) || !ids[from]) return; ids.splice(i, 0, ...ids.splice(from, 1)); await savePlaylist({ ...p, ids }); detail(root); }); }
    return el; })) : empty('music', t('This playlist is empty'), t('Add tracks from their menu.')));
}
function rename(p, root) { const x = field(t('Playlist name'), { value: p.name, maxLength: 80, required: true }); dialog(t('Rename'), h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); await savePlaylist({ ...p, name: x.querySelector('input').value }); closeDialog(); detail(root); } }, x, h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'submit' }, t('Save'))))); }

// ── Adding music ─────────────────────────────────────────────────────────────
export function addMusic() { menu(t('Add music'), [['folder', t('Files on this device'), () => importMedia(AUDIO_TYPES), t('MP3, AAC, M4A, FLAC, OGG, WAV and LRC lyrics')], ['server', 'Jellyfin', () => connect('jellyfin'), t('Your own server')], ['server', t('Navidrome or Subsonic'), () => connect('subsonic'), t('Your own server')]]); }
function connect(type) {
  if (state.prefs.localOnly) { toast(t('Local-only mode is on')); return; }
  const url = field(t('Server address'), { type: 'text', inputMode: 'url', required: true, placeholder: 'https://music.example.com' }), user = field(t('User name'), { required: true, autocomplete: 'username' }), password = field(t('Password'), { type: 'password', autocomplete: 'current-password' }), error = h('p', { class: 'error', role: 'alert' });
  const v = (x) => x.querySelector('input').value;
  const form = h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); const go_ = form.querySelector('.primary'); go_.disabled = true; error.textContent = ''; try { const s = await addServer({ type, url: v(url), user: v(user), password: v(password) }); closeDialog(); toast(t('Connected to {name}', { name: s.name })); f.view = 'home'; go('music'); } catch (err) { error.textContent = t(err.message); go_.disabled = false; } } },
    url, user, password, h('small', { class: 'dim' }, t('Your password is used once to sign in and is not saved. Use a plain http address only on your home network.')), error, h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'submit' }, t('Connect'))));
  dialog(type === 'jellyfin' ? t('Connect Jellyfin') : t('Connect Navidrome'), form);
}
const serverMenu = (s) => menu(s.name, [['refresh', t('Update library'), async () => { toast(t('Updating…')); try { toast(t('{n} tracks', { n: num(await refreshServer(s)) })); } catch (err) { toast(t(err.message)); } }], ['trash', t('Disconnect'), () => confirm(t('Disconnect {name}?', { name: s.name }), t('Its saved sign-in and track list are removed from this device.'), t('Disconnect'), () => removeServer(s))]]);

// ── Radio ────────────────────────────────────────────────────────────────────
const stations = () => [...channels().filter((c) => c.kind === 'radio'), ...lib.lists.flatMap((l) => l.channels).filter((c) => c.kind === 'radio' && !channels().includes(c)), ...(state.prefs.providers.radio ? catalogue.radio() : [])];
function radioView(body) {
  if (!stations().length) { fill(body, empty('pic:radio', t('Radio from anywhere'), t('Browse about 1,000 public stations by country and city. Playing one contacts that station directly.'), btn(t('Turn on radio'), async () => { await enableProvider('radio'); radioView(body); }, { kind: 'primary', icon: 'radio' }), btn(t('Add a stream'), () => addChannels('link')))); return; }
  const all = stations(), box = h('div'), home = state.prefs.country || 'MY';
  const pick = (key, title) => {
    const counts = new Map(); for (const s of all) if ((key !== 'area' || s.country === f.country) && (key === 'genre' ? s.genres[0] : s[key])) { const v = key === 'genre' ? s.genres[0] : s[key]; counts.set(v, (counts.get(v) || 0) + 1); }
    const label = (v) => (key === 'country' ? countryName(v) : v), listBox = h('div', { class: 'menu tall' });
    const draw = (q = '') => fill(listBox, [['', t('All')], ...[...counts.keys()].sort((a, b) => (b === home) - (a === home) || label(a).localeCompare(label(b))).filter((v) => matches(label(v), q)).map((v) => [v, label(v)])].map(([v, l]) => h('button', { type: 'button', onclick: () => { f[key] = v; if (key === 'country') f.area = ''; closeDialog(); paint(); } }, h('span', { class: 'grow' }, l), v ? h('small', {}, counts.get(v)) : null, f[key] === v ? icon('check', 'accent') : null)));
    draw(); dialog(title, [searchBox(t('Search'), '', draw), listBox]);
  };
  const filters = h('div', { class: 'filters' });
  const chip = (ic, key, title, value) => h('button', { class: 'filter' + (value ? ' on' : ''), type: 'button', onclick: () => pick(key, title) }, icon(ic), h('span', { class: 'cut' }, value || title), icon('down'));
  const paint = () => {
    const list = all.filter((s) => (!f.country || s.country === f.country) && (!f.area || s.area === f.area) && (!f.genre || s.genres[0] === f.genre) && (!f.q || matches(`${s.title} ${s.area || ''} ${countryName(s.country)} ${s.lang || ''} ${s.genres.join(' ')}`, f.q)));
    if (!f.country) list.sort((a, b) => (b.country === home) - (a.country === home));
    fill(filters, chip('globe', 'country', t('Country'), f.country && countryName(f.country)), f.country && all.some((s) => s.country === f.country && s.area) ? chip('home', 'area', t('City or state'), f.area) : null, chip('grid', 'genre', t('Type'), f.genre));
    fill(box, h('div', { class: 'listHead' }, h('span', {}, t('{n} stations', { n: num(list.length) }))), list.length ? virtualList({ items: list, rowHeight: 68, label: t('Stations'), columns: (w) => Math.floor(w / 430) || 1, render: (s) => mediaRow(s, { queue: () => list }) }) : empty('search', t('No stations match'), t('Try another place or topic.')));
  };
  fill(body, searchBox(t('Station, city or language'), f.q, (q) => { f.q = q; paint(); }), filters, box); paint();
}
void fold;
