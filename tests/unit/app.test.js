import test from 'node:test';
import assert from 'node:assert/strict';
import { strings } from '../../scripts/strings.mjs';
import { ms } from '../../app/src/core/ms.js';
import { surprise, whyNothing } from '../../app/src/core/surprise.js';
import { buildMixes } from '../../app/src/core/mixes.js';
import { isFinished } from '../../app/src/core/history.js';
import { state } from '../../app/src/core/state.js';
import { allow, fetchText, contacted } from '../../app/src/core/net.js';
import { readBackup, createBackup } from '../../app/src/core/backup.js';
import * as db from '../../app/src/core/db.js';
import { migrateV3 } from '../../app/src/core/migrate.js';
import { Party, LIFETIME } from '../../app/src/karaoke/party.js';
import { connectServer, serverTracks, serverStream } from '../../app/src/providers/servers.js';
import { hashId, titleKey } from '../../app/src/core/util.js';
import { directoryRows, malaysia } from '../../app/src/providers/catalogue.js';

test('Every interface string has a Malay translation with the same placeholders', async () => {
  const list = (await strings()).filter((s) => !s.startsWith('Unknown state')), holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  assert.ok(list.length > 500);
  assert.deepEqual(list.filter((s) => !ms[s]), []);
  assert.deepEqual(list.filter((s) => holes(s) !== holes(ms[s])), []);
});

const know = (over = {}) => ({ seen: new Set(), hidden: new Set(), plays: new Map(), favourites: new Set(), genres: new Map(), country: 'MY', failed: new Set(), ...over });
test('Surprise me: respects mode, time, hidden and failed items, and never repeats', () => {
  const pools = { live: [{ id: 'l1', country: 'MY' }, { id: 'l2' }], music: [{ id: 'm1', duration: 200 }], movies: [{ id: 'f1', duration: 1200 }, { id: 'f2', duration: 6000 }, { id: 'f3', duration: 0 }], karaoke: [] };
  for (let i = 0; i < 40; i++) {
    assert.equal(surprise(pools, { mode: 'movies', limit: 30 }, know()).item.id, 'f1');
    assert.equal(surprise(pools, { mode: 'live', limit: 0 }, know({ failed: new Set(['l1']) })).item.id, 'l2');
  }
  const k = know(), got = []; for (let p; (p = surprise(pools, { mode: 'any', limit: 0 }, k)); ) { got.push(p.item.id); k.seen.add(p.item.id); assert.ok(p.reason[0]); }
  assert.deepEqual(got.sort(), ['f1', 'f2', 'f3', 'l1', 'l2', 'm1']);
  assert.equal(whyNothing(pools, { mode: 'any', limit: 0 }, k), 'seen');
  assert.equal(whyNothing(pools, { mode: 'karaoke', limit: 0 }, know()), 'none');
  assert.equal(whyNothing(pools, { mode: 'movies', limit: 5 }, know()), 'time');
});
test('Mixes use local plays only', () => {
  const t = Array.from({ length: 6 }, (_, i) => ({ id: 't' + i, artist: 'A', added: 1 })), now = 100 * 864e5;
  const m = buildMixes(t, [0, 1, 2].map((i) => ({ id: 't' + i, count: 5 - i, at: 1 })), [{ id: 't2' }], { now });
  assert.deepEqual(m.find((x) => x.id === 'top').items.map((x) => x.id), ['t2', 't0', 't1']);
  assert.ok(m.some((x) => x.id === 'rediscover') && m.some((x) => x.id === 'fresh'));
});
test('Finished means the last minute, scaled for short videos', () => {
  assert.ok(isFinished(5950, 6000)); assert.ok(!isFinished(5800, 6000)); assert.ok(!isFinished(50, 60)); assert.ok(isFinished(58, 60));
});
test('Local-only mode refuses every remote address before any request', async () => {
  state.prefs.localOnly = true; const real = globalThis.fetch; let calls = 0; globalThis.fetch = () => { calls++; };
  try { await assert.rejects(fetchText('https://a.example/'), { code: 'local-only' }); assert.throws(() => allow('http://192.168.1.2/', { lan: true })); assert.equal(allow('blob:x'), 'blob:x'); assert.equal(calls, 0); assert.equal(contacted.size, 0); } finally { state.prefs.localOnly = false; globalThis.fetch = real; }
});
test('Downloads stop at the size limit', async () => {
  const real = globalThis.fetch; globalThis.fetch = async () => new Response('x'.repeat(5000));
  try { await assert.rejects(fetchText('https://a.example/', { maxBytes: 1000 }), { code: 'size' }); assert.equal((await fetchText('https://a.example/', { maxBytes: 6000 })).length, 5000); } finally { globalThis.fetch = real; }
});

