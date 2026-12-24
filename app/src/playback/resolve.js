// Turns a library item into something a media element can play.
import { lib, alternates } from '../core/library.js';
import { allow, fetchJson, NetError } from '../core/net.js';
import { serverStream } from '../providers/servers.js';
import { filmSources } from '../providers/films-query.js';

export async function resolveItem(item) {
  if (item.provider === 'device' || /^local-/.test(item.id)) {
    const m = lib.media.get(item.id);
    if (!m) throw new NetError('missing', 'This file is no longer in the library', 404);
    const url = URL.createObjectURL(m.blob);
    return { url, revoke: () => URL.revokeObjectURL(url) };
  }
  if (item.server) {
    const config = lib.servers.find((s) => s.id === item.server);
    if (!config) throw new NetError('missing', 'This server is no longer connected', 404);
    return { url: await serverStream(config, item.ref) };
  }
  const url = allow(item.url);
  let path = ''; try { path = new URL(url).pathname; } catch { /* checked above */ }
  return { url, hls: /\.m3u8$/i.test(path), alternates: alternates(item) };
}

const extras = new Map();
export async function filmExtras(item) {
  if (!item.file) return null;
  if (!extras.has(item.file)) extras.set(item.file, await filmSources(item.file, (u) => fetchJson(u, { maxBytes: 5e6 })));
  return extras.get(item.file);
}
