// Renders app/assets/icon.svg to the PNG sizes the platforms need.
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
const svg = await readFile(new URL('../app/assets/icon.svg', import.meta.url), 'utf8'), out = new URL('../app/assets/', import.meta.url).pathname;
await mkdir(out, { recursive: true });
const b = await chromium.launch(), p = await b.newPage();
const shot = async (name, w, h, body, bg) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<body style="margin:0;display:grid;place-items:center;height:100vh;background:${bg || 'transparent'};font:700 64px sans-serif;color:#F6F7FA">${body}`); await p.screenshot({ path: out + name, omitBackground: !bg }); };
const at = (n, square) => svg.replace('width="256" height="256"', `width="${n}" height="${n}"`).replace('rx="22"', square ? 'rx="0"' : 'rx="22"');
await shot('icon-512.png', 512, 512, at(512));
await shot('icon-1024.png', 1024, 1024, at(1024, true), '#0D1017');     // iOS needs an opaque square
await shot('banner.png', 640, 360, `<div style="display:flex;align-items:center;gap:28px">${at(170)}<span>PulseTV</span></div>`, '#0D1017');
await b.close();
