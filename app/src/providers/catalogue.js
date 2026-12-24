// Bundled directories. Reading them makes no network request.
import { hashId } from '../core/util.js';
import { channel, dedupe } from '../parse/m3u.js';

const bundled = (id) => { try { return JSON.parse(document.getElementById('data-' + id)?.textContent || '[]'); } catch { return []; } };
const memo = (fn) => { let v; return () => (v ??= fn()); };

const MY = (id, title, genre, lang, tvg, page, url) => ({ id, kind: 'tv', title, genres: [genre], lang, tvg: title.replace(/\s/g, '') + '.my', number: tvg, page, url, country: 'MY', provider: 'malaysia' });
const rtm = 'https://rtmklik.rtm.gov.my/live/', tonton = 'https://browse.tonton.com.my/live/';
/** Malaysian channels. Entries without a direct feed open the broadcaster's own page. IDs match 3.0. */
export const malaysia = [
  MY('tv1', 'TV1', 'News', 'Malay', '101', rtm + 'tv1'), MY('tv2', 'TV2', 'Entertainment', 'Multilingual', '102', rtm + 'tv2'),
  MY('tv3', 'TV3', 'Entertainment', 'Malay', '103', tonton + 'tv3'), MY('8tv', '8TV', 'Entertainment', 'Mandarin', '108', tonton + '8tv'),
  MY('tv9', 'TV9', 'Entertainment', 'Malay', '109', tonton + 'tv9'), MY('ntv', 'NTV7', 'Entertainment', 'Multilingual', '107', tonton + 'ntv7'),
  MY('okey', 'TV Okey', 'Entertainment', 'Multilingual', '110', rtm + 'tvokey'), MY('sukan', 'Sukan RTM', 'Sports', 'Malay', '111', rtm + 'sukanrtm'),
  MY('tv6', 'TV6', 'Entertainment', 'Malay', '113', rtm + 'tv6'), MY('brtm', 'Berita RTM', 'News', 'Malay', '123', rtm + 'beritartm'),
  MY('awani', 'Astro Awani', 'News', 'Malay', '', 'https://www.astroawani.com/video-terkini'), MY('bernama', 'Bernama TV', 'News', 'Multilingual', '121', 'https://www.bernama.com/tv/'),
  MY('tvs', 'TVS', 'General', 'Multilingual', '122', 'https://www.tvstv.my/', 'https://stream2.smg.my/live/tvs_1080p2628kbs/index.m3u8'),
  MY('hijrah', 'TV AlHijrah', 'Religious', 'Malay', '114', 'https://tvalhijrah.com/', 'https://172048-castr.akamaized.net/61e0e9a88ecf869e0a595bfa/live_feb292e0f94c11edbc052354c95d3ff1/index.m3u8'),
  MY('awesome', 'Awesome TV', 'Entertainment', 'Malay', '112', 'https://awesometv.my/', 'https://222861.global.ssl.fastly.net/6698cc14fa04165068a80345/live_e5f0c8504d8b11efbacf2feeebc6c76f/index.m3u8'),
  MY('maah', 'Maah TV', 'General', 'Malay', '', '', 'https://hls.maahtv.live/hls/stream.m3u8'),
];

/** 3.0 gave directory channels IDs based on the guide ID. Keep them so favourites survive. */
export function directoryRows(rows) {
  const seen = new Set();
  return dedupe(rows.map(([tvg, name, genres, url]) => {
    let id = 'd' + hashId(tvg || url);
    if (seen.has(id)) id += '_' + hashId(url);
    seen.add(id);
    return { ...channel({ name, url, tvg, group: genres.join(';'), listId: 'iptv-org' }), id };
  }));
}
export const directory = memo(() => directoryRows(bundled('channels')));

const rtmRadio = (id, title, lang, key) => ({ id, kind: 'radio', title, lang, genres: ['Music'], country: 'MY', area: 'Kuala Lumpur', provider: 'rtm', url: `https://playerservices.streamtheworld.com/api/livestream-redirect/${key}_FMAAC.aac` });
export const radio = memo(() => [
  rtmRadio('nasional', 'Nasional FM', 'Malay', 'NASIONAL'), rtmRadio('traxx', 'Traxx FM', 'English', 'TRAXX'), rtmRadio('ai', 'Ai FM', 'Mandarin', 'AI'), rtmRadio('minnal', 'Minnal FM', 'Tamil', 'MINNAL'),
  ...bundled('radio').map(([title, country, area, lang, format, url]) => ({ id: 'fm' + hashId(url), kind: 'radio', title, country, area, lang: lang.split(',')[0], genres: [format || 'Radio'], url, provider: 'radio-browser' })),
]);

export const filmItem = (f) => ({
  id: 'wd' + f.q, kind: 'film', title: f.title, subtitle: f.directors.join(', '), year: f.year || '', duration: f.duration, genres: f.genres, lang: f.langs.join(', '),
  about: f.about, art: f.art, poster: f.poster, url: f.url, file: f.file, rights: f.licence, rightsUrl: f.licenceUrl, credit: f.credit,
  page: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f.file.replace(/ /g, '_')), provider: 'commons',
});
export const films = memo(() => bundled('films').map(filmItem));

export const store = memo(() => Object.entries(bundled('store')).flatMap(([group, rows]) => rows.map(([title, year, genre, creator, page, art]) => ({
  id: 'st' + hashId(page), kind: 'listing', title, year, genres: [genre], subtitle: creator, page, art, series: group !== 'Movies', provider: 'store' }))));
