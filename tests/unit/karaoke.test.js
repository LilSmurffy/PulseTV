import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch, hzToMidi } from '../../app/src/karaoke/pitch.js';
import { Scorer, pitchError } from '../../app/src/karaoke/scoring.js';
import { fairOrder } from '../../app/src/karaoke/rota.js';
import { parseUltrastar } from '../../app/src/parse/ultrastar.js';
import { demos } from '../../app/src/karaoke/songs.js';

const tone = (hz, { rate = 48000, n = 2048, amp = 0.3, partials = [1, 0.6, 0.4] } = {}) => Float32Array.from({ length: n }, (_, i) => partials.reduce((s, a, k) => s + a * amp * Math.sin((2 * Math.PI * hz * (k + 1) * i) / rate), 0));

test('Pitch: within 10 cents from low to high voices, on two sample rates', () => {
  for (const rate of [44100, 48000]) for (const hz of [98, 130.81, 220, 261.63, 440, 659.26, 880]) {
    const p = detectPitch(tone(hz, { rate }), rate);
    assert.ok(p && Math.abs(hzToMidi(p.hz) - hzToMidi(hz)) < 0.1, `${hz} Hz at ${rate}: ${p?.hz}`);
  }
});
test('Pitch: a weak fundamental keeps the right octave', () => {
  const p = detectPitch(tone(196, { partials: [0.25, 1, 0.8, 0.5] }), 48000);
  assert.ok(Math.abs(hzToMidi(p.hz) - hzToMidi(196)) < 0.2);
});
test('Pitch: silence, quiet hum and noise give nothing', () => {
  assert.equal(detectPitch(new Float32Array(2048), 48000), null);
  assert.equal(detectPitch(tone(220, { amp: 0.002 }), 48000), null);
  let seed = 1; const noise = Float32Array.from({ length: 2048 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.6);
  assert.equal(detectPitch(noise, 48000), null);
});

const chart = parseUltrastar('#BPM:15\n: 0 2 0 a\n* 2 2 4 b\n- 4\nF 5 2 0 x\nR 8 1 0 r\nE');
const sing = (level, voice) => { const s = new Scorer(chart.parts[0], { perBeat: chart.perBeat, level }); for (let t = 0; t <= 10; t += 0.05) s.update(t, voice(t)); return s; };
const target = (t) => { const n = chart.parts[0].lines.flatMap((l) => l.notes).find((x) => t >= x.start && t < x.end); return n && n.type !== 'freestyle' ? { midi: 60 + n.pitch } : null; };

test('Score: silence earns nothing; perfect singing earns exactly 10,000', () => {
  assert.equal(sing('normal', () => null).score, 0);
  assert.equal(sing('hard', target).score, 10000);
});
test('Score: known partial result', () => {
  // Only the two golden beats: 4 of 7 weighted points, and half of line one, none of line two.
  const s = sing('normal', (t) => (t >= 2 && t < 4 ? { midi: 64 } : null));
  assert.equal(s.score, Math.round(9000 * 4 / 7 + 1000 * 0.5 / 2));
  assert.deepEqual([s.summary().hits, s.summary().goldenHit], [2, 2]);
});
test('Score: octaves count, wrong notes do not, freestyle never does', () => {
  assert.equal(sing('normal', (t) => { const v = target(t); return v && { midi: v.midi - 12 }; }).score, 10000);
  assert.equal(sing('hard', (t) => { const v = target(t); return v && { midi: v.midi + 3 }; }).hits, 1);   // the rap beat needs only a voice
  assert.equal(pitchError(71, 60), 1);
});
test('Score: skipping ahead does not collect points, and beats are judged once', () => {
  const s = new Scorer(chart.parts[0], { perBeat: 1 }); s.update(9.9, { midi: 60 }); assert.equal(s.hits, 0); s.update(9.95, { midi: 60 }); assert.equal(s.judged, 5);
});
test('Timing: note onsets match the chart to the millisecond', () => {
  const s = parseUltrastar(demos[0].chart), beat = 60 / (96 * 4);
  s.parts[0].lines.flatMap((l) => l.notes).forEach((n) => assert.ok(Math.abs(n.start - (2.5 + n.beat * beat)) < 0.001));
});
test('Built-in songs can reach full marks', () => {
  for (const d of demos) { const c = parseUltrastar(d.chart), s = new Scorer(c.parts[0], { perBeat: c.perBeat }), notes = c.parts[0].lines.flatMap((l) => l.notes);
    for (let t = 0; t < 60; t += 0.02) { const n = notes.find((x) => t >= x.start && t < x.end); s.update(t, n ? { midi: 60 + n.pitch } : null); } assert.equal(s.score, 10000); }
});
test('Rota: singers alternate, newcomers go first, own order is kept', () => {
  const e = (id, singer) => ({ id, singer }), ids = (l) => l.map((x) => x.id);
  assert.deepEqual(ids(fairOrder([e(1, 'A'), e(2, 'A'), e(3, 'A'), e(4, 'B'), e(5, 'C')])), [1, 4, 5, 2, 3]);
  assert.deepEqual(ids(fairOrder([e(1, 'A'), e(2, 'B'), e(3, 'New')], [e(8, 'A'), e(9, 'B')])), [3, 1, 2]);
});
