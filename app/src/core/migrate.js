// One-time import of data saved by Pulse TV 1.1–3.0. The old data is left in place.
import * as db from './db.js';
import { state, save, snapshot } from './state.js';

const read = (storage, key) => { try { return JSON.parse(storage.getItem('ptv.' + key)); } catch { return null; } };

function oldFiles(idb) {
  return new Promise((resolve) => {
    let fresh = false;
    const req = idb.open('pulse-personal', 1);
    req.onupgradeneeded = () => { fresh = true; req.transaction.abort(); };
    req.onerror = () => resolve([]);
    req.onsuccess = () => {
      const old = req.result;
      if (fresh || !old.objectStoreNames.contains('media')) { old.close(); resolve([]); return; }
      const all = old.transaction('media').objectStore('media').getAll();
      all.onsuccess = () => { old.close(); resolve(all.result); };
      all.onerror = () => { old.close(); resolve([]); };
    };
  });
}

/** @param {(id:string) => object|undefined} findItem looks an old ID up in the bundled catalogues */
export async function migrateV3({ storage, idb, findItem }) {
  if (await db.get('kv', 'migrated')) return null;
  const prefs = read(storage, 'prefs');
  const files = idb ? await oldFiles(idb) : [];
  const used = !!prefs || files.length > 0 || ['fav', 'custom', 'collections', 'watchlist'].some((k) => read(storage, k)?.length);
  const report = { used, favourites: 0, channels: 0, files: 0, playlists: 0, watchlist: 0, history: 0, missing: 0 };
  if (!used) { await db.put('kv', { from: null, at: Date.now() }, 'migrated'); return null; }

  for (const f of files) {
    if (!(f?.file instanceof Blob)) continue;
    const track = f.media === 'Music';
    await db.put('media', { id: f.id, kind: track ? 'track' : 'video', title: f.name, artist: track && f.artist !== 'On this device' ? f.artist : '', subtitle: track ? f.artist : f.media, album: '', track: 0, genres: track ? [] : [f.media], lyrics: '', fileName: f.file.name || f.name, size: f.file.size, added: f.added || Date.now(), blob: f.file, duration: 0 });
    report.files++;
  }

  const custom = read(storage, 'custom') || [];
  const channels = custom.filter((c) => c?.url).map((c) => ({ id: c.id, kind: /^radio$/i.test(c.group) ? 'radio' : /^(movies?|series|tv shows)$/i.test(c.group) && !/m3u8/i.test(c.url) ? 'video' : 'tv', title: c.name, url: c.url, tvg: c.tvg || '', art: '', genres: [c.group || 'Other'], country: '', lang: '', quality: '', note: '', provider: 'v3' }));
  if (channels.length) await db.put('lists', { id: 'v3', name: 'Pulse TV 3', url: '', channels, skipped: 0, guideUrl: '', updated: Date.now() });
  report.channels = channels.length;

  const mine = new Map([...channels.map((c) => [c.id, c]), ...files.map((f) => [f.id, { id: f.id, kind: f.media === 'Music' ? 'track' : 'video', title: f.name, subtitle: f.artist, provider: 'device' }])]);
  const find = (id) => { const item = mine.get(id) || findItem(id); if (!item) report.missing++; return item; };
  const pull = (key) => (read(storage, key) || []).map(find).filter(Boolean).map(snapshot);
  state.favourites = pull('fav'); report.favourites = state.favourites.length;
  state.watchlist = pull('watchlist'); report.watchlist = state.watchlist.length;
  await save('favourites'); await save('watchlist');

  for (const p of read(storage, 'collections') || []) { await db.put('playlists', { id: String(p.id), name: String(p.name).slice(0, 80), ids: (p.ids || []).slice(), at: Date.now() }); report.playlists++; }

  const historyOn = prefs?.history !== false;
  if (historyOn) {
    const ids = read(storage, 'recent') || [], now = Date.now();
    for (const [i, id] of ids.entries()) { const item = find(id); if (item) { await db.put('history', { id, item: snapshot(item), at: now - i * 1000, count: 1 }); report.history++; } }
    for (const [id, p] of Object.entries(read(storage, 'positions') || {})) { const item = find(id); if (item && p.duration > 0) await db.put('progress', { id, item: snapshot(item), pos: p.current, dur: p.duration, at: p.at || now }); }
  }
  state.reminders = (read(storage, 'reminders') || []).filter((r) => r.start > Date.now()).map((r) => ({ id: r.id, title: r.title, start: r.start, stop: r.stop, channel: find(r.id)?.title || '' }));
  await save('reminders');

  // People upgrading already used these directories, so keep them switched on.
  Object.assign(state.prefs, {
    name: prefs?.name && prefs.name !== 'Pulse Viewer' ? prefs.name : '', history: historyOn, reduceMotion: !!prefs?.reduceMotion, startMuted: !!prefs?.startMuted,
    hideFailed: prefs?.hideFailed !== false, availableOnly: !!prefs?.availableOnly, externalArt: prefs?.posterArt !== false,
    theme: prefs?.theme === 'daylight' ? 'light' : 'dark', accent: ['iris', 'ember', 'lime'].includes(prefs?.theme) ? prefs.theme : 'mint',
  });
  Object.assign(state.prefs.providers, { channels: true, radio: true, store: true });
  await save('prefs');
  await db.put('kv', { from: '3', at: Date.now(), report }, 'migrated');
  return report;
}
