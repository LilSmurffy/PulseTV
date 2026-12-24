import { hashId } from '../core/util.js';
import { safeUrl } from '../core/url.js';

export const MAX_ENTRIES = 50000;
const attr = (info, key) => new RegExp(`\\b${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(info)?.slice(1).find((v) => v !== undefined) || '';
const cut = (s, n) => String(s || '').trim().slice(0, n);

/** `Name.my@SD` → MY */
export const countryFromTvg = (id) => /\.([a-z]{2})(?:@|$)/i.exec(id || '')?.[1]?.toUpperCase() || '';

/**
 * Parses an M3U or M3U8 channel list. Unsupported rows are counted, never guessed at.
 * Streams needing custom headers, DRM or DASH are skipped because the app cannot play them.
 */
export function parseM3u(text, { base, listId = 'import', lan = false } = {}) {
  if (typeof text !== 'string') throw Error('Choose a text playlist');
  if (/^\s*#EXT-X-(?:STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE)/im.test(text)) {
    const url = base && safeUrl(base, { allowLan: lan });
    if (!url) throw Error('This is a single video stream. Add its web address instead.');
    return { channels: [channel({ name: new URL(url).hostname, url, listId })], skipped: 0, guideUrl: '' };
  }
  const channels = [], byUrl = new Map();
  let skipped = 0, info = null, group = '', blocked = false, guideUrl = '';
  for (let at = 0, end; at < text.length; at = end + 1) {
    end = text.indexOf('\n', at);
    if (end < 0) end = text.length;
    const line = text.slice(at, end).trim();
    if (!line) continue;
    if (line[0] === '#') {
      if (/^#EXTM3U/i.test(line)) guideUrl = safeUrl(attr(line, 'url-tvg') || attr(line, 'x-tvg-url') || 'x:') || '';
      else if (/^#EXTINF:/i.test(line)) { info = line; blocked = /\bhttp-(?:user-agent|referr?er)\s*=/i.test(line); group = ''; }
      else if (/^#EXTGRP:/i.test(line)) group = line.slice(8);
      else if (/^#(?:EXTVLCOPT|KODIPROP|EXTHTTP)/i.test(line)) blocked = true;
      continue;
    }
    const url = blocked || line.includes('|') ? '' : safeUrl(line, { base, allowLan: lan });
    if (!url || /\.mpd(?:$|\?)/i.test(url)) skipped++;
    else if (byUrl.has(url)) {
      const extra = cut(attr(info || '', 'group-title') || group, 60);
      const c = byUrl.get(url);
      if (extra && !c.genres.includes(extra)) c.genres.push(extra);
    } else if (channels.length >= MAX_ENTRIES) skipped++;
    else {
      const name = info?.replace(/^(?:"[^"]*"|'[^']*'|[^",'])*,/, '');
      const c = channel({
        name: name && name !== info ? name : attr(info || '', 'tvg-name') || new URL(url).hostname,
        url, listId, tvg: attr(info || '', 'tvg-id'), logo: attr(info || '', 'tvg-logo'),
        group: attr(info || '', 'group-title') || group, lang: attr(info || '', 'tvg-language'),
        country: attr(info || '', 'tvg-country'),
      });
      byUrl.set(url, c);
      channels.push(c);
    }
    info = null; group = ''; blocked = false;
  }
  if (!channels.length) throw Error('No supported channels found in this list.');
  return { channels, skipped, guideUrl };
}

export function channel({ name, url, listId, tvg = '', logo = '', group = '', lang = '', country = '' }) {
  const raw = cut(name, 160);
  const genres = cut(group, 200).split(';').map((g) => g.trim()).filter(Boolean);
  const code = /^[a-z]{2}$/i.test(country.trim()) ? country.trim().toUpperCase() : countryFromTvg(tvg);
  return {
    id: hashId(url), kind: /^radio$/i.test(genres[0] || '') ? 'radio' : 'tv',
    title: raw.replace(/\s*\(\d{3,4}[pi]\)/gi, '').replace(/\s*\[(?:Geo-blocked|Not 24\/7|Offline)[^\]]*\]/gi, '').trim() || raw,
    url, tvg: cut(tvg, 120), art: safeUrl(logo || 'x:'), genres: genres.length ? genres : ['Other'],
    country: code, lang: cut(lang, 60), quality: /\((\d{3,4}[pi])\)/i.exec(raw)?.[1] || '',
    note: /\[([^\]]*(?:Geo-blocked|Not 24\/7|Offline)[^\]]*)\]/i.exec(raw)?.[1] || '', provider: listId,
  };
}

/** Joins channels that describe the same station. The first feed is primary; the rest are alternates. */
export function dedupe(channels) {
  const seen = new Map(), out = [];
  for (const c of channels) {
    const base = c.tvg.replace(/@.*$/, '').toLowerCase();
    const key = base ? base + '|' + c.title.toLowerCase() : '';
    const first = key && seen.get(key);
    if (first) { (first.alternates ??= []).push(c.url); for (const g of c.genres) if (!first.genres.includes(g)) first.genres.push(g); }
    else { const copy = { ...c, genres: [...c.genres] }; if (key) seen.set(key, copy); out.push(copy); }
  }
  return out;
}

/** Playlist export. Local files are written by name; nothing private is included. */
export function writeM3u(name, tracks) {
  const clean = (s) => String(s || '').replace(/[\r\n]+/g, ' ');
  return ['#EXTM3U', '#PLAYLIST:' + clean(name),
    ...tracks.flatMap((t) => [`#EXTINF:${Math.round(t.duration || -1)},${clean(t.artist ? t.artist + ' - ' + t.title : t.title)}`, clean(t.fileName || t.title)])].join('\n') + '\n';
}
