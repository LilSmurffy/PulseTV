// Everything the user owns: files, playlists, channel lists, connected servers and karaoke songs.
import * as db from './db.js';
import { emit } from './bus.js';
import { hashId, uid, titleKey } from './util.js';
import { fetchText } from './net.js';
import { parseInBackground } from './background.js';
import { tagsFromFile } from '../parse/tags.js';
import { parseLrc } from '../parse/lyrics.js';
import { decodeChart, parseUltrastar } from '../parse/ultrastar.js';
import * as catalogue from '../providers/catalogue.js';
import { serverTracks, connectServer, forgetServer } from '../providers/servers.js';
import { state } from './state.js';

export const lib = { media: new Map(), playlists: [], lists: [], songs: new Map(), servers: [], serverTracks: [] };
const AUDIO = /\.(mp3|m4a|aac|wav|flac|oga|opus|ogg)$/i, VIDEO = /\.(mp4|m4v|webm|mov|mkv|ogv)$/i, IMAGE = /\.(jpe?g|png|webp)$/i;
const artUrls = new Map();

export async function loadLibrary() {
  for (const m of await db.all('media')) lib.media.set(m.id, m);
  for (const s of await db.all('songs')) lib.songs.set(s.id, s);
  lib.playlists = await db.all('playlists');
  lib.lists = await db.all('lists');
  lib.servers = await db.get('kv', 'servers') || [];
  lib.serverTracks = await db.get('kv', 'serverTracks') || [];
}

const asItem = (m) => ({ ...m, blob: undefined, artBlob: undefined, provider: 'device', art: m.artBlob ? artOf(m) : undefined });
function artOf(m) { if (!artUrls.has(m.id)) artUrls.set(m.id, URL.createObjectURL(m.artBlob)); return artUrls.get(m.id); }
export const tracks = () => [...[...lib.media.values()].filter((m) => m.kind === 'track').map(asItem), ...lib.serverTracks];
export const videos = () => [...lib.media.values()].filter((m) => m.kind === 'video').map(asItem);

// ── Files ────────────────────────────────────────────────────────────────────
export const mediaId = (file) => 'local-' + hashId([file.name, file.size, file.lastModified].join('|'));

function probe(file, tag) {
  return new Promise((resolve) => {
    const el = document.createElement(tag), url = URL.createObjectURL(file);
    const done = (v) => { clearTimeout(t); el.removeAttribute('src'); URL.revokeObjectURL(url); resolve(v); };
    const t = setTimeout(() => done(0), 4000);
    el.preload = 'metadata';
    el.onloadedmetadata = () => done(Number.isFinite(el.duration) ? el.duration : 0);
    el.onerror = () => done(0);
    el.src = url;
  });
}

const stem = (n) => n.split('/').pop().replace(/\.[^.]+$/, '').toLowerCase();

/** Adds audio, video, lyrics and karaoke files in one go. Related files are matched by name. */
export async function addFiles(files, { onProgress } = {}) {
  const result = { tracks: 0, videos: 0, songs: 0, lyrics: 0, captions: 0, skipped: [], unsaved: 0 };
  const all = [...files], charts = all.filter((f) => /\.txt$/i.test(f.name)), used = new Set();
  for (const file of charts) {
    try { const parts = await addSong(file, all); parts.forEach((f) => used.add(f)); result.songs++; } catch (err) { result.skipped.push({ name: file.name, why: err.message }); }
    used.add(file);
  }
  const rest = all.filter((f) => !used.has(f)), lrc = new Map(), subs = new Map();
  for (const f of rest) { if (/\.lrc$/i.test(f.name)) lrc.set(stem(f.name), f); if (/\.(srt|vtt)$/i.test(f.name)) subs.set(stem(f.name), f); }
  let n = 0;
  for (const file of rest) {
    onProgress?.(++n, rest.length);
    if (/\.(lrc|srt|vtt)$/i.test(file.name) || IMAGE.test(file.name)) continue;
    const audio = AUDIO.test(file.name) || file.type.startsWith('audio/'), video = !audio && (VIDEO.test(file.name) || file.type.startsWith('video/'));
    if (!file.size || !(audio || video)) { result.skipped.push({ name: file.name, why: 'Unsupported file' }); continue; }
    const id = mediaId(file), old = lib.media.get(id);
    const tags = audio ? await tagsFromFile(file) : { title: file.name.replace(/\.[^.]+$/, '').replace(/[._]+/g, ' ') };
    const row = { id, kind: audio ? 'track' : 'video', title: tags.title, artist: tags.artist || '', subtitle: tags.artist || '', album: tags.album || '', albumArtist: tags.albumArtist || '', track: tags.track || 0, year: tags.year || '',
      genres: tags.genre ? [tags.genre] : [], lyrics: tags.lyrics || old?.lyrics || '', fileName: file.name, size: file.size, added: old?.added || Date.now(), blob: file,
      artBlob: tags.art ? new Blob([tags.art.bytes], { type: tags.art.mime }) : undefined, duration: await probe(file, audio ? 'audio' : 'video') };
    const l = lrc.get(stem(file.name)), s = subs.get(stem(file.name));
    if (l) { row.lyrics = await l.text(); result.lyrics++; lrc.delete(stem(file.name)); }
    if (s) { row.captions = [{ label: s.name, text: await s.text() }]; result.captions++; }
    try { await db.put('media', row); } catch { result.unsaved++; }
    lib.media.set(id, row);
    result[audio ? 'tracks' : 'videos']++;
  }
  // Lyrics added later attach to a track that is already in the library.
  for (const [name, f] of lrc) {
    const m = [...lib.media.values()].find((x) => x.kind === 'track' && (stem(x.fileName) === name || titleKey(x.artist + x.title) === titleKey(name)));
    if (m) { m.lyrics = await f.text(); await db.put('media', m).catch(() => {}); result.lyrics++; } else result.skipped.push({ name: f.name, why: 'No matching track' });
  }
  emit('library');
  return result;
}

