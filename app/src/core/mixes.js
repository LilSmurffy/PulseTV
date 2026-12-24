// Local recommendations. They use play counts and dates on this device and nothing else.
import { shuffle } from './util.js';

/** @returns {{id,title,items}[]} mixes that have enough tracks to be worth playing */
export function buildMixes(tracks, history, favourites, { now = Date.now(), random = Math.random } = {}) {
  const plays = new Map(history.map((r) => [r.id, r])), loved = new Set(favourites.map((f) => f.id));
  const score = (t) => (plays.get(t.id)?.count || 0) + (loved.has(t.id) ? 3 : 0);
  const out = [], add = (id, title, items, min = 3) => { if (items.length >= min) out.push({ id, title, items: items.slice(0, 50) }); };
  add('top', 'On repeat', tracks.filter((t) => plays.get(t.id)?.count > 1).sort((a, b) => score(b) - score(a)));
  add('new', 'Recently added', tracks.filter((t) => t.added && now - t.added < 60 * 864e5).sort((a, b) => b.added - a.added));
  add('rediscover', 'Rediscover', shuffle(tracks.filter((t) => { const p = plays.get(t.id); return p && now - p.at > 30 * 864e5; }), random));
  add('fresh', 'Not played yet', shuffle(tracks.filter((t) => !plays.has(t.id)), random));
  const byArtist = Map.groupBy ? Map.groupBy(tracks, (t) => t.artist) : tracks.reduce((m, t) => m.set(t.artist, [...(m.get(t.artist) || []), t]), new Map());
  [...byArtist].filter(([a, l]) => a && l.length >= 4).sort((a, b) => b[1].reduce((s, t) => s + score(t), 0) - a[1].reduce((s, t) => s + score(t), 0)).slice(0, 3)
    .forEach(([artist, l]) => add('artist-' + artist, artist, shuffle(l, random)));
  return out;
}
