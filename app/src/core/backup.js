// Backup and restore. Media files, passwords and server tokens are never included.
import * as db from './db.js';
import { state, save, DEFAULT_PREFS } from './state.js';
import { safeUrl } from './url.js';

export const FORMAT = 'pulsetv-backup', VERSION = 1;
const KEYS = ['prefs', 'favourites', 'watchlist', 'reminders', 'home', 'scores'];
const TABLES = ['playlists', 'history', 'progress', 'lists'];

export async function createBackup() {
  const out = { format: FORMAT, version: VERSION, created: new Date().toISOString(), state: {}, tables: {} };
  for (const k of KEYS) out.state[k] = state[k];
  for (const t of TABLES) out.tables[t] = await db.all(t);
  const songs = await db.all('songs');
  out.tables.songs = songs.map(({ id, title, artist, chart, duet, added }) => ({ id, title, artist, chart, duet, added, missingAudio: true }));
  return JSON.stringify(out);
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v, n = 300) => (typeof v === 'string' ? v.slice(0, n) : '');

/** Keeps known fields with safe types. A backup file is untrusted input. */
function cleanItem(raw) {
  if (!isObject(raw) || !text(raw.id) || !text(raw.kind, 20)) return null;
  const out = { id: text(raw.id), kind: text(raw.kind, 20), title: text(raw.title), provider: text(raw.provider, 60) };
  for (const k of ['subtitle', 'artist', 'album', 'file', 'about', 'credit', 'server', 'cover', 'country', 'tvg', 'ref', 'rights', 'language', 'lang', 'quality', 'note', 'area']) if (text(raw[k])) out[k] = text(raw[k]);
  for (const k of ['url', 'art', 'page', 'rightsUrl']) { const u = safeUrl(raw[k] || 'x:'); if (u) out[k] = u; }
  for (const k of ['duration', 'year']) if (Number.isFinite(+raw[k]) && raw[k] !== '') out[k] = +raw[k];
  out.genres = Array.isArray(raw.genres) ? raw.genres.map((g) => text(g, 60)).filter(Boolean).slice(0, 8) : [];
  if (Array.isArray(raw.alternates)) out.alternates = raw.alternates.map((u) => safeUrl(u)).filter(Boolean).slice(0, 8);
  return out;
}
const items = (list) => (Array.isArray(list) ? list.map(cleanItem).filter(Boolean) : []);

export function readBackup(json) {
  if (json.length > 100e6) throw Error('This backup is too large.');
  let data;
  try { data = JSON.parse(json); } catch { throw Error('This is not a PulseTV backup.'); }
  if (data?.format !== FORMAT) throw Error('This is not a PulseTV backup.');
  if (!(data.version <= VERSION)) throw Error('This backup was made by a newer version of PulseTV.');
  const s = data.state || {}, t = data.tables || {}, prefs = {};
  for (const [k, d] of Object.entries(DEFAULT_PREFS)) if (k !== 'providers' && typeof s.prefs?.[k] === typeof d) prefs[k] = s.prefs[k];
  prefs.providers = Object.fromEntries(Object.keys(DEFAULT_PREFS.providers).map((k) => [k, s.prefs?.providers?.[k] === true]));
  const dated = (rows, extra) => (Array.isArray(rows) ? rows : []).map((r) => { const item = cleanItem(r?.item); return item && { id: item.id, item, at: +r.at || 0, ...extra(r) }; }).filter(Boolean);
  return {
    created: text(data.created, 40),
    state: {
      prefs, favourites: items(s.favourites), watchlist: items(s.watchlist),
      reminders: (Array.isArray(s.reminders) ? s.reminders : []).filter((r) => text(r?.id) && +r.start).map((r) => ({ id: text(r.id), title: text(r.title), channel: text(r.channel), start: +r.start, stop: +r.stop || 0 })),
      home: isObject(s.home) ? { order: (s.home.order || []).map((x) => text(x, 20)), hidden: (s.home.hidden || []).map((x) => text(x, 20)), pinned: (s.home.pinned || []).map((x) => text(x, 20)) } : undefined,
      scores: (Array.isArray(s.scores) ? s.scores : []).filter((x) => Number.isFinite(x?.score)).slice(0, 1000).map((x) => ({ song: text(x.song), title: text(x.title), singer: text(x.singer, 60), score: x.score, at: +x.at || 0 })),
    },
    tables: {
      playlists: (Array.isArray(t.playlists) ? t.playlists : []).filter((p) => text(p?.id)).map((p) => ({ id: text(p.id), name: text(p.name, 80), ids: (p.ids || []).map((x) => text(x)).filter(Boolean), at: +p.at || 0 })),
      history: dated(t.history, (r) => ({ count: +r.count || 1 })), progress: dated(t.progress, (r) => ({ pos: +r.pos || 0, dur: +r.dur || 0 })),
      lists: (Array.isArray(t.lists) ? t.lists : []).filter((l) => text(l?.id)).map((l) => ({ id: text(l.id), name: text(l.name, 80), url: safeUrl(l.url || 'x:'), channels: items(l.channels).map((c) => ({ tvg: '', country: '', ...c })), skipped: 0, guideUrl: '', updated: +l.updated || 0 })),
      songs: (Array.isArray(t.songs) ? t.songs : []).filter((x) => text(x?.id) && typeof x.chart === 'string').map((x) => ({ id: text(x.id), title: text(x.title), artist: text(x.artist), chart: x.chart.slice(0, 2e6), duet: !!x.duet, added: +x.added || 0, missingAudio: true })),
    },
  };
}

/** Restores over the current data. Existing media files stay in place. */
export async function restoreBackup(data) {
  for (const [k, v] of Object.entries(data.state)) if (v !== undefined) { state[k] = v; await save(k); }
  for (const t of TABLES) { await db.clear(t); await db.putAll(t, data.tables[t]); }
  for (const s of data.tables.songs) { const old = await db.get('songs', s.id); if (!old) await db.put('songs', s); }
}
