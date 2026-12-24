// One coordinator owns every sound the app makes.
// - Each mode keeps its own queue and position.
// - A request number guards all async work, so a slow old channel can never start late.
// - Two media elements alternate so the next track can be ready before the current one ends.
import { Queue } from './queue.js';
import { Recovery, explain } from './recovery.js';

const LIVE = new Set(['tv', 'radio']);
export const modeOf = (item) => ({ tv: 'live', radio: 'radio', track: 'music', film: 'movies', video: 'movies', song: 'karaoke' }[item.kind] || 'music');

export class Coordinator {
  /**
   * @param {object} deps
   * @param {() => HTMLMediaElement} deps.createMedia
   * @param {(item) => Promise<{url, hls?, alternates?, revoke?, captions?, qualities?}>} deps.resolve
   * @param {() => any} deps.hls returns the hls.js constructor
   * @param {(type, detail?) => void} deps.notify
   */
  constructor({ createMedia, resolve, hls, notify, online = () => true, now = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id), connectMs = 15000, stallMs = 20000 }) {
    Object.assign(this, { resolve, hls, notify, online, now, setTimer, clearTimer, connectMs, stallMs });
    this.media = [createMedia(), createMedia()];
    this.active = 0;
    this.request = 0;
    this.queues = {};
    this.item = null; this.mode = null; this.status = 'idle'; this.error = null; this.source = null;
    this.recovery = new Recovery();
    this.engines = [null, null];
    this.sources = [null, null];
    this.ready = null;         // { item, promise } for the preloaded track
    this.muted = false; this.volume = 1; this.rate = 1;
    this.guest = null;         // a feature that has borrowed the speakers, such as the karaoke stage
    this.media.forEach((el, i) => this.listen(el, i));
  }

  get el() { return this.media[this.active]; }
  get queue() { return this.queues[this.mode]; }
  get live() { return !!this.item && LIVE.has(this.item.kind); }
  get position() { return this.el.currentTime || 0; }
  get duration() { return Number.isFinite(this.el.duration) ? this.el.duration : this.item?.duration || 0; }

  set(status, error = null) {
    if (this.status === status && this.error === error) return;
    this.status = status; this.error = error;
    this.notify('status');
  }

  listen(el, i) {
    const mine = (fn) => (e) => { if (i === this.active && this.item) fn(e); };
    el.addEventListener('playing', mine(() => { this.played = true; this.recovery.playing(this.now()); this.clearTimer(this.watch); this.set('playing'); }));
    el.addEventListener('pause', mine(() => { if (!el.ended && this.status === 'playing') this.set('paused'); }));
    el.addEventListener('waiting', mine(() => { if (!el.paused || this.status === 'loading') { if (this.played) this.set('buffering'); this.arm(this.played ? this.stallMs : this.connectMs); } }));
    el.addEventListener('timeupdate', mine(() => {
      if (this.status === 'buffering' && !el.paused) this.set('playing');
      if (!el.paused) this.clearTimer(this.watch);
      this.notify('time'); this.preloadNext();
    }));
    el.addEventListener('loadedmetadata', mine(() => this.notify('metadata')));
    el.addEventListener('ended', mine(() => this.finished()));
    el.addEventListener('error', mine(() => { if (el.error && el.getAttribute('src')) this.problem({ type: el.error.code === 2 ? 'network' : 'media' }); }));
  }

  arm(ms) {
    this.clearTimer(this.watch);
    const id = this.request;
    this.watch = this.setTimer(() => { if (id === this.request) this.problem({ type: 'timeout' }); }, ms);
  }

  /** Starts an item. Earlier requests become stale immediately. */
  async play(item, { queue, index, position = 0, autoplay = true, mode = modeOf(item) } = {}) {
    const id = ++this.request;
    this.endGuest();
    if (this.item) this.notify('leaving');
    this.halt();
    this.mode = mode;
    const q = (this.queues[mode] ??= new Queue());
    q.wrap = LIVE.has(item.kind);
    if (queue) q.set(queue, index ?? Math.max(0, queue.findIndex((x) => x.id === item.id)));
    else if (q.current?.id !== item.id) {
      const at = q.items.findIndex((x) => x.id === item.id);
      if (at >= 0) q.index = at; else q.set([item], 0);
    }
    this.item = item; this.played = false; this.error = null; this.alternates = []; this.recovery.reset();
    this.wantPosition = position; this.wantPlay = autoplay;
    this.status = 'loading'; this.notify('item'); this.notify('status');
    if (await this.useReady(item, id)) return id;
    let source;
    try { source = await this.resolve(item); } catch (err) {
      if (id === this.request) this.fail(explain({ online: this.online(), code: err.code, status: err.status }));
      return id;
    }
    if (id !== this.request) { source.revoke?.(); return id; }
    this.alternates = (source.alternates || []).slice();
    this.load(source, id);
    return id;
  }

  async useReady(item, id) {
    const ready = this.ready; this.ready = null;
    if (!ready) return false;
    if (ready.item.id !== item.id || this.wantPosition) { this.release(1 - this.active); return false; }
    const source = await ready.promise;
    if (id !== this.request || !source) return id !== this.request;
    this.active = 1 - this.active; this.source = source;
    this.notify('element');
    this.apply(this.el);
    if (this.wantPlay) this.start(id);
    return true;
  }

  apply(el) { el.muted = this.muted; try { el.volume = this.volume; } catch { /* iOS */ } el.playbackRate = this.live ? 1 : this.rate; }

  load(source, id, i = this.active) {
    const el = this.media[i];
    // Reloading the same local file must not revoke its address.
    if (this.sources[i]?.url === source.url) this.sources[i] = { ...this.sources[i], revoke: undefined };
    this.release(i);
    this.sources[i] = source; this.source = source;
    this.apply(el);
    this.arm(this.connectMs);
    const seek = this.wantPosition;
    const begin = () => {
      if (id !== this.request) return;
      if (seek > 0 && Math.abs(el.currentTime - seek) > 0.5) el.currentTime = seek;
      if (this.wantPlay) this.start(id); else { this.clearTimer(this.watch); this.set('paused'); }
    };
    const Hls = source.hls ? this.hls() : null;
    if (Hls?.isSupported()) {
      const engine = this.engines[i] = new Hls({ enableWorker: false, maxBufferLength: 30, backBufferLength: 30, startPosition: seek || -1 });
      let healed = false;
      engine.on(Hls.Events.ERROR, (_, d) => {
        if (id !== this.request || this.engines[i] !== engine || !d.fatal) return;
        if (d.type === 'mediaError' && !healed) { healed = true; engine.recoverMediaError(); return; }
        this.problem({ type: d.type === 'mediaError' ? 'media' : 'network', status: d.response?.code });
      });
      engine.on(Hls.Events.MANIFEST_PARSED, begin);
      engine.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => this.notify('tracks'));
      engine.loadSource(source.url); engine.attachMedia(el);
    } else {
      const once = () => { el.removeEventListener('loadedmetadata', once); begin(); };
      el.addEventListener('loadedmetadata', once);
      this.sources[i].cancel = () => el.removeEventListener('loadedmetadata', once);
      el.src = source.url; el.load();
      if (!seek && this.wantPlay) this.start(id);
    }
  }

  start(id = this.request) {
    this.wantPlay = true;
    return Promise.resolve(this.el.play()).catch((err) => {
      if (id !== this.request) return;
      if (err?.name === 'NotAllowedError') { this.clearTimer(this.watch); this.set('blocked'); }
    });
  }

  problem(cause) {
    if (!this.item || ['error', 'offline'].includes(this.status)) return;
    this.clearTimer(this.watch);
    if (!this.live && this.position > 0) this.wantPosition = this.position;
    const id = this.request;
    const step = this.recovery.next({
      online: this.online() || /^blob:/.test(this.source?.url), hadPlayed: this.played, alternates: this.alternates.length,
      fatal: [401, 403, 404, 410, 451].includes(cause.status) || cause.type === 'media', now: this.now(),
    });
    if (step.action === 'wait-online') { this.set('offline', explain({ online: false })); return; }
    if (step.action === 'retry') {
      this.set(this.played ? 'buffering' : 'loading');
      this.watch = this.setTimer(() => { if (id === this.request) this.load(this.source, id); }, step.delay);
      return;
    }
    if (step.action === 'alternate') {
      this.set('loading'); this.notify('alternate');
      this.load({ ...this.source, url: this.alternates.shift() }, id);
      return;
    }
    this.release(this.active);
    this.fail(explain(cause));
  }

  fail(error) { this.clearTimer(this.watch); this.set('error', error); this.notify('failed', this.item); }

  /** Call when the connection returns. */
  resumeOnline() { if (this.status === 'offline' && this.item) { this.recovery.reset(); this.status = 'loading'; this.notify('status'); this.load(this.source, this.request); } }

  retry() { if (this.item) return this.play(this.item, { position: this.live ? 0 : this.wantPosition || this.position }); }

  preloadNext() {
    if (this.mode !== 'music' || this.ready || !this.duration || this.duration - this.position > 12) return;
    const next = this.queue?.items[this.queue.peek(1, true)];
    if (!next || next.id === this.item.id) return;
    const i = 1 - this.active, id = this.request;
    const ready = this.ready = { item: next };
    ready.promise = this.resolve(next).then((source) => {
      if (this.ready !== ready || id !== this.request) { source.revoke?.(); return null; }
      if (source.hls) { source.revoke?.(); return null; }
      this.release(i); this.sources[i] = source;
      const el = this.media[i]; el.preload = 'auto'; el.src = source.url; el.load();
      return source;
    }).catch(() => null);
  }

  finished() {
    this.notify('finished', this.item);
    if (this.stopAfter) { this.stopAfter = false; this.set('ended'); return; }
    if (this.live) { this.problem({ type: 'network' }); return; }
    const i = this.queue.peek(1, true);
    if (i < 0) { this.set('ended'); return; }
    this.queue.index = i;
    this.play(this.queue.current);
  }

  step(by) {
    if (!this.queue) return;
    if (by < 0 && !this.live && this.position > 4) { this.seek(0); return; }
    const i = this.queue.peek(by);
    if (i < 0) return;
    this.queue.index = i;
    return this.play(this.queue.current);
  }

  jump(i) { if (this.queue?.items[i]) { this.queue.index = i; return this.play(this.queue.current); } }

  toggle() {
    if (!this.item) return;
    if (this.guest) { this.endGuest(); return this.start(); }
    if (['error', 'offline'].includes(this.status)) return this.retry();
    if (this.status === 'ended') { this.seek(0); return this.start(); }
    if (this.el.paused) return this.start();
    this.pause();
  }

  pause() { this.wantPlay = false; this.clearTimer(this.watch); this.el.pause(); if (this.item && !['error', 'offline', 'ended'].includes(this.status)) this.set('paused'); }

  seek(t) { if (!this.live) { this.el.currentTime = Math.max(0, Math.min(t, this.duration || t)); this.notify('time'); } }

  setMuted(on) { this.muted = on; this.media.forEach((el) => { el.muted = on; }); this.notify('volume'); }
  setVolume(v) { this.volume = v; this.media.forEach((el) => { try { el.volume = v; } catch { /* fixed on iOS */ } }); this.notify('volume'); }
  setRate(r) { this.rate = r; this.el.playbackRate = r; this.notify('rate'); }

  /** Switches quality or feed and carries on from the same moment. */
  swap(url) {
    if (!this.item) return;
    this.wantPosition = this.live ? 0 : this.position; this.wantPlay = !this.el.paused;
    const id = ++this.request;
    this.status = 'loading'; this.notify('status');
    this.load({ ...this.source, url, revoke: undefined }, id);
  }

  /** Lends the speakers to a feature with its own audio, and remembers whether to resume. */
  claim(name, stop) {
    this.endGuest();
    const wasPlaying = !this.el.paused && !!this.item;
    this.pause();
    this.guest = { name, stop, wasPlaying };
    return () => { if (this.guest?.name === name) { const g = this.guest; this.guest = null; if (g.wasPlaying) this.start(); } };
  }
  endGuest() { const g = this.guest; this.guest = null; g?.stop(); }

  release(i) {
    this.engines[i]?.destroy(); this.engines[i] = null;
    const el = this.media[i], old = this.sources[i];
    old?.cancel?.();
    this.sources[i] = null;
    el.pause();
    if (el.getAttribute('src')) { el.removeAttribute('src'); el.load(); }
    old?.revoke?.();
  }

  halt() { this.clearTimer(this.watch); this.release(this.active); }

  stop() {
    if (this.item) this.notify('leaving');
    this.request++; this.endGuest(); this.ready = null;
    this.halt(); this.release(1 - this.active);
    this.item = null; this.source = null; this.error = null; this.status = 'idle';
    this.notify('item'); this.notify('status');
  }

  get audioTracks() { return (this.engines[this.active]?.audioTracks || []).map((t, i) => ({ index: i, name: t.name || t.lang || String(i + 1) })); }
  get audioTrack() { return this.engines[this.active]?.audioTrack ?? -1; }
  set audioTrack(i) { const e = this.engines[this.active]; if (e) e.audioTrack = i; }

  session(mode) { const q = this.queues[mode]; return q && { ...q.toJSON(), position: mode === this.mode && !this.live ? this.position : 0 }; }
  restore(mode, data) { this.queues[mode] = new Queue(data); }
}
