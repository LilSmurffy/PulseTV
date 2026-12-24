import { afterEach } from 'node:test';
import { chromium } from 'playwright';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const fx = (...n) => path.join(root, 'build/fixtures', ...n);
export const shots = path.join(root, 'build/screenshots');
mkdirSync(shots, { recursive: true });
export const APP = 'https://app.test/';
const opened = new Set();
afterEach(async () => { for (const b of opened) await b.close().catch(() => {}); opened.clear(); });
const cors = { 'access-control-allow-origin': '*' };

/** A steady tone as a WAV file, used as the fake microphone. hz 0 is silence. */
export function micFile(hz, name) {
  const rate = 48000, n = rate * 20, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(hz ? Math.round(9000 * (Math.sin(2 * Math.PI * hz * i / rate) + 0.4 * Math.sin(4 * Math.PI * hz * i / rate))) : 0, 44 + i * 2);
  const f = path.join(root, 'build', name); writeFileSync(f, b); return f;
}

/** Opens the built page on a test origin. Remote hosts are answered from fixtures and recorded. */
export async function openApp({ viewport = { width: 390, height: 844 }, mic = true, micWav, file = 'build/PulseTV.html', slow = 0, context: extra = {}, touch = false } = {}) {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(micWav ? [`--use-file-for-fake-audio-capture=${micWav}`] : [])] });
  opened.add(browser);
  const context = await browser.newContext({ viewport, locale: 'en-GB', timezoneId: 'Asia/Kuala_Lumpur', hasTouch: touch, acceptDownloads: true, ...extra });
  const net = { remote: [], html: readFileSync(path.join(root, file)), lists: {} };
  await context.route(/^https?:/, async (r) => {
    const u = new URL(r.request().url());
    if (u.origin + '/' === APP) return u.pathname === '/' ? r.fulfill({ body: net.html, contentType: 'text/html; charset=utf-8' }) : r.fulfill({ status: 404, body: '' });
    net.remote.push(u.href);
    if (net.lists[u.href] !== undefined) return r.fulfill({ body: net.lists[u.href], headers: cors });
    if (u.host === 'tv.test') {
      const [, ch, name] = /^\/(\w+)\/(.+)$/.exec(u.pathname) || [], f = fx('hls', ch === 'b' ? 'b' : 'a', name || '');
      if (ch === 'dead') return r.fulfill({ status: 403, headers: cors, body: '' });
      if (name && existsSync(f)) { if (slow) await new Promise((x) => setTimeout(x, Math.random() * slow)); return r.fulfill({ path: f, headers: cors }).catch(() => {}); }
    }
    if (u.host === 'commons.wikimedia.org' && u.pathname === '/w/api.php') return r.fulfill({ json: { query: { pages: [{ videoinfo: [{ derivatives: [{ src: 'https://upload.wikimedia.org/small.360p.webm', type: 'video/webm', transcodekey: '360p.vp9.webm' }, { src: 'https://upload.wikimedia.org/full.webm', type: 'video/webm', height: 720 }], timedtext: [{ src: 'https://commons.wikimedia.org/cap.vtt', srclang: 'en', label: 'English' }] }] }] } }, headers: cors });
    if (/\.vtt$/.test(u.pathname)) return r.fulfill({ body: 'WEBVTT\n\n00:00.000 --> 01:00.000\nOnline caption', headers: cors });
    if (/\.(webm|ogv)$/i.test(u.pathname)) { const b = readFileSync(fx('Test Film.webm')), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || ''), from = m ? +m[1] : 0, to = m?.[2] ? +m[2] : b.length - 1; return r.fulfill({ status: m ? 206 : 200, body: b.subarray(from, to + 1), headers: { ...cors, 'content-type': 'video/webm', 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${from}-${to}/${b.length}` } : {}) } }); }
    if (u.host === 'radio.test') return r.fulfill({ path: fx('song1.mp3') });
    if (/\.(jpe?g|png)$/i.test(u.pathname)) return r.fulfill({ path: fx('poster.jpg') });
    return r.abort();
  });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errors.push(m.text()); });
  if (!mic) await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')); });
  await page.goto(APP);
  if (file.startsWith('build/')) await page.waitForSelector('body.ready');
  const app = {
    browser, context, page, errors, net,
    reload: async () => { await page.goto(APP); await page.waitForSelector('body.ready'); },
    go: (tab) => page.evaluate((t) => __pulseTest.go(t), tab),
    player: () => page.evaluate(() => { const p = __pulseTest.player; return { id: p.item?.id, title: p.item?.title, status: p.status, error: p.error?.code, pos: p.position, mode: p.mode, queue: p.queue?.items.length, index: p.queue?.index }; }),
    sounding: () => page.evaluate(() => [...document.querySelectorAll('video,audio')].filter((m) => !m.paused).length),
    until: (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout }),
    enable: (...keys) => page.evaluate((k) => { for (const x of k) __pulseTest.state.prefs.providers[x] = true; }, keys),
    choose: async (click, files) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), click()]); await fc.setFiles(files); },
    addMedia: async (...names) => { const before = await page.evaluate(() => __pulseTest.lib.media.size + __pulseTest.lib.songs.size); await app.go('home'); if (await page.locator('.welcome').count()) await app.choose(() => page.click('.welcome button:nth-child(3)'), names.map((n) => fx(n))); else { await app.go('music'); await page.click('[aria-label="Add music"]'); await app.choose(() => page.click('.menu button:first-child'), names.map((n) => fx(n))); } await page.waitForFunction((b) => __pulseTest.lib.media.size + __pulseTest.lib.songs.size > b, before, { timeout: 20000 }); await page.waitForTimeout(600); },
    shot: (n) => page.screenshot({ path: path.join(shots, n + '.png') }),
    close: () => browser.close(),
  };
  return app;
}
