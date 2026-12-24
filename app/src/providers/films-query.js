// Finds films on Wikidata and verifies each video's licence on Wikimedia Commons.
// Shared by the build-time catalogue script and the in-app refresh. `getJson` is injected.
const WDQS = 'https://query.wikidata.org/sparql?format=json&query=';
const COMMONS = 'https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&origin=*';
const TRAILER = 'Q622550';

/** Explicit and exploitation titles stay out of a family catalogue. Add single titles below. */
const UNSUITABLE = /porn|erotic|exploitation|\bsex film/i;
export const EXCLUDED_TITLES = new Set(['Child Bride']);
export const isSuitable = (f) => !UNSUITABLE.test(f.genres) && !UNSUITABLE.test(f.about) && !EXCLUDED_TITLES.has(f.title);

/** Public domain, CC0, CC BY and CC BY-SA only. NC and ND variants are refused. */
export function isOpenLicence(name = '') {
  if (/\b(?:NC|ND)\b|non-?commercial|no.?deriv|fair use/i.test(name)) return false;
  return /^(?:public domain|pd\b|cc0|cc[- ]by(?:[- ]sa)?(?:[- ]\d|$)|no restrictions)/i.test(name.trim());
}

const strip = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&(?:nbsp|#160);/g, ' ').replace(/\s+/g, ' ').trim();
const plain = (url) => url.split('?')[0];
const fileOf = (uri) => decodeURIComponent(uri.split('/Special:FilePath/')[1] || '').replace(/_/g, ' ');

export const sparql = ({ limit = 1500, search = '' } = {}) => `
SELECT ?q ?qLabel ?qDescription (SAMPLE(?v) AS ?video) (MIN(YEAR(?d)) AS ?year) (MAX(?run) AS ?minutes)
 (SAMPLE(?img) AS ?image) (GROUP_CONCAT(DISTINCT ?gl;separator="|") AS ?genres)
 (GROUP_CONCAT(DISTINCT ?ll;separator="|") AS ?langs) (GROUP_CONCAT(DISTINCT ?dl;separator="|") AS ?directors) WHERE {
 ${search ? `SERVICE wikibase:mwapi { bd:serviceParam wikibase:api "EntitySearch"; wikibase:endpoint "www.wikidata.org"; mwapi:search ${JSON.stringify(search)}; mwapi:language "en". ?q wikibase:apiOutputItem mwapi:item. }` : ''}
 ?q wdt:P31/wdt:P279* wd:Q11424; p:P10 ?s. ?s ps:P10 ?v.
 FILTER NOT EXISTS { ?s pq:P3831 wd:${TRAILER} }
 OPTIONAL { ?q wdt:P577 ?d } OPTIONAL { ?q wdt:P2047 ?run } OPTIONAL { ?q wdt:P3383|wdt:P18 ?img }
 OPTIONAL { ?q wdt:P136 ?g. ?g rdfs:label ?gl. FILTER(LANG(?gl)="en") }
 OPTIONAL { ?q wdt:P364 ?l. ?l rdfs:label ?ll. FILTER(LANG(?ll)="en") }
 OPTIONAL { ?q wdt:P57 ?dir. ?dir rdfs:label ?dl. FILTER(LANG(?dl)="en") }
 SERVICE wikibase:label { bd:serviceParam wikibase:language "en,ms,mul". }
} GROUP BY ?q ?qLabel ?qDescription LIMIT ${limit}`;

/** Media details for up to 50 Commons files, keyed by file name. */
async function details(files, getJson) {
  const out = new Map();
  for (let i = 0; i < files.length; i += 50) {
    const titles = files.slice(i, i + 50).map((f) => 'File:' + f).join('|');
    const res = await getJson(`${COMMONS}&action=query&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=360&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|Credit&titles=${encodeURIComponent(titles)}`);
    const alias = new Map((res.query?.normalized || []).map((n) => [n.to, n.from]));
    for (const p of res.query?.pages || []) {
      const info = p.imageinfo?.[0];
      if (info) out.set((alias.get(p.title) || p.title).replace(/^File:/, ''), info);
    }
  }
  return out;
}

export async function findFilms(getJson, options) {
  const rows = (await getJson(WDQS + encodeURIComponent(sparql(options)))).results.bindings;
  const list = rows.map((r) => ({ q: r.q.value.split('/').pop(), title: r.qLabel?.value, about: r.qDescription?.value || '', file: fileOf(r.video.value), image: r.image ? fileOf(r.image.value) : '',
    year: +r.year?.value || 0, minutes: +r.minutes?.value || 0, genres: r.genres?.value || '', langs: r.langs?.value || '', directors: r.directors?.value || '' }))
    .filter((f) => f.title && !/^Q\d+$/.test(f.title) && f.file && isSuitable(f));
  const videos = await details([...new Set(list.map((f) => f.file))], getJson);
  const posters = await details([...new Set(list.map((f) => f.image).filter(Boolean))], getJson);
  const films = [], seen = new Set();
  for (const f of list) {
    const v = videos.get(f.file);
    if (!v || !/^(?:video|application\/ogg)/.test(v.mime) || seen.has(f.q)) continue;
    const licence = v.extmetadata?.LicenseShortName?.value || '';
    if (!isOpenLicence(licence)) continue;
    const seconds = Math.round(v.duration || 0);
    // A clip much shorter than the stated running time is not the film.
    if (seconds < 60 || (f.minutes > 5 && seconds < f.minutes * 60 * 0.6)) continue;
    const p = posters.get(f.image);
    const posterOk = p && isOpenLicence(p.extmetadata?.LicenseShortName?.value || '');
    seen.add(f.q);
    films.push({ q: f.q, title: f.title, year: f.year, about: strip(f.about).slice(0, 200), duration: seconds, genres: f.genres.split('|').filter(Boolean).slice(0, 4),
      langs: f.langs.split('|').filter(Boolean).slice(0, 3), directors: f.directors.split('|').filter(Boolean).slice(0, 3), file: f.file, url: plain(v.url), w: v.width, h: v.height,
      art: plain((posterOk && p.thumburl) || v.thumburl || ''), poster: !!posterOk, licence, licenceUrl: v.extmetadata?.LicenseUrl?.value || '', credit: strip(v.extmetadata?.Artist?.value).slice(0, 160) });
  }
  return films.sort((a, b) => (a.year || 9999) - (b.year || 9999));
}

/** Smaller versions and captions for one film, fetched when it is opened. */
export async function filmSources(file, getJson) {
  const res = await getJson(`${COMMONS}&action=query&prop=videoinfo&viprop=url|derivatives|timedtext&titles=${encodeURIComponent('File:' + file)}`);
  const info = res.query?.pages?.[0]?.videoinfo?.[0];
  if (!info) return { qualities: [], captions: [] };
  const height = (d) => +(/(\d+)p/.exec(d.transcodekey || d.shorttitle || '')?.[1] || d.height || 0);
  const qualities = (info.derivatives || []).filter((d) => /^video\//.test(d.type) && d.src).map((d) => ({ url: d.src, type: d.type, height: height(d), original: !d.transcodekey }));
  const captions = (info.timedtext || []).filter((t) => t.src).map((t) => ({ url: t.src, lang: t.srclang, label: t.label || t.srclang }));
  return { qualities, captions };
}
