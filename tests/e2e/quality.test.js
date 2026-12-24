// Layout, accessibility and performance checks across phone, landscape, tablet and desktop sizes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { openApp, root } from './helpers.js';

const SIZES = { phone: [390, 844], small: [340, 640], landscape: [844, 390], tablet: [820, 1180], desktop: [1280, 800], wide: [1920, 1080] };
const TABS = ['home', 'live', 'music', 'movies', 'karaoke', 'library', 'search', 'settings'];
const problems = () => {
  const out = [], w = innerWidth, name = (el) => el.getAttribute('aria-label') || el.innerText?.trim() || el.title || el.labels?.[0]?.innerText || '';
  if (document.documentElement.scrollWidth > w) out.push('page is wider than the screen');
  for (const el of document.querySelectorAll('#shell button,#shell input,#shell select,#player button,#player input')) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.closest('[inert]') || getComputedStyle(el).visibility === 'hidden') continue;
    if (!name(el)) out.push('no name: ' + el.outerHTML.slice(0, 90));
    if (r.height < 40 && !['range', 'checkbox'].includes(el.type) && !el.closest('.search')) out.push(`small target ${Math.round(r.width)}×${Math.round(r.height)}: ${name(el).slice(0, 30)}`);
    if ((r.right > w + 1 || r.left < -1) && !el.closest('.rail,.chips,.filters')) out.push('off screen: ' + name(el).slice(0, 40));
  }
  return out;
};

test('Every section fits every size, with named controls and usable touch targets', async () => {
  const a = await openApp(); await a.addMedia('song1.mp3', 'song1.lrc', 'song2.mp3', 'Test Film.webm', 'chart.mp3', 'chart.txt'); await a.enable('films', 'channels', 'radio');
  const found = [];
  for (const [size, [width, height]] of Object.entries(SIZES)) {
    await a.page.setViewportSize({ width, height });
    for (const tab of TABS) { await a.go(tab); await a.page.waitForTimeout(140); for (const p of await a.page.evaluate(problems)) found.push(`${size}/${tab}: ${p}`); if (['phone', 'landscape', 'tablet', 'desktop'].includes(size)) await a.shot(`${size}-${tab}`); }
  }
  assert.deepEqual([...new Set(found)], []); assert.deepEqual(a.errors, []); await a.close();
});

test('Large text at 200% still fits a phone', async () => {
  const a = await openApp(); await a.addMedia('song1.mp3', 'song1.lrc'); await a.enable('films', 'channels', 'radio'); await a.page.addStyleTag({ content: 'html{font-size:200%}' });
  const found = []; for (const tab of TABS) { await a.go(tab); await a.page.waitForTimeout(150); for (const p of await a.page.evaluate(problems)) if (/wider|off screen/.test(p)) found.push(tab + ': ' + p); if (tab === 'home' || tab === 'live') await a.shot('largetext-' + tab); }
  assert.deepEqual(found, []); await a.close();
});

test('Bahasa Melayu fits, and all themes keep readable contrast', async () => {
  const a = await openApp(); await a.enable('films', 'channels', 'radio'); await a.go('settings'); await a.page.click('.chip:has-text("Bahasa Melayu")'); await a.page.waitForSelector('h1:has-text("Tetapan")');
  assert.equal(await a.page.evaluate(() => document.documentElement.lang), 'ms');
  const found = []; for (const tab of TABS) { await a.go(tab); await a.page.waitForTimeout(120); found.push(...(await a.page.evaluate(problems)).map((p) => tab + ': ' + p)); } assert.deepEqual(found, []); await a.go('home'); await a.shot('phone-home-ms');
  const ratios = await a.page.evaluate(() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), lum = (v) => { c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0); }, out = {}, r = document.documentElement;
    for (const theme of ['light', 'dark', 'black']) for (const accent of ['mint', 'iris', 'ember', 'lime']) { r.dataset.theme = theme; r.dataset.accent = accent; const s = getComputedStyle(r), v = (k) => lum(s.getPropertyValue(k).trim()), ratio = (x, y) => { const [p, q] = [v(x), v(y)].sort((m, n) => n - m); return (p + 0.05) / (q + 0.05); };
      out[`${theme}/${accent}`] = Math.min(ratio('--text', '--bg'), ratio('--text', '--raised'), ratio('--dim', '--bg'), ratio('--dim', '--surface'), ratio('--accent', '--bg'), ratio('--accent', '--surface'), ratio('--on-accent', '--accent'), ratio('--bad', '--surface')); } return out; });
  for (const [k, v] of Object.entries(ratios)) assert.ok(v >= 4.5, `${k} ${v.toFixed(2)}`);
  await a.close();
});

