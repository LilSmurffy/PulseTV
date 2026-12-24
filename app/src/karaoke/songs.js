// Two built-in practice songs. Tunes and words are in the public domain
// ("Ah! vous dirai-je, maman", 1761, with Jane Taylor's words, 1806;
//  "New Britain", 1829, with John Newton's words, 1779).
// Charts and the synthesised backing were made for PulseTV.
import { parseUltrastar } from '../parse/ultrastar.js';

// Each token is syllable|pitch relative to C4|beats. '/' ends a line, '*' marks a golden note, '_' rests, '~' holds.
const twinkle = `Twin|0|4 kle_|0|4 twin|7|4 kle_|7|4 lit|9|4 tle_|9|4 star*|7|8 / How_|5|4 I_|5|4 won|4|4 der_|4|4 what_|2|4 you_|2|4 are*|0|8 /
Up_|7|4 a|7|4 bove_|5|4 the_|5|4 world_|4|4 so_|4|4 high|2|8 / Like_|7|4 a_|7|4 dia|5|4 mond_|5|4 in_|4|4 the_|4|4 sky|2|8 /
Twin|0|4 kle_|0|4 twin|7|4 kle_|7|4 lit|9|4 tle_|9|4 star*|7|8 / How_|5|4 I_|5|4 won|4|4 der_|4|4 what_|2|4 you_|2|4 are*|0|8`;
const grace = `A|0|4 ma|5|8 zing_|9|2 ~|5|2 grace_|9|8 how_|7|4 sweet_|5|8 the_|2|4 sound|0|8 /
That_|0|4 saved_|5|8 a_|9|2 ~|5|2 wretch_|9|8 like_|7|4 me*|12|12 _|0|8 /
I_|9|4 once_|12|8 was_|9|2 ~|5|2 lost_|9|8 but_|7|4 now_|5|8 am_|2|4 found|0|8 /
Was_|0|4 blind_|5|8 but_|9|2 ~|5|2 now_|9|8 I_|7|4 see*|5|12`;

function build({ title, artist, language, bpm, gap, body }) {
  let beat = 0;
  const rows = [];
  for (const token of body.split(/\s+/)) {
    if (token === '/') { rows.push(`- ${beat}`); continue; }
    const [text, pitch, length] = token.split('|');
    if (text !== '_') rows.push(`${text.includes('*') ? '*' : ':'} ${beat} ${length - 1 || 1} ${pitch} ${text.replace('*', '').replace('_', ' ')}`);
    beat += +length;
  }
  return `#TITLE:${title}\n#ARTIST:${artist}\n#LANGUAGE:${language}\n#BPM:${bpm}\n#GAP:${gap}\n${rows.join('\n')}\nE\n`;
}

export const demos = [
  { id: 'demo-twinkle', title: 'Twinkle, Twinkle, Little Star', artist: 'Traditional', chart: build({ title: 'Twinkle, Twinkle, Little Star', artist: 'Traditional', language: 'English', bpm: 96, gap: 2500, body: twinkle }) },
  { id: 'demo-grace', title: 'Amazing Grace', artist: 'Traditional', chart: build({ title: 'Amazing Grace', artist: 'Traditional', language: 'English', bpm: 84, gap: 2860, body: grace }) },
];

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Renders a soft backing: bass and chords, without the melody. */
export async function renderBacking(demo) {
  const song = parseUltrastar(demo.chart), length = song.parts[0].lines.at(-1).end + 2, rate = 32000;
  const ctx = new OfflineAudioContext(1, Math.ceil(length * rate), rate), out = ctx.createGain();
  out.gain.value = 0.5; out.connect(ctx.destination);
  const tone = (f, at, dur, vol, type = 'triangle') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f; o.connect(g); g.connect(out);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    o.start(at); o.stop(at + dur);
  };
  const root = demo.id === 'demo-grace' ? 5 : 0, chords = [[0, 4, 7], [5, 9, 12], [7, 11, 14]], quarter = song.perBeat * 4;
  const click = (at) => tone(1200, at, 0.05, 0.12, 'sine');
  for (let i = demo.id === 'demo-grace' ? 3 : 4; i > 0; i--) if (song.gap - i * quarter >= 0) click(song.gap - i * quarter);
  const bar = demo.id === 'demo-grace' ? 3 : 2, first = song.gap + (demo.id === 'demo-grace' ? quarter : 0);
  const notes = song.parts[0].lines.flatMap((l) => l.notes);
  for (let at = first; at < length - 2; at += quarter * bar) {
    const heard = notes.filter((n) => n.start < at + quarter * bar - 0.01 && n.end > at + 0.01);
    const fit = (c) => heard.reduce((s, n) => s + (c.some((x) => (x + root - n.pitch) % 12 === 0) ? n.length : 0), 0);
    const chord = chords.reduce((a, b) => (fit(b) > fit(a) ? b : a));
    tone(hz(36 + root + chord[0]), at, quarter * bar * 0.95, 0.5);
    for (let b = 1; b < bar; b++) chord.forEach((c) => tone(hz(60 + root + c - 12), at + b * quarter, quarter * 0.9, 0.14));
    if (bar === 2) chord.forEach((c) => tone(hz(48 + root + c), at, quarter * 0.9, 0.1));
  }
  return wav(await ctx.startRendering());
}

export function wav(buffer) {
  const n = buffer.length, view = new DataView(new ArrayBuffer(44 + n * 2)), pcm = buffer.getChannelData(0), put = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  put(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); put(36, 'data'); view.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return new Blob([view], { type: 'audio/wav' });
}
