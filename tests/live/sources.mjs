// Plays real public sources in Chrome and reports what happened from this machine and moment.
import { chromium } from 'playwright';
import path from 'node:path';
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--disable-web-security', '--mute-audio'] });   // like the Android app, which is not limited by CORS
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: false })).newPage();
await page.goto('file://' + path.resolve('build/PulseTV.html')); await page.waitForSelector('body.ready');
await page.evaluate(() => Object.assign(__pulseTest.state.prefs.providers, { films: true, channels: true, radio: true }));
const results = {};
const attempt = async (kind, title, start, seconds) => {
  await start();
  const ok = await page.waitForFunction((s) => (__pulseTest.player.status === 'playing' && __pulseTest.player.position > s && (__pulseTest.player.el.videoWidth > 0 || __pulseTest.player.item.kind === 'radio')) || __pulseTest.player.status === 'error', seconds, { timeout: 60000 }).then(() => page.evaluate(() => ({ status: __pulseTest.player.status, error: __pulseTest.player.error?.code, size: __pulseTest.player.el.videoWidth + '×' + __pulseTest.player.el.videoHeight })), () => ({ status: 'timeout' }));
  (results[kind] ??= []).push(ok.status === 'playing'); console.log(`${ok.status === 'playing' ? 'PLAYS ' : 'no    '} ${kind}: ${title} ${ok.error || ok.size || ''}`);
};
const films = JSON.parse(await page.locator('#data-films').textContent()), pick = (n, i) => films.filter((f) => f.poster && f.duration > 3000)[Math.floor((i + 0.5) * films.filter((f) => f.poster && f.duration > 3000).length / n)];
for (let i = 0; i < 10; i++) { const f = pick(10, i); await attempt('film', f.title, () => page.evaluate((x) => __pulseTest.player.play({ id: 'wd' + x.q, kind: 'film', title: x.title, url: x.url, file: x.file, genres: [] }), f), 2); if (i === 0) console.log('details:', JSON.stringify(await page.evaluate(async (file) => { const r = await fetch('https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&origin=*&action=query&prop=videoinfo&viprop=derivatives|timedtext&titles=' + encodeURIComponent('File:' + file)); const v = (await r.json()).query.pages[0].videoinfo[0]; return { sizes: v.derivatives.length, captions: (v.timedtext || []).length, types: [...new Set(v.derivatives.map((d) => d.type.split(';')[0]))] }; }, f.file))); }
const rows = JSON.parse(await page.locator('#data-channels').textContent()), find = (t) => rows.find((r) => r[0].startsWith(t));
const channels = [['TVS', 'https://stream2.smg.my/live/tvs_1080p2628kbs/index.m3u8'], ['TV AlHijrah', 'https://172048-castr.akamaized.net/61e0e9a88ecf869e0a595bfa/live_feb292e0f94c11edbc052354c95d3ff1/index.m3u8'], ['Awesome TV', 'https://222861.global.ssl.fastly.net/6698cc14fa04165068a80345/live_e5f0c8504d8b11efbacf2feeebc6c76f/index.m3u8'], ['Maah TV', 'https://hls.maahtv.live/hls/stream.m3u8'],
  ...['DW.de', 'AlJazeera.qa', 'France24.fr', 'TRTWorld.tr', 'NHKWorldJapan.jp', 'CNA.sg', 'LoveNature.ca', 'RedBullTV'].map(find).filter(Boolean).map((r) => [r[1], r[3]])];
for (const [title, url] of channels) await attempt('channel', title, () => page.evaluate(([t, u]) => __pulseTest.player.play({ id: u, kind: 'tv', title: t, url: u, tvg: '', country: '', genres: [] }), [title, url]), 2);
const radio = [['Nasional FM', 'NASIONAL'], ['Traxx FM', 'TRAXX'], ['Ai FM', 'AI'], ['Minnal FM', 'MINNAL']];
for (const [title, k] of radio) await attempt('radio', title, () => page.evaluate(([t, x]) => __pulseTest.player.play({ id: x, kind: 'radio', title: t, url: `https://playerservices.streamtheworld.com/api/livestream-redirect/${x}_FMAAC.aac`, genres: [] }), [title, k]), 2);
for (const [k, v] of Object.entries(results)) console.log(`SUMMARY ${k}: ${v.filter(Boolean).length} of ${v.length} played`);
await browser.close();
