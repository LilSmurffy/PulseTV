import { fold } from '../core/util.js';

const MAX_PER_CHANNEL = 400;
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => {
  const code = d ? +d : x ? parseInt(x, 16) : 0;
  return code ? (code < 0x110000 ? String.fromCodePoint(code) : '') : entities[n] ?? m;
}).trim();
const attr = (tag, name) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)?.slice(1).find((v) => v !== undefined) || '';

export function xmltvTime(s) {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?(?:\s*([+-])(\d\d)(\d\d))?/.exec(s || '');
  if (!m) return NaN;
  const offset = m[7] ? (m[7] === '-' ? -1 : 1) * (+m[8] * 60 + +m[9]) : 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5] - offset, +(m[6] || 0));
}

const key = (s) => fold(s).replace(/@.*$|\(.*?\)/g, '').replace(/\.[a-z]{2}$/, '').replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Scans XMLTV without building a document tree, so a large guide stays cheap in a worker.
 * Declared entities are refused, which rules out entity-expansion attacks.
 */
export function parseXmltv(text, channels, { now = Date.now(), days = 7 } = {}) {
  if (/<!ENTITY/i.test(text.slice(0, 20000))) throw Error('This guide uses unsupported XML features.');
  if (!/<tv[\s>]/i.test(text.slice(0, 20000))) throw Error('Choose a valid XMLTV guide.');
  const wanted = new Map();
  for (const c of channels) for (const n of [c.tvg, c.title]) {
    const k = n && key(n);
    if (!k) continue;
    if (!wanted.has(k)) wanted.set(k, new Set());
    wanted.get(k).add(c.id);
  }
  const alias = new Map(), guide = {};
  for (const m of text.matchAll(/<channel(\s[^>]*)>([\s\S]*?)<\/channel>/g)) {
    const name = /<display-name[^>]*>([\s\S]*?)<\/display-name>/.exec(m[2])?.[1];
    alias.set(decode(attr(m[1], 'id')), key(decode(name || '')));
  }
  const horizon = now + days * 864e5;
  let count = 0;
  for (const m of text.matchAll(/<programme(\s[^>]*)>([\s\S]*?)<\/programme>/g)) {
    const ref = decode(attr(m[1], 'channel'));
    const ids = wanted.get(key(ref)) || wanted.get(alias.get(ref));
    if (!ids) continue;
    const start = xmltvTime(attr(m[1], 'start')), stop = xmltvTime(attr(m[1], 'stop'));
    if (!(stop > now && stop > start && start < horizon)) continue;
    const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/.exec(m[2])?.[1] || '').slice(0, 160);
    if (!title) continue;
    const about = decode(/<desc[^>]*>([\s\S]*?)<\/desc>/.exec(m[2])?.[1] || '').slice(0, 400);
    for (const id of ids) {
      const list = (guide[id] ??= []);
      if (list.length < MAX_PER_CHANNEL) { list.push(about ? { title, start, stop, about } : { title, start, stop }); count++; }
    }
  }
  for (const list of Object.values(guide)) list.sort((a, b) => a.start - b.start);
  if (!count) throw Error('No upcoming listings match your channels.');
  return { guide, count };
}

export const nowNext = (list, now = Date.now()) => {
  const i = (list || []).findIndex((p) => p.stop > now);
  if (i < 0) return {};
  return list[i].start <= now ? { now: list[i], next: list[i + 1] } : { next: list[i] };
};