export async function updateMedia(id, change) { const m = lib.media.get(id); if (!m) return; Object.assign(m, change); await db.put('media', m); emit('library'); }

export async function removeMedia(id) {
  await db.remove('media', id);
  lib.media.delete(id);
  if (artUrls.has(id)) { URL.revokeObjectURL(artUrls.get(id)); artUrls.delete(id); }
  for (const p of lib.playlists) if (p.ids.includes(id)) { p.ids = p.ids.filter((x) => x !== id); await db.put('playlists', p); }
  emit('library');
}

// ── Playlists ────────────────────────────────────────────────────────────────
export async function savePlaylist(p) {
  const row = { id: p.id || uid(), name: p.name.trim().slice(0, 80) || 'Playlist', ids: p.ids || [], at: p.at || Date.now() };
  const i = lib.playlists.findIndex((x) => x.id === row.id);
  if (i < 0) lib.playlists.push(row); else lib.playlists[i] = row;
  await db.put('playlists', row); emit('library');
  return row;
}
export async function removePlaylist(id) { lib.playlists = lib.playlists.filter((p) => p.id !== id); await db.remove('playlists', id); emit('library'); }

// ── Channel lists ────────────────────────────────────────────────────────────
/** Validates first, then replaces. A failed update leaves the previous list untouched. */
export async function addList({ id = uid(), name, url, text }) {
  const old = lib.lists.find((l) => l.id === id);
  const raw = text ?? await fetchText(url, { maxBytes: 60e6, timeout: 45000 });
  const parsed = await parseInBackground('m3u', { text: raw, options: { base: url, listId: id } });
  if (old && parsed.channels.length < old.channels.length * 0.2) throw Error('The new list looks incomplete, so the previous one was kept.');
  const row = { id, name: (name || old?.name || (url ? new URL(url).hostname : 'My channels')).slice(0, 80), url: url || '', channels: parsed.channels, skipped: parsed.skipped, guideUrl: parsed.guideUrl, updated: Date.now() };
  await db.put('lists', row);
  if (old) lib.lists[lib.lists.indexOf(old)] = row; else lib.lists.push(row);
  cache = null; emit('library');
  return row;
}
export async function removeList(id) { await db.remove('lists', id); lib.lists = lib.lists.filter((l) => l.id !== id); cache = null; emit('library'); }

let cache = null;
/** The user's own lists first, then Malaysian channels, then the opt-in world directory. */
export function channels() {
  const key = [state.prefs.providers.channels, ...lib.lists.map((l) => l.id + l.updated)].join();
  if (cache?.key === key) return cache.list;
  const own = lib.lists.flatMap((l) => l.channels), known = new Set(own.map((c) => c.url));
  const list = [...own];
  if (state.prefs.providers.channels) {
    const replaced = lib.lists.some((l) => l.id === 'iptv-org');
    for (const c of [...catalogue.malaysia, ...(replaced ? [] : catalogue.directory())]) if (!c.url || !known.has(c.url)) { if (c.url) known.add(c.url); list.push(c); }
  }
  cache = { key, list, byId: new Map(list.map((c) => [c.id, c])) };
  return list;
}
export const channelById = (id) => { channels(); return cache.byId.get(id); };

