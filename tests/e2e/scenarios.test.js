// Acceptance scenarios from the product brief, run against the built page in Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { APP, fx, micFile, openApp, root } from './helpers.js';

const list = (n, dead = 0) => '#EXTM3U\n' + Array.from({ length: n }, (_, i) => `#EXTINF:-1 tvg-id="Ch${i}.my" group-title="Group ${i % 12}",Channel ${i}\nhttps://tv.test/${i < dead ? 'dead' : i % 2 ? 'b' : 'a'}/index.m3u8?n=${i}`).join('\n');

test('First launch: three actions, no sound, no network', async () => {
  const a = await openApp();
  assert.equal(await a.page.locator('.welcome button').count(), 3);
  for (const tab of ['live', 'music', 'movies', 'karaoke', 'library', 'settings', 'search', 'home']) { await a.go(tab); await a.page.waitForTimeout(80); assert.ok(await a.page.locator('#main').evaluate((m) => m.innerText.length > 20), tab); }
  assert.equal(await a.sounding(), 0); assert.deepEqual(a.net.remote, []); assert.deepEqual(a.errors, []);
  await a.close();
});

test('Rapid switching on a 10,000-entry list: only the final channel plays', async () => {
  const a = await openApp({ slow: 250 }), { page } = a;
  a.net.lists['https://list.test/tv.m3u'] = list(10000);
  await page.click('.welcome button:nth-child(2)'); await page.click('.menu button:first-child');
  await page.fill('#dialog input[type=url]', 'https://list.test/tv.m3u'); await page.click('#dialog .primary');
  await page.waitForSelector('text=10,000 channels');
  assert.ok(await page.locator('.vlist .mrow').count() < 60, 'only visible rows are drawn');
  for (const i of [0, 1, 2, 3, 4, 5]) { await page.locator('.vlist .mrow .main').nth(i).click({ noWaitAfter: true }); await page.waitForTimeout(40); }
  for (let i = 0; i < 25; i++) { await page.click('#player .miniCtl .ib >> nth=1', { force: true }).catch(() => page.evaluate(() => __pulseTest.player.step(1))); await page.waitForTimeout(25); }
  const want = await page.evaluate(() => __pulseTest.player.queue.current.title);
  await a.until(() => __pulseTest.player.status === 'playing' && __pulseTest.player.position > 0.5);
  await page.waitForTimeout(1500);
  const p = await a.player(); assert.equal(p.title, want); assert.equal(p.status, 'playing'); assert.equal(await a.sounding(), 1);
  assert.equal(p.queue, 10000);

  // A broken update must leave favourites and the working list alone.
  await page.locator('.vlist .mrow .heart').nth(2).click();
  for (const bad of ['<html>captive portal</html>', list(40), '']) {
    a.net.lists['https://list.test/tv.m3u'] = bad;
    await page.click('[aria-label="Channel options"]'); await page.click('#dialog .opt:has-text("list.test")'); await page.click('text=Update now'); await page.waitForSelector('text=Your previous list is unchanged');
    assert.equal(await page.evaluate(() => __pulseTest.lib.lists[0].channels.length), 10000); await page.waitForTimeout(100);
  }
  await a.reload(); assert.deepEqual(await page.evaluate(() => [__pulseTest.lib.lists[0].channels.length, __pulseTest.state.favourites.length]), [10000, 1]);
  assert.deepEqual(a.errors, []); await a.close();
});

test('A refused stream says why, and Next moves on', async () => {
  const a = await openApp(); a.net.lists['https://list.test/tv.m3u'] = list(4, 1);
  await a.page.click('.welcome button:nth-child(2)'); await a.page.click('.menu button:first-child'); await a.page.fill('#dialog input[type=url]', 'https://list.test/tv.m3u'); await a.page.click('#dialog .primary'); await a.page.waitForSelector('text=4 channels');
  await a.page.click('.vlist .mrow .main >> nth=0'); await a.until(() => __pulseTest.player.status === 'error'); assert.equal((await a.player()).error, 'restricted');
  await a.page.click('.miniMeta'); await a.page.waitForSelector('text=The broadcaster refused access'); await a.shot('live-error');
  await a.page.click('.overlay >> text=Next'); await a.until(() => __pulseTest.player.status === 'playing'); assert.equal((await a.player()).title, 'Channel 1');
  await a.close();
});

