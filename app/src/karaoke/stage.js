// The singing stage. Lyrics, notes and scoring all follow the song's own audio clock.
import { h, icon, $, fill } from '../ui/dom.js';
import { t, num } from '../core/i18n.js';
import { state, save, setPref } from '../core/state.js';
import * as db from '../core/db.js';
import { uid, clock } from '../core/util.js';
import { native } from '../core/native.js';
import { btn, dialog, haptic, iconBtn, menu, toast, toggle } from '../ui/components.js';
import { Mic } from './mic.js';
import { Scorer, TOLERANCE } from './scoring.js';

let current = null;
export const stageOpen = () => !!current;
export const closeStage = () => current?.close();

/**
 * @param {object} o
 * @param {string} o.title
 * @param {object} [o.chart] parsed UltraStar chart; without one the stage is lyrics-only
 * @param {{start,end,text}[]} [o.lines] timed lyrics used when there is no chart
 * @param {Blob} o.audioBlob @param {boolean} o.backing true when `audioBlob` has no lead vocal
 * @param {string[]} o.singers @param {(result) => void} o.onclose
 */
export function openStage(o) { current?.close(); current = new Stage(o); return current; }

class Stage {
  constructor(o) {
    Object.assign(this, o); this.source = o;
    this.parts = o.chart ? o.chart.parts : [{ name: '', lines: (o.lines || []).map((l) => ({ ...l, notes: [] })) }];
    this.scored = !!o.chart && state.prefs.scoring;
    this.mics = []; this.voices = []; this.scorers = []; this.traces = []; this.line = this.parts.map(() => -2);
    this.level = 'normal';
    this.build();
    history.replaceState(history.state, '');
    this.begin();
  }