/** Other authorised feeds for the same channel only: same guide ID, or same name and country. */
export function alternates(item) {
  if (item.kind !== 'tv') return [];
  const id = (item.tvg || '').replace(/@.*$/, '').toLowerCase(), name = titleKey(item.title);
  const urls = new Set(channelById(item.id)?.alternates || item.alternates || []);
  for (const c of channels()) {
    if (!c.url || c.url === item.url) continue;
    if ((id && c.tvg.replace(/@.*$/, '').toLowerCase() === id) || (titleKey(c.title) === name && c.country === item.country && c.country)) urls.add(c.url);
  }
  urls.delete(item.url);
  return [...urls].slice(0, 4);
}

// ── Servers ──────────────────────────────────────────────────────────────────
export async function addServer(form) {
  const config = await connectServer(form);
  config.name = form.name || new URL(config.url).hostname;
  try { await refreshServer(config); } catch (err) { await forgetServer(config); throw err; }
  lib.servers.push(config);
  await db.put('kv', lib.servers, 'servers');
  emit('library');
  return config;
}
export async function refreshServer(config) {
  const fresh = await serverTracks(config);
  lib.serverTracks = [...lib.serverTracks.filter((t) => t.server !== config.id), ...fresh];
  await db.put('kv', lib.serverTracks, 'serverTracks');
  emit('library');
  return fresh.length;
}
export async function removeServer(config) {
  await forgetServer(config).catch(() => {});
  lib.servers = lib.servers.filter((s) => s.id !== config.id);
  lib.serverTracks = lib.serverTracks.filter((t) => t.server !== config.id);
  await db.put('kv', lib.servers, 'servers'); await db.put('kv', lib.serverTracks, 'serverTracks');
  emit('library');
}

// ── Karaoke songs ────────────────────────────────────────────────────────────
const byName = (files, ref) => ref && files.find((f) => f.name.toLowerCase() === ref.split(/[\\/]/).pop().toLowerCase());

export async function addSong(chartFile, files = []) {
  const chart = decodeChart(new Uint8Array(await chartFile.arrayBuffer())), song = parseUltrastar(chart);
  const audio = byName(files, song.audio) || files.find((f) => AUDIO.test(f.name) && stem(f.name) === stem(chartFile.name));
  const instrumental = byName(files, song.instrumental) || files.find((f) => f !== audio && AUDIO.test(f.name) && /instrumental|karaoke|minus/i.test(f.name) && titleKey(f.name).includes(titleKey(song.title)));
  const cover = byName(files, song.cover);
  const row = { id: 'song-' + hashId(titleKey(song.artist) + '|' + titleKey(song.title)), title: song.title || stem(chartFile.name), artist: song.artist, chart, audio, instrumental, cover, added: Date.now(), duet: song.duet };
  if (!audio && !instrumental) row.missingAudio = song.audio || true;
  await db.put('songs', row).catch(() => {});
  lib.songs.set(row.id, row);
  emit('library');
  return [audio, instrumental, cover].filter(Boolean);
}
export async function updateSong(id, change) { const s = lib.songs.get(id); Object.assign(s, change); if (s.audio || s.instrumental) delete s.missingAudio; await db.put('songs', s); emit('library'); }
export async function removeSong(id) { await db.remove('songs', id); lib.songs.delete(id); emit('library'); }
export const songFor = (item) => [...lib.songs.values()].find((s) => titleKey(s.title) === titleKey(item.title) && (!s.artist || !item.artist || titleKey(s.artist) === titleKey(item.artist)));

/** Finds a remembered lyric line in saved lyrics. */
export function searchLyrics(query, fold) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.join('').length < 5) return [];
  const hits = [];
  for (const m of tracks()) {
    if (!m.lyrics) continue;
    const line = (parseLrc(m.lyrics).map((l) => l.text).concat(/\[\d/.test(m.lyrics) ? [] : m.lyrics.split('\n'))).find((l) => { const f = fold(l); return words.every((w) => f.includes(w)); });
    if (line) hits.push({ item: m, line });
  }
  return hits;
}