test('Music, movies, same queue, karaoke and back: never two sounds. Denied microphone still gives lyrics', async () => {
  const a = await openApp({ mic: false }), { page } = a;
  await a.addMedia('song1.mp3', 'song1.lrc', 'song2.mp3', 'song3.mp3', 'Test Film.webm', 'Test Film.srt', 'chart.mp3', 'chart.txt');
  await a.go('music'); await page.click('.chip:has-text("Tracks")'); await page.click('.mrow .main >> nth=0');
  await a.until(() => __pulseTest.player.status === 'playing'); assert.equal((await a.player()).queue, 3);
  await a.go('movies'); await page.waitForTimeout(300); assert.equal((await a.player()).status, 'playing', 'browsing keeps the music');
  await page.click('.chip:has-text("My videos")'); await page.click('.pcard'); await a.until(() => __pulseTest.player.mode === 'movies' && __pulseTest.player.status === 'playing');
  assert.equal(await a.sounding(), 1); await page.keyboard.press('Escape');
  await a.go('music'); await page.click('.chip:has-text("Library")'); await page.click('.lastCh'); await a.until(() => __pulseTest.player.mode === 'music' && __pulseTest.player.status === 'playing');
  let p = await a.player(); assert.deepEqual([p.title, p.queue], ['Test Song 1', 3]); assert.equal(await a.sounding(), 1);
  await page.click('.miniMeta'); await page.waitForTimeout(400); await page.evaluate(() => __pulseTest.player.seek(1)); await page.click('.sing');
  await a.until(() => document.querySelector('.stage audio') === null && /First|Second|Marmalade/.test(document.querySelector('.stage .cur')?.textContent || ''));
  assert.equal(await page.evaluate(() => __pulseTest.player.el.paused), true, 'the listening queue is paused on stage');
  const at = (await a.player()).pos; await page.waitForTimeout(2600); await page.keyboard.press('Escape');
  await a.until(() => !document.querySelector('.stage') && __pulseTest.player.status === 'playing'); p = await a.player(); assert.equal(p.title, 'Test Song 1'); assert.equal(p.queue, 3); assert.ok(Math.abs(p.pos - at) < 2); assert.equal(await a.sounding(), 1);
  await page.keyboard.press('Escape'); await a.go('karaoke'); await page.click('.mrow .main:has-text("Chart Song")');
  await page.waitForSelector('text=Microphone access is off'); await a.until(() => /La/.test(document.querySelector('.stage .cur')?.textContent || '')); assert.equal(await page.locator('.scores b').count(), 0);
  assert.deepEqual(a.errors, []); await a.close();
});

test('A captioned film resumes within two seconds after a restart, also with no network', async () => {
  const a = await openApp(), { page } = a; await a.addMedia('Test Film.webm', 'Test Film.srt');
  await a.go('movies'); await page.click('.chip:has-text("My videos")'); await page.click('.pcard'); await a.until(() => __pulseTest.player.status === 'playing');
  await a.until(() => __pulseTest.player.el.textTracks[0]?.activeCues?.length > 0 || (__pulseTest.player.position < 1.2 ? false : __pulseTest.player.el.textTracks[0]?.cues?.length > 0)); await a.shot('film-captions');
  await page.evaluate(() => __pulseTest.player.seek(31)); await page.waitForTimeout(2600); const at = (await a.player()).pos;
  await a.reload();
  await page.click('.lead'); await a.until(() => __pulseTest.player.status === 'playing'); let p = await a.player(); assert.ok(at > 32 && Math.abs(p.pos - at) < 2, `${p.pos} vs ${at}`);
  await a.context.setOffline(true); await page.waitForTimeout(1500); const off = (await a.player()).pos; await page.evaluate(() => __pulseTest.player.stop());
  await a.go('movies'); await a.go('home'); await page.click('.lead'); await a.until(() => __pulseTest.player.status === 'playing'); p = await a.player(); assert.ok(Math.abs(p.pos - off) < 2);
  assert.deepEqual(a.net.remote, []); assert.deepEqual(a.errors, []); await a.close();
});

