// Builds one self-contained page, then the hosted web edition.
//   node scripts/build.mjs          → build/web/{index.html,sw.js,manifest.webmanifest,icons}
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p), out = at('build/web');
const target = ['chrome100', 'safari16', 'firefox115'];
const inlineWorker = { name: 'worker', setup(b) {
  b.onResolve({ filter: /^worker:/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.slice(7)), namespace: 'worker' }));
  b.onLoad({ filter: /.*/, namespace: 'worker' }, async (a) => ({ loader: 'text', contents: (await build({ entryPoints: [a.path], bundle: true, write: false, format: 'iife', minify: true, target })).outputFiles[0].text }));
} };
const app = await build({ entryPoints: [at('app/src/main.js')], bundle: true, write: false, format: 'iife', minify: !process.argv.includes('--dev'), target, plugins: [inlineWorker], legalComments: 'none' });
const css = await build({ entryPoints: [at('app/styles/app.css')], write: false, minify: true, target });
const b64 = async (p) => (await readFile(at(p))).toString('base64');
const fonts = (await Promise.all([[400, 'DMSans_400Regular'], [700, 'DMSans_700Bold']].map(async ([w, f]) => `@font-face{font-family:"DM Sans";font-weight:${w};font-display:swap;src:url(data:font/ttf;base64,${await b64(`app/assets/${f}.ttf`)})}`))).join('');
const pictures = ':root{' + (await Promise.all(['tv', 'film', 'music', 'radio'].map(async (n) => `--pic-${n}:url(data:image/webp;base64,${await b64(`app/assets/${n}.webp`)})`))).join(';') + '}';
const safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const data = (await Promise.all(['channels', 'radio', 'films', 'store'].map(async (id) => `<script type="application/json" id="data-${id}">${JSON.stringify(JSON.parse(await readFile(at(`app/data/${id}.json`), 'utf8'))).replace(/</g, '\\u003c')}</script>`))).join('\n');
const hls = safe(await readFile(at('app/assets/hls.min.js'), 'utf8')), js = safe(app.outputFiles[0].text), hash = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
// Scripts are allowed by exact hash only, so injected markup cannot run.
const csp = `default-src 'none'; script-src ${hash(hls)} ${hash(js)}; style-src 'unsafe-inline'; img-src 'self' data: blob: https: http:; font-src data:; media-src blob: data: https: http:; connect-src 'self' blob: https: http:; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'`;
const put = (s, mark, v) => { if (!s.includes(mark)) throw Error('Missing ' + mark); return s.replace(mark, () => v); };
let page = await readFile(at('app/index.html'), 'utf8');
page = put(page, '<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
page = put(page, '/*CSS*/', fonts + pictures + css.outputFiles[0].text);
page = put(page, '<!--DATA-->', data);
page = put(page, '/*HLS*/', hls); page = put(page, '/*APP*/', js);
const icon = `<link rel="icon" href="data:image/svg+xml;base64,${await b64('app/assets/icon.svg')}">`;

await rm(at('build/web'), { recursive: true, force: true }); await mkdir(out, { recursive: true });
await writeFile(at('build/PulseTV.html'), put(page, '<!--LINKS-->', icon));
const hosted = put(page, '<!--LINKS-->', icon + '<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-512.png">');
await writeFile(path.join(out, 'index.html'), hosted);
await copyFile(at('app/assets/icon-512.png'), path.join(out, 'icon-512.png'));
await writeFile(path.join(out, 'manifest.webmanifest'), JSON.stringify({ name: 'PulseTV', short_name: 'PulseTV', id: './', start_url: './', scope: './', display: 'standalone', background_color: '#0D1017', theme_color: '#0D1017', icons: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }] }, null, 1));
await writeFile(path.join(out, 'sw.js'), (await readFile(at('app/src/sw.js'), 'utf8')).replace('__REVISION__', createHash('sha256').update(hosted).digest('hex').slice(0, 16)));
console.log(`PulseTV page ${(page.length / 1e6).toFixed(2)} MB, app code ${(js.length / 1e3).toFixed(0)} KB`);
