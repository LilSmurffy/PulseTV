// In-memory view of small user data, written through to the database.
import * as db from './db.js';
import { emit } from './bus.js';

export const DEFAULT_PREFS = {
  name: '', theme: 'dark', accent: 'mint', language: '', reduceMotion: false, haptics: true,
  localOnly: false, externalArt: true, history: true, startMuted: false,
  hideFailed: true, availableOnly: false, country: '',
  // Online providers are off until the user turns them on.
  providers: { channels: false, radio: false, films: false, guide: false, store: false },
  micDelay: 0, scoring: true, record: false, vocalReduce: false,
};

export const HOME_SECTIONS = ['continue', 'surprise', 'live', 'films', 'music', 'radio', 'karaoke'];

export const state = {
  prefs: structuredClone(DEFAULT_PREFS),
  favourites: [],   // item snapshots, newest first
  watchlist: [],
  reminders: [],
  guide: {},        // channel id -> programmes
  checks: {},       // channel id -> { ok, at }
  home: { order: [...HOME_SECTIONS], hidden: [], pinned: [] },
  sessions: {},     // per-mode queue, index and position
  scores: [],
  lastChannel: null,
};
const PERSISTED = Object.keys(state);

export async function loadState() {
  for (const key of PERSISTED) {
    const saved = await db.get('kv', key);
    if (saved === undefined) continue;
    state[key] = key === 'prefs'
      ? { ...structuredClone(DEFAULT_PREFS), ...saved, providers: { ...DEFAULT_PREFS.providers, ...saved.providers } }
      : saved;
  }
  const order = state.home.order.filter((k) => HOME_SECTIONS.includes(k));
  state.home.order = [...order, ...HOME_SECTIONS.filter((k) => !order.includes(k))];
}

export async function save(key) {
  if (!PERSISTED.includes(key)) throw Error('Unknown state: ' + key);
  emit('state', key);
  await db.put('kv', structuredClone(state[key]), key);
}

export function setPref(key, value) {
  state.prefs[key] = value;
  emit('pref', key);
  return save('prefs');
}

/** Only the fields needed to list and replay an item. No files, tokens or signed links. */
export function snapshot(item) {
  const { id, kind, title, subtitle, artist, album, art, country, genres, provider, url, tvg, ref, duration, page, rights, year, language, custom, lang, file, about, rightsUrl, credit, poster, server, cover, area, alternates } = item;
  return JSON.parse(JSON.stringify({ id, kind, title, subtitle, artist, album, art: /^blob:/.test(art || '') ? undefined : art, country, genres, provider, url, tvg, ref, duration, page, rights, year, language, custom, lang, file, about, rightsUrl, credit, poster, server, cover, area, alternates }));
}

const toggleIn = (key) => async (item) => {
  const had = state[key].some((x) => x.id === item.id);
  state[key] = had ? state[key].filter((x) => x.id !== item.id) : [snapshot(item), ...state[key]];
  await save(key);
  return !had;
};
export const toggleFavourite = toggleIn('favourites');
export const toggleWatchlist = toggleIn('watchlist');
export const isFavourite = (id) => state.favourites.some((x) => x.id === id);
export const isWatchlisted = (id) => state.watchlist.some((x) => x.id === id);
