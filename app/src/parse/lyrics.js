const TIME = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const WORD = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
const seconds = (m, s, f) => +m * 60 + +s + (f ? +('0.' + f) : 0);

/** Parses LRC and enhanced (word-timed) LRC into [{ start, end, text, words? }] in seconds. */
export function parseLrc(text) {
  if (typeof text !== 'string' || text.length > 2e6) return [];
  const offset = +(/^\s*\[offset:\s*([+-]?\d+)\s*\]/im.exec(text)?.[1] || 0) / 1000;
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(TIME)];
    if (!stamps.length) continue;
    const last = stamps.at(-1), body = raw.slice(last.index + last[0].length);
    const marks = [...body.matchAll(WORD)];
    const plain = body.replace(WORD, '').replace(/\s+/g, ' ').trim();
    const words = marks.map((m, i) => ({
      start: seconds(m[1], m[2], m[3]) - offset,
      text: body.slice(m.index + m[0].length, marks[i + 1]?.index ?? body.length),
    })).filter((w) => w.text.trim());
    for (const s of stamps) {
      const start = Math.max(0, seconds(s[1], s[2], s[3]) - offset);
      lines.push(words.length && stamps.length === 1 ? { start, text: plain, words } : { start, text: plain });
    }
  }
  lines.sort((a, b) => a.start - b.start);
  lines.forEach((l, i) => { l.end = lines[i + 1]?.start ?? l.start + 5; });
  return lines.filter((l) => l.text);
}

/** Index of the line active at time t, or -1 before the first line. */
export function activeLine(lines, t) {
  let lo = 0, hi = lines.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= t) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/** SubRip → WebVTT so the browser can render captions natively. Markup is stripped. */
export function srtToVtt(text) {
  if (/^\uFEFF?WEBVTT/.test(text)) return text;
  return 'WEBVTT\n\n' + text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    .replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
    .replace(/<(?!\/?[ibu]>)[^>\n]*>/g, '');
}
