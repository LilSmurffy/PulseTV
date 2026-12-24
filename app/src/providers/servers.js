// The listener's own Jellyfin, Navidrome or other Subsonic-compatible server.
import { fetchJson, allow } from '../core/net.js';
import { safeUrl } from '../core/url.js';
import { native } from '../core/native.js';
import { md5 } from './md5.js';

const lan = { lan: true };
const base = (url) => {
  const typed = /^https?:\/\//i.test(url.trim()) ? url.trim() : 'https://' + url.trim();
  const safe = safeUrl(typed, { allowLan: true });
  if (!safe) throw Error('Use an https address, or http for a server on your home network.');
  return safe.replace(/\/+$/, '');
};
const q = (o) => new URLSearchParams(o).toString();
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

const jellyfin = {
  async connect({ url, user, password }) {
    const root = base(url), device = hex();
    const auth = `MediaBrowser Client="PulseTV", Device="PulseTV", DeviceId="${device}", Version="4.0.0"`;
    const res = await fetchJson(root + '/Users/AuthenticateByName', { ...lan, method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth }, body: JSON.stringify({ Username: user, Pw: password }) });
    if (!res.AccessToken) throw Error('The server did not accept this sign-in.');
    return { config: { type: 'jellyfin', url: root, user, userId: res.User.Id }, secret: res.AccessToken };
  },
  async tracks({ url, userId }, token) {
    const out = [];
    for (let start = 0; ; start += 1000) {
      const res = await fetchJson(`${url}/Users/${encodeURIComponent(userId)}/Items?${q({ IncludeItemTypes: 'Audio', Recursive: true, SortBy: 'Album,ParentIndexNumber,IndexNumber', StartIndex: start, Limit: 1000 })}`, { ...lan, headers: { Authorization: `MediaBrowser Token="${token}"` } });
      for (const t of res.Items) out.push({ ref: t.Id, title: t.Name, artist: (t.Artists || []).join(', '), album: t.Album || '', track: t.IndexNumber || 0, year: t.ProductionYear || '', duration: (t.RunTimeTicks || 0) / 1e7, genre: t.Genres?.[0] || '', cover: t.AlbumPrimaryImageTag ? t.AlbumId : '' });
      if (out.length >= res.TotalRecordCount || !res.Items.length || out.length > 50000) return out;
    }
  },
  stream: ({ url }, token, ref) => `${url}/Audio/${encodeURIComponent(ref)}/stream?${q({ static: true, api_key: token })}`,
  cover: ({ url }, token, id) => `${url}/Items/${encodeURIComponent(id)}/Images/Primary?maxWidth=400`,
  async lyrics({ url }, token, ref) {
    const res = await fetchJson(`${url}/Audio/${encodeURIComponent(ref)}/Lyrics`, { ...lan, headers: { Authorization: `MediaBrowser Token="${token}"` } });
    return (res.Lyrics || []).filter((l) => l.Start !== undefined).map((l) => { const s = l.Start / 1e7; return `[${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}]${l.Text}`; }).join('\n');
  },
};

// The stored secret is salt:token. The password itself is never kept.
const subAuth = (user, secret) => { const [s, t] = secret.split(':'); return { u: user, s, t, v: '1.16.1', c: 'PulseTV', f: 'json' }; };
async function sub({ url, user }, secret, call, params = {}) {
  const res = (await fetchJson(`${url}/rest/${call}?${q({ ...subAuth(user, secret), ...params })}`, lan))['subsonic-response'];
  if (res?.status !== 'ok') throw Error(res?.error?.message || 'The server did not accept this sign-in.');
  return res;
}
const subsonic = {
  async connect({ url, user, password }) {
    const salt = hex(), secret = salt + ':' + md5(password + salt), config = { type: 'subsonic', url: base(url), user };
    await sub(config, secret, 'ping.view');
    return { config, secret };
  },
  async tracks(config, secret) {
    const out = [];
    for (let offset = 0; ; offset += 500) {
      const res = await sub(config, secret, 'search3.view', { query: '', songCount: 500, songOffset: offset, albumCount: 0, artistCount: 0 });
      const songs = res.searchResult3?.song || [];
      for (const t of songs) out.push({ ref: t.id, title: t.title, artist: t.artist || '', album: t.album || '', track: t.track || 0, year: t.year || '', duration: t.duration || 0, genre: t.genre || '', cover: t.coverArt || '' });
      if (songs.length < 500 || out.length > 50000) return out;
    }
  },
  stream: ({ url, user }, secret, ref) => `${url}/rest/stream.view?${q({ ...subAuth(user, secret), id: ref })}`,
  cover: ({ url, user }, secret, id) => `${url}/rest/getCoverArt.view?${q({ ...subAuth(user, secret), id, size: 400 })}`,
  async lyrics(config, secret, ref) {
    const res = await sub(config, secret, 'getLyricsBySongId.view', { id: ref });
    const synced = res.lyricsList?.structuredLyrics?.find((l) => l.synced);
    return (synced?.line || []).map((l) => { const s = (l.start || 0) / 1000; return `[${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}]${l.value}`; }).join('\n');
  },
};

const kinds = { jellyfin, subsonic };
const key = (config) => 'server:' + config.id;

export async function connectServer(form) {
  const { config, secret } = await kinds[form.type].connect(form);
  config.id = hex();
  await native.secrets.set(key(config), secret);
  return config;
}
export const forgetServer = (config) => native.secrets.remove(key(config));
async function secretOf(config) {
  const s = await native.secrets.get(key(config));
  if (!s) throw Object.assign(Error('Sign in to your library again.'), { code: 'signin' });
  return s;
}
export async function serverTracks(config) {
  const secret = await secretOf(config);
  return (await kinds[config.type].tracks(config, secret)).slice(0, 50000).map((t) => ({
    ...t, id: `srv-${config.id}-${t.ref}`, kind: 'track', subtitle: t.artist, provider: 'server', server: config.id }));
}
/** Addresses contain a token, so build them at play time and never store them. */
export const serverStream = async (config, ref) => allow(kinds[config.type].stream(config, await secretOf(config), ref), lan);
export const serverCover = async (config, id) => allow(kinds[config.type].cover(config, await secretOf(config), id), lan);
export const serverLyrics = async (config, ref) => kinds[config.type].lyrics(config, await secretOf(config), ref).catch(() => '');
