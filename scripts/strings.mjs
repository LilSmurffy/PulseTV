// Lists the English strings the interface can show. Used by the translation test.
import { readdir, readFile } from 'node:fs/promises';
const src = new URL('../app/src/', import.meta.url);
export async function strings() {
  const out = new Set(), unquote = (s) => s.replace(/\\(.)/g, '$1');
  for (const f of await readdir(src, { recursive: true })) {
    if (!f.endsWith('.js') || /ms\.js$|party-page|worker|icons\.js/.test(f)) continue;
    const text = await readFile(new URL(f.replace(/\\/g, '/'), src), 'utf8');
    for (const m of text.matchAll(/\bt\(((?:[^()'"]|'(?:[^'\\]|\\.)*')*?)[,)]/g)) for (const s of m[1].matchAll(/'((?:[^'\\]|\\.)+)'/g)) if (/[A-Z{]/.test(s[1][0])) out.add(unquote(s[1]));
    for (const re of [/\bError\('((?:[^'\\]|\\.)+)'/g, /\bNetError\('[^']+', '((?:[^'\\]|\\.)+)'/g, /(?:title|hint): '([A-Z](?:[^'\\]|\\.)+)'/g, /\badd\('\w+', '([A-Z][^']+)'/g, /\breason (?:\|\|)?= (?:name[^[]+)?\['((?:[^'\\]|\\.)+)'/g, /\bwhy: '((?:[^'\\]|\\.)+)'/g]) for (const m of text.matchAll(re)) out.add(unquote(m[1]));
    for (const m of text.matchAll(/const (?:NAMES|TABS|TOOLS) = ([^;]+);/g)) for (const s of m[1].matchAll(/'([A-Z](?:[^'\\]|\\.)*)'/g)) out.add(unquote(s[1]));
  }
  for (const s of ['Live now, leave whenever you like', 'Something different']) out.add(s);
  for (const s of ['Twinkle, Twinkle, Little Star', 'Amazing Grace', 'Traditional']) out.delete(s);
  return [...out].sort();
}
if (process.argv[1]?.endsWith('strings.mjs')) console.log((await strings()).join('\n'));