  build() {
    this.audio = h('audio', { preload: 'auto' });
    this.url = URL.createObjectURL(this.audioBlob); this.audio.src = this.url;
    this.canvas = h('canvas', { 'aria-hidden': 'true' });
    this.words = this.parts.map((p, i) => h('div', { class: 'words p' + i }, p.name || this.parts.length > 1 ? h('small', {}, this.singers[i] || p.name) : null, h('p', { class: 'cur' }), h('p', { class: 'nxt' })));
    this.scoreEl = h('div', { class: 'scores', 'aria-live': 'off' });
    this.note = h('div', { class: 'stageNote' });
    this.count = h('div', { class: 'count', 'aria-live': 'assertive' });
    this.playBtn = h('button', { class: 'ib', type: 'button', onclick: () => this.toggle() }, icon('pause'));
    this.el = h('section', { class: 'stage' + (this.parts.length > 1 ? ' duet' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Karaoke stage: {name}', { name: this.title }), tabIndex: -1 },
      h('header', {}, iconBtn('down', t('Leave the stage'), () => this.close()), h('div', { class: 'grow' }, h('b', { class: 'cut' }, this.title), h('small', { class: 'cut' }, [this.artist, this.singers.filter(Boolean).join(' & ')].filter(Boolean).join(' · '))), this.scoreEl, iconBtn('settings', t('Stage options'), () => this.options())),
      this.chart ? this.canvas : h('div', { class: 'grow' }), this.words, this.note, this.count,
      h('footer', {}, iconBtn('undo', t('Start again'), () => this.restart()), this.playBtn, h('div', { class: 'line' }, h('i')), h('span', { class: 'clock' }, '0:00')));
    document.body.append(this.el);
    $('#shell').inert = true; $('#player').inert = true;
    if (this.from && !this.still) this.el.animate([{ clipPath: `inset(${this.from.top}px ${innerWidth - this.from.right}px ${innerHeight - this.from.bottom}px ${this.from.left}px round 20px)` }, { clipPath: 'inset(0 round 0)' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
    native.tell('stage', { on: true });
    screen.orientation?.lock?.('landscape').catch(() => {});
    navigator.wakeLock?.request('screen').then((w) => { if (this.closed) w.release(); else this.wake = w; }).catch(() => {});
    this.keys = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if ($('#dialog').open) return; this.close(); } else if (e.key === ' ' && e.target === this.el) { e.preventDefault(); this.toggle(); } };
    this.el.addEventListener('keydown', this.keys);
    this.resize = new ResizeObserver(() => this.size()); this.resize.observe(this.canvas);
    this.el.focus();
  }
  get still() { return state.prefs.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches; }

  async begin() {
    this.paint(Math.max(0, this.position || 0));
    if (this.scored) await this.openMics();
    if (this.closed) return;
    if (!this.chart) this.note.textContent = t('Lyrics only. Add an UltraStar chart for this song to get notes and scoring.');
    else if (!this.backing && !this.note.textContent) this.note.textContent = t('This plays the original recording. Add an instrumental file to sing without the lead voice.');
    this.routeAudio();
    await new Promise((r) => { if (this.audio.readyState >= 1) r(); else { this.audio.onloadedmetadata = r; this.audio.onerror = () => { this.note.textContent = t('This device cannot play the song file.'); r(); }; } });
    if (this.closed) return;
    if (this.position) this.audio.currentTime = Math.min(this.position, this.audio.duration || this.position);
    this.audio.onended = () => this.finish();
    await this.countIn();
  }

  async openMics() {
    const ids = [state.prefs.mic1 || '', ...(this.parts.length > 1 && state.prefs.mic2 ? [state.prefs.mic2] : [])];
    for (const [i, id] of ids.entries()) {
      const mic = new Mic(); this.mics[i] = mic;
      try { await mic.start(id); } catch (err) {
        this.mics[i] = null; if (this.closed) return;
        if (i === 0) { this.scored = false; this.note.textContent = err.name === 'NotAllowedError' ? t('Microphone access is off, so this is lyrics-only practice. You can allow it in your device settings.') : t('No microphone was found, so this is lyrics-only practice.'); }
        continue;
      }
      if (this.closed) { mic.stop(); return; }
      this.scorers[i] = new Scorer(this.parts[i], { perBeat: this.chart.perBeat, level: this.level }); this.traces[i] = [];
    }
    if (this.scored && state.prefs.record && this.mics[0]) this.recording = this.mics[0].record();
    if (this.parts.length > 1 && this.scored && !this.scorers[1]) this.note.textContent = t('One microphone: the first singer is scored. Choose a second one in Stage options.');
    this.showScores();
  }

  /** Optional centre-channel reduction for stereo recordings. It lowers many lead vocals; it is not true separation. */
  routeAudio() {
    if (this.backing || !state.prefs.vocalReduce || this.graph) return;
    const ctx = this.graph = new AudioContext(), src = ctx.createMediaElementSource(this.audio), split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(2), inv = ctx.createGain(), low = ctx.createBiquadFilter();
    inv.gain.value = -1; low.type = 'lowpass'; low.frequency.value = 140;   // keep the bass, which is also in the centre
    src.connect(split); split.connect(merge, 0, 0); split.connect(merge, 0, 1); split.connect(inv, 1); inv.connect(merge, 0, 0); inv.connect(merge, 0, 1); merge.connect(ctx.destination);
    src.connect(low); low.connect(ctx.destination); ctx.resume();
  }

  async countIn() {
    const run = this.run = {};
    for (let n = 3; n > 0; n--) { this.count.textContent = n; this.count.classList.remove('pop'); void this.count.offsetWidth; this.count.classList.add('pop'); await new Promise((r) => setTimeout(r, 650)); if (run !== this.run || this.closed) return; }
    this.count.textContent = '';
    try { await this.audio.play(); } catch { this.note.textContent = t('Tap play to start.'); }
    this.showPlay(); this.last = performance.now(); this.loop();
  }

  /** Smooth song time: the element's clock, advanced between its coarse updates. */
  now() {
    const raw = this.audio.currentTime, at = performance.now();
    if (raw !== this.rawTime) { this.rawTime = raw; this.rawAt = at; }
    const lag = this.graph?.outputLatency || 0;
    return this.audio.paused ? raw : raw + Math.min(0.25, (at - this.rawAt) / 1000) - lag;
  }

  loop() {
    cancelAnimationFrame(this.frame);
    const step = () => { if (this.closed) return; const time = this.now(); if (!this.audio.paused) this.listen(time); this.paint(time); if (!this.audio.paused) this.frame = requestAnimationFrame(step); };
    this.frame = requestAnimationFrame(step);
  }

  listen(time) {
    const delay = state.prefs.micDelay / 1000;
    this.mics.forEach((mic, i) => {
      const s = this.scorers[i]; if (!mic || !s) return;
      const voice = mic.read(), at = time - delay - mic.age;
      this.voices[i] = voice; this.traces[i].push({ at, midi: voice?.midi ?? null });
      if (this.traces[i].length > 900) this.traces[i].splice(0, 300);
      if (s.update(at, voice).length) this.showScores();
    });
  }
  showScores() { fill(this.scoreEl, this.scorers.map((s, i) => s && h('span', { class: 's' + i }, this.parts.length > 1 ? h('small', {}, this.singers[i] || t('Singer {n}', { n: i + 1 })) : null, h('b', {}, num(s.score))))); }

  paint(time) {
    this.parts.forEach((part, i) => {
      let at = part.lines.findIndex((l, n) => time < (part.lines[n + 1]?.start ?? Infinity) - 0.6);
      if (at < 0) at = part.lines.length - 1;
      if (at === 0 && time < part.lines[0]?.start - 6) at = 0;
      const line = part.lines[at], [cur, nxt] = [$('.cur', this.words[i]), $('.nxt', this.words[i])];
      if (this.line[i] !== at) {
        this.line[i] = at;
        const pieces = line?.notes.length ? line.notes.map((n) => ({ start: n.start, end: n.end, text: n.text === '~' ? '' : n.text, gold: n.type.startsWith('golden') })) : line?.words?.length ? line.words.map((w, n) => ({ ...w, end: line.words[n + 1]?.start ?? line.end })) : line ? [{ start: line.start, end: Math.min(line.end, line.start + Math.max(1.5, line.text.length * 0.09)), text: line.text }] : [];
        fill(cur, pieces.map((p) => { const s = h('span', { class: p.gold ? 'gold' : '' }, p.text); s.t = p; return s; }));
        nxt.textContent = part.lines[at + 1]?.text || '';
      }
      for (const s of cur.children) s.style.setProperty('--f', Math.max(0, Math.min(1, (time - s.t.start) / Math.max(0.05, s.t.end - s.t.start))));
    });
    const d = this.audio.duration || 0; $('.line i', this.el).style.transform = `scaleX(${d ? Math.min(1, time / d) : 0})`; $('.clock', this.el).textContent = clock(Math.max(0, time));
    if (this.chart) this.draw(time);
  }

  size() { const r = this.canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2); this.w = r.width; this.h = r.height; this.canvas.width = r.width * k; this.canvas.height = r.height * k; this.g = this.canvas.getContext('2d'); this.g.setTransform(k, 0, 0, k, 0, 0); if (this.audio.paused) this.paint(this.now()); }

  draw(time) {
    const g = this.g; if (!g || !this.w) return;
    g.clearRect(0, 0, this.w, this.h);
    const lanes = this.parts.length, laneH = this.h / lanes, span = 5, playhead = this.w * 0.24, x = (s) => playhead + (s - time) * (this.w / span);
    this.parts.forEach((part, i) => {
      const top = i * laneH, seen = part.lines.flatMap((l) => (l.end > time - 2.5 && l.start < time + span ? l.notes : []));
      const range = this.range?.[i] || part.lines.flatMap((l) => l.notes).reduce((r, n) => [Math.min(r[0], n.pitch), Math.max(r[1], n.pitch)], [99, -99]);
      (this.range ??= [])[i] = range;
      const lo = range[0] - 3, unit = laneH / (range[1] - range[0] + 6), y = (p) => top + laneH - (p - lo) * unit, bar = Math.min(22, Math.max(9, unit * 1.1));
      g.strokeStyle = 'rgba(246,247,250,.10)'; g.lineWidth = 1;
      for (let p = Math.ceil(lo / 2) * 2; p < range[1] + 3; p += 2) { g.beginPath(); g.moveTo(0, y(p)); g.lineTo(this.w, y(p)); g.stroke(); }
      const colours = [['#65E1BF', '#2C5F55'], ['#FFB27A', '#6B4630']][i % 2], hit = new Map();
      this.scorers[i]?.beats.forEach((b) => { if (b.hit) hit.set(b.note, (hit.get(b.note) || 0) + 1); });
      for (const n of seen) {
        const a = x(n.start), w = Math.max(5, x(n.end) - a - 2), gold = n.type.startsWith('golden');
        g.fillStyle = n.type === 'freestyle' ? 'rgba(246,247,250,.18)' : gold ? '#8A6B1F' : colours[1];
        g.beginPath(); g.roundRect(a, y(n.pitch) - bar / 2, w, bar, bar / 2); g.fill();
        const got = this.scorers[i] ? (hit.get(n) || 0) / n.length : time > n.end ? 1 : 0;
        if (got) { g.fillStyle = gold ? '#FFD566' : colours[0]; g.beginPath(); g.roundRect(a, y(n.pitch) - bar / 2, w * got, bar, bar / 2); g.fill(); }
      }
      g.strokeStyle = 'rgba(246,247,250,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(playhead, top + 8); g.lineTo(playhead, top + laneH - 8); g.stroke();
      // Voice trace, moved to the octave nearest the melody because scoring ignores octaves.
      g.strokeStyle = '#F6F7FA'; g.lineWidth = 3; g.lineCap = 'round'; let pen = false; g.beginPath();
      for (const p of this.traces[i] || []) {
        if (p.midi === null || p.at < time - 2) { pen = false; continue; }
        const near = seen.reduce((b, n) => (Math.abs(n.start - p.at) < Math.abs(b.start - p.at) ? n : b), seen[0] || { pitch: (range[0] + range[1]) / 2, start: 0 }).pitch;
        let v = p.midi - 60; while (v - near > 6) v -= 12; while (near - v > 6) v += 12;
        if (pen) g.lineTo(x(p.at), y(v)); else g.moveTo(x(p.at), y(v)); pen = true;
      }
      g.stroke();
    });
  }

  toggle() { haptic(); if (this.audio.paused) this.audio.play().then(() => { this.showPlay(); this.loop(); }).catch(() => {}); else { this.run = null; this.audio.pause(); this.showPlay(); } }
  showPlay() { const p = this.audio.paused; fill(this.playBtn, icon(p ? 'play' : 'pause', p ? 'solid' : '')); this.playBtn.setAttribute('aria-label', p ? t('Play') : t('Pause')); }

  restart() {
    this.run = null; this.audio.pause(); this.audio.currentTime = 0; this.position = 0; this.rawTime = -1;
    this.scorers = this.scorers.map((s, i) => s && new Scorer(this.parts[i], { perBeat: this.chart.perBeat, level: this.level })); this.traces = this.traces.map(() => []); this.line = this.parts.map(() => -2);
    $('.result', this.el)?.remove(); this.showScores(); this.paint(0); this.countIn();
  }

  async options() {
    this.audio.pause(); this.showPlay();
    const mics = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) || []).filter((d) => d.kind === 'audioinput' && d.deviceId);
    const micPick = (key, label) => h('label', { class: 'field' }, h('span', {}, label), h('select', { onchange: (e) => { setPref(key, e.target.value); toast(t('Used from the next song')); } }, h('option', { value: '' }, key === 'mic2' ? t('None') : t('Default')), mics.map((m, i) => h('option', { value: m.deviceId, selected: state.prefs[key] === m.deviceId }, m.label || t('Microphone {n}', { n: i + 1 })))));
    dialog(t('Stage options'), [
      this.chart ? toggle(t('Scoring'), t('Turn off to sing without points or a microphone.'), state.prefs.scoring, (v) => { setPref('scoring', v); toast(t('Used from the next song')); }) : null,
      this.scorers.length ? h('label', { class: 'field' }, h('span', {}, t('Difficulty')), h('select', { onchange: (e) => { this.level = e.target.value; this.restart(); } }, Object.keys(TOLERANCE).map((k) => h('option', { value: k, selected: k === this.level }, { easy: t('Easy'), normal: t('Normal'), hard: t('Hard') }[k])))) : null,
      h('label', { class: 'field' }, h('span', {}, t('Voice delay: {n} ms', { n: state.prefs.micDelay })), h('input', { type: 'range', min: -100, max: 500, step: 10, value: state.prefs.micDelay, oninput: (e) => { setPref('micDelay', +e.target.value); e.target.previousElementSibling.textContent = t('Voice delay: {n} ms', { n: e.target.value }); } })),
      mics.length > 1 ? [micPick('mic1', t('Microphone')), this.parts.length > 1 ? micPick('mic2', t('Second microphone')) : null] : null,
      this.backing ? null : toggle(t('Reduce lead vocal'), t('A simple stereo effect. Results vary by recording.'), state.prefs.vocalReduce, (v) => { setPref('vocalReduce', v); if (v) this.routeAudio(); else toast(t('Used from the next song')); }),
      toggle(t('Record my voice'), t('Off by default. Recordings stay on this device.'), state.prefs.record, (v) => { setPref('record', v); toast(t('Used from the next song')); }),
      btn(t('How scoring works'), () => explainScore(this.level)),
    ]);
  }

