// "Surprise me": one playable pick with an honest reason. Pure, so its rules can be tested.
const minutesOf = (x) => (x.duration || 0) / 60;

/**
 * @param {object} pools { live, music, movies, karaoke } arrays of playable items from enabled sources
 * @param {{mode:string, limit:number}} ask limit in minutes, or 0 for no limit
 * @param {{seen:Set, hidden:Set, plays:Map, favourites:Set, genres:Map, country:string, failed:Set}} know
 */
export function surprise(pools, { mode = 'any', limit = 0 }, know, random = Math.random) {
  const options = [];
  for (const [name, items] of Object.entries(pools)) {
    if (mode !== 'any' && mode !== name) continue;
    const fits = items.filter((x) => !know.seen.has(x.id) && !know.hidden.has(x.id) && !know.failed.has(x.id) && (name === 'live' || !limit || (x.duration > 0 && minutesOf(x) <= limit)));
    // Sample first so a large directory does not drown a small personal library.
    for (let i = 0; i < Math.min(24, fits.length); i++) {
      const item = fits[Math.floor(random() * fits.length)], plays = know.plays.get(item.id) || 0;
      const liked = item.genres?.find((g) => know.genres.get(g)), long = limit && minutesOf(item) / limit;
      let score = random() * 2, reason = null;
      if (know.favourites.has(item.id)) { score += 1; reason = ['You saved this']; }
      else if (liked) { score += Math.min(2, know.genres.get(liked)); reason = ['You often choose {genre}', { genre: liked }]; }
      if (!plays) { score += 0.8; reason ||= name === 'live' ? null : ['You have not played this yet']; }
      if (name === 'live' && item.country === know.country) { score += 1; reason ||= ['On air near you']; }
      if (name === 'movies' && item.poster) score += 1;
      if (long > 0.6) { score += 0.7; reason ||= ['Fits your {n} minutes', { n: limit }]; }
      options.push({ item, mode: name, score, reason: reason || (name === 'live' ? ['Live now, leave whenever you like'] : ['Something different']) });
    }
  }
  return options.sort((a, b) => b.score - a.score)[0] || null;
}

/** Explains an empty result in terms the person can act on. */
export function whyNothing(pools, { mode, limit }, know) {
  const names = mode === 'any' ? Object.keys(pools) : [mode], total = names.reduce((s, k) => s + (pools[k]?.length || 0), 0);
  if (!total) return 'none';
  if (names.every((k) => pools[k].every((x) => know.seen.has(x.id)))) return 'seen';
  return limit ? 'time' : 'none';
}