test('Keyboard and TV remote: arrows, Enter, Escape, focus return, shortcuts', async () => {
  const a = await openApp({ viewport: { width: 1280, height: 720 } }), { page } = a, focus = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.innerText);
  await a.addMedia('song1.mp3', 'song2.mp3'); await a.go('home');
  await page.locator('#nav [data-tab=home]').focus(); await page.keyboard.press('ArrowDown'); assert.match(await focus(), /Live TV/); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForSelector('h1:has-text("Music")');
  await page.keyboard.press('ArrowRight'); assert.ok(await page.evaluate(() => !!document.activeElement.closest('#main')), 'moves from the menu into the page');
  await page.click('[aria-label="Add music"]'); assert.ok(await page.evaluate(() => document.querySelector('#dialog').contains(document.activeElement))); await page.keyboard.press('Escape'); assert.equal(await focus(), 'Add music');
  await page.keyboard.press('/'); await page.waitForSelector('[placeholder="Search PulseTV"]:focus'); await page.keyboard.type('song'); await page.waitForSelector('.mrow'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await a.until(() => __pulseTest.player.status === 'playing');
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('k'); await a.until(() => __pulseTest.player.status === 'paused'); await page.keyboard.press('k'); await a.until(() => __pulseTest.player.status === 'playing');
  await page.click('.miniMeta'); assert.equal(await focus(), 'Minimise player'); assert.equal(await page.evaluate(() => document.querySelector('#shell').inert), true); await page.waitForTimeout(300); await a.shot('desktop-now-playing'); await page.keyboard.press('Escape'); assert.match(await focus(), /Open player/);
  await page.keyboard.press('5'); await page.waitForSelector('h1:has-text("Karaoke")'); assert.deepEqual(a.errors, []); await a.close();
});

test('Reduced motion removes movement; scroll position and filters survive a detour', async () => {
  const a = await openApp({ context: { reducedMotion: 'reduce' } }), { page } = a; await a.addMedia('song1.mp3', 'song2.mp3', 'song3.mp3'); await a.go('music'); await page.click('.mix >> nth=0'); await a.until(() => __pulseTest.player.status === 'playing'); await page.click('.miniMeta'); assert.equal(await page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && x.effect.getTiming().duration > 1).length), 0); await page.keyboard.press('Escape');
  await a.enable('channels'); await a.go('live'); await page.click('.filter >> nth=0'); await page.click('.menu button:has-text("Japan")'); await page.evaluate(() => { document.querySelector('#main').scrollTop = 700; }); await page.waitForTimeout(100); const at = await page.evaluate(() => document.querySelector('#main').scrollTop);
  await a.go('movies'); await a.go('live'); await page.waitForTimeout(150); assert.equal(await page.evaluate(() => document.querySelector('#main').scrollTop), at); assert.match(await page.locator('.filter >> nth=0').innerText(), /Japan/); await a.close();
});

test('Performance: startup, large list, scrolling (measured, headless)', async () => {
  const a = await openApp(), { page } = a; await a.enable('channels', 'films');
  const start = await page.evaluate(() => performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd);
  const open = await page.evaluate(async () => { const t = performance.now(); __pulseTest.go('live'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t; });
  const scroll = (tab) => page.evaluate(async (x) => { if (x) { __pulseTest.go(x); await new Promise((r) => setTimeout(r, 400)); } const m = document.querySelector('#main'), d = []; let last; for (let i = 0; i < 240; i++) { await new Promise(requestAnimationFrame); const n = performance.now(); if (last) d.push(n - last); last = n; m.scrollTop += 90; } d.sort((p, q) => p - q); return { median: d[120], p95: d[227], over33ms: d.filter((v) => v > 33.4).length, nodes: document.querySelectorAll('*').length }; }, tab);
  const report = { conditions: 'Chromium headless, software rendering, 2-core Linux VM, 390×844. Not a phone.', startMs: Math.round(start), openLiveWith8000ChannelsMs: Math.round(open), scrollChannels: await scroll(), scrollFilms: await scroll('movies') };
  writeFileSync(path.join(root, 'build/performance.json'), JSON.stringify(report, null, 1)); console.log(JSON.stringify(report));
  assert.ok(report.scrollChannels.p95 < 34 && report.scrollFilms.median < 20 && report.scrollFilms.p95 < 120, 'smooth scrolling'); assert.ok(report.scrollChannels.nodes < 3000); await a.close();
});