test('Upgrade from 3.0: favourites, files, playlists, history and settings', async () => {
  await db.openDb({ open() { throw Error('none'); } });
  const saved = { prefs: { name: 'Mina', theme: 'daylight', history: true, posterArt: false }, fav: ['tv1', 'uabc', 'gone'], custom: [{ id: 'uabc', name: 'Mine', url: 'https://x.example/a.m3u8', group: 'News' }], collections: [{ id: 'p1', name: 'Road', ids: ['local-1'] }], recent: ['tv1'], positions: { uabc: { current: 40, duration: 100, at: 5 } }, watchlist: [] };
  const file = new File(['x'], 'A - B.mp3');
  const idb = { open: () => { const req = {}; const tx = { objectStore: () => ({ getAll: () => { const r = {}; queueMicrotask(() => { r.result = [{ id: 'local-1', media: 'Music', name: 'B', artist: 'A', added: 3, file }]; r.onsuccess(); }); return r; } }) }; queueMicrotask(() => { req.result = { objectStoreNames: { contains: () => true }, transaction: () => tx, close() {} }; req.onsuccess(); }); return req; } };
  const storage = { getItem: (k) => (saved[k.slice(4)] ? JSON.stringify(saved[k.slice(4)]) : null) };
  const r = await migrateV3({ storage, idb, findItem: (id) => malaysia.find((c) => c.id === id) });
  assert.deepEqual([r.favourites, r.channels, r.files, r.playlists, r.history, r.missing], [2, 1, 1, 1, 1, 1]);
  assert.deepEqual(state.favourites.map((f) => f.title), ['TV1', 'Mine']);
  assert.equal((await db.get('media', 'local-1')).artist, 'A');
  assert.equal((await db.get('progress', 'uabc')).pos, 40);
  assert.deepEqual([state.prefs.name, state.prefs.theme, state.prefs.externalArt, state.prefs.providers.channels], ['Mina', 'light', false, true]);
  assert.equal(await migrateV3({ storage, idb, findItem() {} }), null, 'runs once');
});
test('3.0 channel IDs are unchanged', () => {
  const [c] = directoryRows([['A.my@SD', 'A (720p)', ['News'], 'https://x.example/a.m3u8']]);
  assert.equal(c.id, 'd' + hashId('A.my@SD'));
});

test('Backup round trip leaves out files, tokens and unsafe fields', async () => {
  state.favourites = [{ id: 'a', kind: 'tv', title: 'A', url: 'https://x.example/', genres: [] }];
  const text = await createBackup();
  assert.ok(!/"blob"|server:|password/i.test(text));
  assert.equal(readBackup(text).state.favourites[0].title, 'A');
  const evil = JSON.parse(text); evil.state.favourites = [{ id: 'x', kind: 'tv', title: '<img onerror=1>', url: 'javascript:alert(1)', art: 'file:///etc/passwd', __proto__: { y: 1 } }, 5, null]; evil.state.prefs = { theme: 9, localOnly: 'yes' };
  const r = readBackup(JSON.stringify(evil));
  assert.deepEqual(r.state.favourites, [{ id: 'x', kind: 'tv', title: '<img onerror=1>', provider: '', genres: [] }]);
  assert.deepEqual(Object.keys(r.state.prefs), ['providers']);
  assert.throws(() => readBackup('{}'), /not a PulseTV/); assert.throws(() => readBackup('{"format":"pulsetv-backup","version":99}'), /newer/);
});

test('Party: pairing code, host approval, limits and expiry', () => {
  let now = 0, decide; const queue = [], p = new Party({ token: 'abc', now: () => now, songs: () => [{ id: 's' }], queue: () => queue, add: (id, singer) => id === 's' && !!queue.push({ singer }), ask: (g, fn) => { decide = fn; } });
  const call = (path, body, over = {}) => p.handle({ path, method: body ? 'POST' : 'GET', token: 'abc', guest: 'guest1234567', body, ...over });
  assert.equal(call('/api/state', null, { token: 'no' }).status, 401); assert.equal(call('/api/state').status, 403);
  assert.equal(call('/api/join', { name: ' Mei ' }).data.state, 'waiting'); assert.equal(call('/api/add', { song: 's' }).status, 403); assert.equal(call('/api/state').data.songs, undefined);
  decide(true); assert.equal(call('/api/state').data.songs.length, 1);
  for (let i = 0; i < 5; i++) assert.equal(call('/api/add', { song: 's' }).status, 200);
  assert.equal(queue[0].singer, 'Mei'); assert.equal(call('/api/add', { song: 's' }).status, 429);
  now = LIFETIME + 1; assert.equal(call('/api/state').status, 410);
});

test('Subsonic and Jellyfin sign-in keep no password', async () => {
  const real = globalThis.fetch, seen = []; globalThis.fetch = async (u, o) => { seen.push([u, o?.body]); const url = new URL(u);
    if (url.pathname.includes('ping')) return Response.json({ 'subsonic-response': { status: 'ok' } });
    if (url.pathname.includes('search3')) return Response.json({ 'subsonic-response': { status: 'ok', searchResult3: { song: [{ id: '7', title: 'T', artist: 'A', duration: 60 }] } } });
    if (url.pathname.endsWith('AuthenticateByName')) return Response.json({ AccessToken: 'tok', User: { Id: 'u1' } });
    return Response.json({ Items: [{ Id: 'j', Name: 'J', RunTimeTicks: 6e8 }], TotalRecordCount: 1 }); };
  try {
    const s = await connectServer({ type: 'subsonic', url: 'music.example.com/', user: 'me', password: 'hunter2' });
    assert.ok(!JSON.stringify(s).includes('hunter2') && !seen.some(([u]) => u.includes('hunter2')));
    assert.equal((await serverTracks(s))[0].duration, 60); assert.match(await serverStream(s, '7'), /^https:\/\/music\.example\.com\/rest\/stream\.view\?.*id=7/);
    const j = await connectServer({ type: 'jellyfin', url: 'http://192.168.1.9:8096', user: 'me', password: 'hunter2' });
    assert.ok(!JSON.stringify(j).includes('hunter2') && !JSON.stringify(j).includes('tok')); assert.equal((await serverTracks(j))[0].duration, 60);
    await assert.rejects(connectServer({ type: 'jellyfin', url: 'http://public.example.com', user: 'a', password: 'b' }), /https/);
  } finally { globalThis.fetch = real; }
});
test('Title matching ignores case, accents and tags', () => assert.equal(titleKey('Café (Official) HD'), titleKey('cafe')));
