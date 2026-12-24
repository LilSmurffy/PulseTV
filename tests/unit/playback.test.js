import test from 'node:test';
import assert from 'node:assert/strict';
import { Coordinator } from '../../app/src/playback/coordinator.js';
import { Queue } from '../../app/src/playback/queue.js';
import { Recovery, explain } from '../../app/src/playback/recovery.js';

class FakeMedia extends EventTarget {
  constructor(log) { super(); this.log = log; this.paused = true; this.currentTime = 0; this.duration = NaN; this.attrs = {}; this.volume = 1; this.playbackRate = 1; }
  set src(v) { this.attrs.src = v; this.log.push(['src', v]); } get src() { return this.attrs.src || ''; }
  getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
  load() { this.paused = true; this.currentTime = 0; }
  play() { this.paused = false; this.log.push(['play', this.src]); return Promise.resolve(); }
  pause() { if (!this.paused) { this.paused = true; this.fire('pause'); } }
  fire(name) { this.dispatchEvent(new Event(name)); }
  ready(duration = 100) { this.duration = duration; this.fire('loadedmetadata'); this.fire('playing'); }
}
const tick = () => new Promise((r) => setImmediate(r));
function setup(over = {}) {
  const log = [], events = [], timers = [];
  let online = true;
  const c = new Coordinator({
    createMedia: () => new FakeMedia(log), hls: () => null, notify: (t, d) => events.push([t, d]), online: () => online, now: () => 0,
    resolve: async (item) => { if (item.wait) await item.wait; return { url: 'u:' + item.id, alternates: item.alternates }; },
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: (i) => { if (timers[i - 1]) timers[i - 1].fn = null; }, ...over,
  });
  return { c, log, events, timers, net: (v) => { online = v; }, run: () => { const t = timers.findLast((x) => x.fn); const f = t.fn; t.fn = null; f(); } };
}
const tv = (id, extra) => ({ id, kind: 'tv', title: id, ...extra }), track = (id, extra) => ({ id, kind: 'track', title: id, ...extra });

test('Rapid switching over 10,000 channels plays only the last choice', async () => {
  const { c, log } = setup(), list = Array.from({ length: 10000 }, (_, i) => tv('c' + i, { wait: new Promise((r) => setTimeout(r, (i * 7) % 20)) }));
  for (let i = 0; i < 60; i++) c.play(list[i * 100], { queue: list });
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(log.filter((l) => l[0] === 'play').map((l) => l[1]), ['u:c5900']);
  assert.equal(c.item.id, 'c5900');
});
test('Starting one mode stops another; queues stay separate', async () => {
  const { c } = setup(), songs = [track('a'), track('b')];
  await c.play(songs[1], { queue: songs }); c.el.ready();
  await c.play(tv('x')); c.el.ready();
  assert.equal(c.media.filter((m) => !m.paused).length, 1);
  assert.equal(c.queues.music.current.id, 'b');
  assert.equal(c.mode, 'live');
});
test('Next track is preloaded, then swapped in without reloading', async () => {
  const { c, log } = setup(), songs = [track('a'), track('b')];
  await c.play(songs[0], { queue: songs }); const first = c.el; first.ready(100);
  first.currentTime = 95; first.fire('timeupdate'); await tick();
  first.fire('ended'); await tick();
  assert.equal(c.item.id, 'b'); assert.notEqual(c.el, first);
  assert.equal(log.filter((l) => l[0] === 'src' && l[1] === 'u:b').length, 1);
  assert.equal(c.media.filter((m) => !m.paused).length, 1);
});
test('Stall: retries, then an alternate feed, then an honest error', async () => {
  const { c, run, log } = setup();
  await c.play(tv('x', { alternates: ['u:alt'] }));
  run(); assert.equal(c.status, 'loading');           // connection timeout → one retry
  run(); run();                                        // retry starts, then times out → alternate
  assert.ok(log.some((l) => l[1] === 'u:alt'));
  run(); run(); run();
  assert.equal(c.status, 'error'); assert.equal(c.error.code, 'timeout');
});
test('Offline waits, then continues by itself', async () => {
  const { c, net, run } = setup();
  await c.play(tv('x')); net(false); run();
  assert.equal(c.status, 'offline'); net(true); c.resumeOnline();
  assert.equal(c.status, 'loading');
});
test('Film recovery and quality changes keep the position', async () => {
  const { c } = setup();
  await c.play({ id: 'f', kind: 'film', title: 'f' }, { position: 30 }); c.el.ready(1000);
  assert.equal(c.position, 30);
  c.el.currentTime = 400; c.swap('u:480p'); c.el.ready(1000);
  assert.equal(c.position, 400); assert.equal(c.el.src, 'u:480p');
});
test('Plain files play whether hls is false, missing or unsupported', async () => {
  for (const hls of [false, undefined, true]) { const { c } = setup({ resolve: async () => ({ url: 'u:x.webm', hls }), hls: () => ({ isSupported: () => false }) }); await c.play({ id: 'f', kind: 'film', title: 'f' }); c.el.ready(); assert.equal(c.status, 'playing'); assert.equal(c.el.src, 'u:x.webm'); }
});
test('Karaoke borrows the speakers and hands them back', async () => {
  const { c } = setup(); let stopped = 0;
  await c.play(track('a')); c.el.ready(); c.el.currentTime = 12;
  const release = c.claim('stage', () => stopped++);
  assert.equal(c.el.paused, true); release();
  assert.equal(c.el.paused, false); assert.equal(c.position, 12); assert.equal(stopped, 0);
  c.claim('stage', () => stopped++); await c.play(tv('z'));
  assert.equal(stopped, 1);
});
test('Retrying a local file does not revoke it', async () => {
  let revoked = 0; const { c, run } = setup({ resolve: async () => ({ url: 'blob:1', revoke: () => revoked++ }) });
  await c.play(track('a')); run(); run(); assert.equal(revoked, 0); c.stop(); assert.equal(revoked, 1);
});
test('Queue: shuffle can be undone, moves follow the current track', () => {
  const q = new Queue(); q.set(['a', 'b', 'c', 'd'], 2); q.setShuffle(true, () => 0.3);
  assert.equal(q.current, 'c'); assert.equal(q.index, 0); q.insertNext('n'); q.setShuffle(false);
  assert.deepEqual(q.items, ['a', 'b', 'c', 'd', 'n']); assert.equal(q.current, 'c');
  q.move(2, 0); assert.equal(q.index, 0); q.remove(0); assert.equal(q.items.length, 4);
  q.repeat = 'one'; q.index = 1; assert.equal(q.peek(1, true), 1); assert.equal(q.peek(1), 2);
});
test('Recovery: a refusal is not retried; messages name the cause', () => {
  assert.equal(new Recovery().next({ online: true, alternates: 0, fatal: true, now: 0 }).action, 'fail');
  assert.equal(explain({ status: 403 }).code, 'restricted'); assert.equal(explain({ status: 404 }).code, 'gone');
});
