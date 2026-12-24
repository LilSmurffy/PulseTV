// Transparent scoring against the chart's own notes.
//   9,000 points are shared across every scorable beat. A golden beat counts double.
//   1,000 points are shared across lines, in proportion to how much of each line was hit.
// Octaves are ignored. Freestyle notes never score. Rap notes need a voice but no pitch.
export const NOTE_POINTS = 9000, LINE_POINTS = 1000;
export const TOLERANCE = { easy: 2, normal: 1, hard: 0.5 };

export const pitchError = (sung, target) => {
  const d = (((sung - target) % 12) + 12) % 12;
  return Math.min(d, 12 - d);
};

const golden = (n) => n.type === 'golden' || n.type === 'goldenRap';
const rap = (n) => n.type === 'rap' || n.type === 'goldenRap';

export class Scorer {
  constructor(part, { perBeat, level = 'normal' }) {
    this.tolerance = TOLERANCE[level];
    this.beats = [];
    part.lines.forEach((line, li) => line.notes.forEach((note) => {
      if (note.type === 'freestyle') return;
      for (let b = 0; b < note.length; b++) {
        this.beats.push({ time: note.start + (b + 0.5) * perBeat, note, line: li, weight: golden(note) ? 2 : 1, hit: false });
      }
    }));
    this.beats.sort((a, b) => a.time - b.time);
    this.total = this.beats.reduce((s, b) => s + b.weight, 0);
    this.lineTotals = part.lines.map((_, i) => this.beats.filter((b) => b.line === i).length);
    this.lineHits = part.lines.map(() => 0);
    this.scorableLines = this.lineTotals.filter(Boolean).length;
    this.next = 0; this.earned = 0; this.judged = 0; this.hits = 0;
  }

  /**
   * Judges each beat passed since the last call, once.
   * @param {number} time song time matching the microphone sample
   * @param {{midi:number}|null} voice null for silence
   */
  update(time, voice) {
    const results = [];
    // Beats skipped by a seek or a stalled tab are missed, not credited to the current note.
    while (this.next < this.beats.length && this.beats[this.next].time <= time) {
      const beat = this.beats[this.next++];
      this.judged++;
      const fresh = time - beat.time < 0.2;
      const ok = !!voice && fresh && (rap(beat.note) || pitchError(voice.midi, 60 + beat.note.pitch) <= this.tolerance);
      if (ok) { beat.hit = true; this.hits++; this.earned += beat.weight; this.lineHits[beat.line]++; }
      results.push({ beat, ok });
    }
    return results;
  }

  get score() {
    if (!this.total) return 0;
    const notes = NOTE_POINTS * this.earned / this.total;
    const lines = LINE_POINTS * this.lineHits.reduce((s, h, i) => s + (this.lineTotals[i] ? h / this.lineTotals[i] : 0), 0) / this.scorableLines;
    return Math.round(notes + lines);
  }

  summary() {
    return {
      score: this.score, max: NOTE_POINTS + LINE_POINTS, hits: this.hits, beats: this.beats.length, judged: this.judged,
      accuracy: this.beats.length ? this.hits / this.beats.length : 0,
      goldenHit: this.beats.filter((b) => b.weight === 2 && b.hit).length, golden: this.beats.filter((b) => b.weight === 2).length,
    };
  }
}