test('An online film plays, changes quality at the same moment and shows captions; an MP3 station plays', async () => {
  const a = await openApp(), { page } = a; await page.click('.welcome button:nth-child(1)'); await page.waitForSelector('.pcard'); await page.click('.pcard >> nth=3'); await page.waitForSelector('text=Rights'); await page.click('#dialog .primary');
  await a.until(() => __pulseTest.player.status === 'playing' && __pulseTest.player.position > 0.3); const full = await page.evaluate(() => __pulseTest.player.source.url); assert.match(full, /^https:\/\/upload\.wikimedia\.org\//);
  await page.evaluate(() => __pulseTest.player.seek(20)); await page.click('.panel >> text=Quality'); await page.click('.menu >> text=360p'); await a.until(() => __pulseTest.player.source.url.includes('360p') && __pulseTest.player.status === 'playing'); const p = await a.player(); assert.ok(p.pos >= 19.5 && p.pos < 24, String(p.pos));
  await page.click('.panel >> text=Captions'); await page.click('.menu >> text=English'); await a.until(() => __pulseTest.player.el.textTracks[0]?.activeCues?.[0]?.text === 'Online caption');
  await page.evaluate(() => __pulseTest.player.play({ id: 'r', kind: 'radio', title: 'Station', url: 'https://radio.test/live.mp3', genres: [] })); await a.until(() => __pulseTest.player.status === 'playing' && __pulseTest.player.position > 0.3); assert.equal(await a.sounding(), 1); assert.deepEqual(a.errors, []); await a.close();
});

async function singChart(hz, name) {
  const a = await openApp({ micWav: micFile(hz, name), viewport: { width: 844, height: 390 } }), { page } = a; await a.addMedia('chart.mp3', 'chart.txt');
  await a.go('karaoke'); await page.click('.mrow .main:has-text("Chart Song")'); await a.until(() => document.querySelector('.stage .clock')?.textContent === '0:02');
  // Lyric timing: compare the highlighted share of each syllable with the chart. BPM 60 × 4, GAP 1 s, so a beat is 0.25 s.
  const drift = await page.evaluate(async () => { const s = [...document.querySelectorAll('.stage .cur span')], out = []; for (let i = 0; i < 20; i++) { await new Promise(requestAnimationFrame); const seen = s.map((x) => +x.style.getPropertyValue('--f')); const at = performance.now(); out.push([at, seen[0] * 2 + 1, seen[1] * 2 + 3]); } return out; });
  const a0 = drift.map(([t, x]) => x - t / 1000); assert.ok(Math.max(...a0) - Math.min(...a0) < 0.08, 'the sweep advances in real time');
  const mic = await page.evaluate(() => navigator.mediaDevices.enumerateDevices().then((d) => d.some((x) => x.kind === 'audioinput')));
  await a.shot('stage-' + name.replace('.wav', '')); await page.waitForSelector('.result', { timeout: 20000 }); await page.waitForTimeout(200); await a.shot('result-' + name.replace('.wav', ''));
  const score = await page.evaluate(() => __pulseTest.state.scores[0]?.score); assert.ok(mic); assert.deepEqual(a.errors, []); return { a, score };
}
test('Singing the right note scores high; silence scores zero; the microphone closes', async () => {
  const track = () => { const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__streams = []; navigator.mediaDevices.getUserMedia = async (c) => { const s = await real(c); window.__streams.push(s); return s; }; };
  const good = await singChart(261.63, 'mic-c4.wav'); assert.ok(good.score >= 9000, `score ${good.score}`);
  await good.a.page.click('.result .primary'); await good.a.page.evaluate(track); await good.a.page.click('.mrow .main:has-text("Chart Song")'); await good.a.until(() => window.__streams[0]?.getTracks()[0].readyState === 'live'); await good.a.page.waitForTimeout(800); await good.a.page.keyboard.press('Escape');
  await good.a.until(() => !document.querySelector('.stage')); assert.equal(await good.a.page.evaluate(() => window.__streams.every((s) => s.getTracks().every((t) => t.readyState === 'ended'))), true); await good.a.close();
  const quiet = await singChart(0, 'mic-silence.wav'); assert.equal(quiet.score, 0); await quiet.a.close();
  const wrong = await singChart(311.13, 'mic-wrong.wav'); assert.equal(wrong.score, 0, 'three semitones off'); await wrong.a.close();
});

test('Local-only mode makes no request anywhere in the app', async () => {
  const a = await openApp(), { page } = a; await a.addMedia('song1.mp3', 'Test Film.webm'); await a.enable('films', 'channels', 'radio', 'guide', 'store');
  await a.go('settings'); await page.click('.opt:has-text("Local-only mode") input'); a.net.remote.length = 0;
  for (const tab of ['home', 'live', 'music', 'movies', 'karaoke', 'search', 'library', 'settings']) { await a.go(tab); await page.waitForTimeout(250); }
  await a.go('live'); await page.click('.search input'); await page.keyboard.type('dw'); await page.waitForTimeout(300); await page.click('.vlist .mrow .main >> nth=0'); await page.waitForTimeout(600); await page.keyboard.press('Escape');
  await a.go('movies'); await page.click('.pcard >> nth=0'); await page.click('#dialog .primary'); await a.until(() => __pulseTest.player.error?.code === 'local-only'); await page.keyboard.press('Escape');
  await page.click('.chip:has-text("My videos")'); await page.click('.pcard'); await a.until(() => __pulseTest.player.status === 'playing');
  assert.deepEqual(a.net.remote, []); assert.deepEqual(a.errors, []); await a.close();
});

test('Playlists export, history deletes, and a backup restores', async () => {
  const a = await openApp(), { page } = a; await a.addMedia('song1.mp3', 'song2.mp3'); await a.go('music'); await page.click('.chip:has-text("Tracks")');
  await page.click('.mrow [aria-label^="More for"] >> nth=0'); await page.click('text=Add to playlist'); await page.click('text=New playlist'); await page.fill('#dialog input', 'Road trip'); await page.click('#dialog .primary');
  await page.click('.mrow .heart >> nth=1'); await page.click('.mrow .main >> nth=0'); await a.until(() => __pulseTest.player.status === 'playing');
  await page.click('.chip:has-text("Playlists")'); await page.click('.mrow:has-text("Road trip")'); await page.click('[aria-label="More"]'); let [d] = await Promise.all([page.waitForEvent('download'), page.click('text=Export as M3U')]);
  assert.equal(d.suggestedFilename(), 'Road trip.m3u'); assert.match(readFileSync(await d.path(), 'utf8'), /#EXTINF:\d+,The Fixtures - Test Song 1\nsong1\.mp3/);
  await a.go('settings'); [d] = await Promise.all([page.waitForEvent('download'), page.click('text=Back up')]); const file = path.join(mkdtempSync(path.join(tmpdir(), 'pt-')), 'backup.json'); writeFileSync(file, readFileSync(await d.path()));
  await a.go('library'); await page.click('.chip:has-text("History")'); assert.ok(await page.locator('.mrow').count() > 0); await page.click('text=Clear history'); await page.click('#dialog .danger'); await page.waitForSelector('text=No history yet');
  await a.reload(); assert.equal(await page.evaluate(async () => (await indexedDB.databases()).length > 0 && __pulseTest.player.queues.music === undefined), true, 'saved queues are gone too');
  await a.go('settings'); await page.click('text=Clear all data'); await Promise.all([page.waitForNavigation(), page.click('#dialog .danger')]); await page.waitForSelector('body.ready'); assert.deepEqual(await page.evaluate(() => [__pulseTest.lib.media.size, __pulseTest.lib.playlists.length, __pulseTest.state.favourites.length]), [0, 0, 0]);
  await a.go('settings'); await a.choose(() => page.click('text=Restore a backup'), file); await Promise.all([page.waitForNavigation(), page.click('#dialog .danger')]); await page.waitForSelector('body.ready');
  assert.deepEqual(await page.evaluate(() => [__pulseTest.lib.playlists[0].name, __pulseTest.state.favourites[0].title]), ['Road trip', 'Test Song 2']);
  await a.addMedia('song1.mp3'); await a.go('music'); await page.click('.chip:has-text("Playlists")'); await page.waitForSelector('.mrow:has-text("1 track")');   // files added again rejoin their playlists
  assert.deepEqual(a.errors, []); await a.close();
});

test('Upgrading from the real 3.0 page keeps the user’s data', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'v3-')); execFileSync('python3', [path.join(root, 'legacy/v3/browser.py')], { cwd: dir });
  const a = await openApp({ file: path.relative(root, path.join(dir, 'PulseTV.html')) }), { page } = a; await page.waitForFunction(() => typeof press === 'function' && !!document.querySelector('#main')?.children.length);
  await page.evaluate(() => { press('fav', 'tv3'); prefs.name = 'Mina'; set('prefs', prefs); }); await page.evaluate(() => navigate('Music'));
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => pickFiles('Music'))]); await fc.setFiles([fx('song1.mp3'), fx('song2.mp3')]); await page.waitForFunction(() => files.length === 2); await page.waitForTimeout(500);
  await page.evaluate(() => { collections = [{ id: 'c1', name: 'Drive', ids: files.map((f) => f.id) }]; set('collections', collections); });
  a.net.html = readFileSync(path.join(root, 'build/PulseTV.html')); await page.goto(APP); await page.waitForSelector('body.ready'); await page.waitForSelector('text=Welcome to PulseTV 4');
  assert.deepEqual(await page.evaluate(() => ({ fav: __pulseTest.state.favourites.map((f) => f.title), name: __pulseTest.state.prefs.name, files: __pulseTest.lib.media.size, list: __pulseTest.lib.playlists[0].ids.length })), { fav: ['TV3'], name: 'Mina', files: 2, list: 2 });
  await a.go('music'); await page.click('.chip:has-text("Playlists")'); await page.click('.mrow:has-text("Drive")'); await page.click('.detailHead .primary'); await a.until(() => __pulseTest.player.status === 'playing'); assert.deepEqual(a.errors, []); await a.close();
});
