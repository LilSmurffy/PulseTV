// Rebuilds app/data/films.json from Wikidata and Wikimedia Commons.
// Usage: node scripts/films.mjs   (needs Node 20+ and network access)
import { readFile, writeFile } from 'node:fs/promises';
import { findFilms } from '../app/src/providers/films-query.js';

const target = new URL('../app/data/films.json', import.meta.url);
const headers = { 'User-Agent': 'PulseTV-catalogue/4.0 (https://github.com/LilSmurffy/PulseTV)', Accept: 'application/json' };
async function getJson(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(90000) }).catch((err) => ({ ok: false, status: err.message }));
    if (res.ok) return res.json();
    if (attempt === 3) throw Error(`${new URL(url).host} answered ${res.status}`);
    await new Promise((r) => setTimeout(r, 5000 * 2 ** attempt));
  }
}
const old = JSON.parse(await readFile(target, 'utf8'));
const films = await findFilms(getJson, { limit: 3000 });
if (films.length < Math.max(50, old.length * 0.5)) throw Error(`Only ${films.length} films found; keeping the previous ${old.length}.`);
await writeFile(target, '[\n' + films.map((f) => JSON.stringify(f)).join(',\n') + '\n]\n');
console.log(`${films.length} films (was ${old.length})`);