  async finish() {
    this.showPlay(); const sums = this.scorers.map((s) => s?.summary()), blob = this.recording ? await this.mics[0]?.endRecording() : null;
    this.mics.forEach((m) => m?.stop());
    if (blob?.size) await db.put('recordings', { id: uid(), title: this.title, at: Date.now(), blob }).then(() => toast(t('Recording saved on this device'))).catch(() => toast(t('Storage is full')));
    const scored = sums.filter(Boolean);
    if (scored.length) { sums.forEach((s, i) => { if (s) state.scores.unshift({ song: this.id, title: this.title, singer: this.singers[i] || '', score: s.score, at: Date.now() }); }); state.scores.splice(1000); save('scores'); }
    this.done = true;
    this.el.append(h('div', { class: 'result' }, scored.length ? sums.map((s, i) => s && h('div', {}, this.singers[i] ? h('small', {}, this.singers[i]) : null, h('strong', {}, num(s.score)), h('span', {}, t('of {n}', { n: num(s.max) })), h('p', {}, t('{hits} of {beats} beats in tune', { hits: num(s.hits), beats: num(s.beats) }) + (s.golden ? ' · ' + t('{a} of {b} golden', { a: s.goldenHit, b: s.golden }) : '')))) : h('div', {}, h('strong', { class: 'word' }, t('Well sung')), h('p', {}, t('This was an unscored practice.'))),
      h('div', { class: 'row center' }, btn(t('Sing again'), () => { this.el.querySelector('.result').remove(); const o = { ...this.source }; this.close(true); openStage({ ...o, position: 0, from: null }); }), btn(this.nextLabel || t('Done'), () => this.close(), { kind: 'primary' }))));
    $('.result .primary', this.el).focus();
  }

  close(quiet) {
    if (this.closed) return; this.closed = true; this.run = null;
    cancelAnimationFrame(this.frame); this.mics.forEach((m) => m?.stop());
    this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); URL.revokeObjectURL(this.url); this.graph?.close();
    this.resize.disconnect(); this.wake?.release().catch(() => {}); native.tell('stage', { on: false }); try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
    $('#shell').inert = document.getElementById('player').classList.contains('full'); $('#player').inert = false;
    if (current === this) current = null;
    this.el.remove();
    if (!quiet) this.onclose?.({ finished: !!this.done });
  }
}

export const explainScore = (level = 'normal') => dialog(t('How scoring works'), h('div', { class: 'stack' }, h('p', {}, t('The song’s chart lists every note. PulseTV listens at the middle of each beat and compares your pitch with the written note.')),
  h('ul', {}, h('li', {}, t('Up to 9,000 points for beats in tune. Golden notes count double.')), h('li', {}, t('Up to 1,000 points for complete lines.')), h('li', {}, t('Any octave counts. The allowed error is {n} semitones.', { n: TOLERANCE[level] })), h('li', {}, t('Silence earns nothing. Free-style notes are never scored.')))));
void menu;
