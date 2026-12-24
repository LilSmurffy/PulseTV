import test from 'node:test';
import assert from 'node:assert/strict';
import { parseM3u, dedupe, writeM3u } from '../../app/src/parse/m3u.js';
import { parseXmltv, xmltvTime, nowNext } from '../../app/src/parse/xmltv.js';
import { parseLrc, activeLine, srtToVtt } from '../../app/src/parse/lyrics.js';
import { parseUltrastar, decodeChart } from '../../app/src/parse/ultrastar.js';
import { readTags } from '../../app/src/parse/tags.js';
import { safeUrl, isPrivateHost } from '../../app/src/core/url.js';
import { md5 } from '../../app/src/providers/md5.js';
import { isOpenLicence, findFilms } from '../../app/src/providers/films-query.js';

test('M3U: reads attributes, commas in names, and skips what cannot play', () => {
  const r = parseM3u(`#EXTM3U url-tvg="https://g.example/epg.xml"
#EXTINF:-1 tvg-id="One.my@SD" tvg-logo="https://a.example/l.png" group-title="News;Talk",One, the channel (720p) [Geo-blocked]
https://a.example/one.m3u8
#EXTINF:-1,Plain
http://b.example/two.m3u8
#EXTINF:-1 http-user-agent="x",Header
https://b.example/three.m3u8
#EXTVLCOPT:http-referrer=https://x
https://b.example/four.m3u8
#EXTINF:-1,Dash
https://b.example/five.mpd
https://a.example/bare.m3u8`);
  assert.equal(r.channels.length, 2);
  assert.equal(r.skipped, 4);
  assert.equal(r.guideUrl, 'https://g.example/epg.xml');
  const [c, bare] = r.channels;
  assert.deepEqual([c.title, c.country, c.quality, c.note, c.genres], ['One, the channel', 'MY', '720p', 'Geo-blocked', ['News', 'Talk']]);
  assert.equal(bare.title, 'a.example');
});
test('M3U: refuses non-lists, single manifests and scripts', () => {
  assert.throws(() => parseM3u('<html>'), /No supported/);
  assert.throws(() => parseM3u('#EXTM3U\n#EXT-X-TARGETDURATION:4\na.ts'), /single video/);
  assert.throws(() => parseM3u('#EXTINF:-1,x\njavascript:alert(1)'), /No supported/);
});
test('M3U: 10,000 entries parse quickly', () => {
  const text = '#EXTM3U\n' + Array.from({ length: 10000 }, (_, i) => `#EXTINF:-1 tvg-id="C${i}.my" group-title="G${i % 20}",Channel ${i}\nhttps://x.example/${i}.m3u8`).join('\n');
  const t = performance.now(), r = parseM3u(text);
  assert.equal(r.channels.length, 10000);
  assert.ok(performance.now() - t < 1500);
});
test('Duplicates of one station become alternates; different names stay apart', () => {
  const { channels } = parseM3u('#EXTINF:-1 tvg-id="A.my@SD",A\nhttps://a.example/1\n#EXTINF:-1 tvg-id="A.my@HD",A\nhttps://a.example/2\n#EXTINF:-1 tvg-id="A.my",A Extra\nhttps://a.example/3');
  const d = dedupe(channels);
  assert.equal(d.length, 2);
  assert.deepEqual(d[0].alternates, ['https://a.example/2']);
});
test('Playlist export strips line breaks', () => {
  assert.equal(writeM3u('Mix\n#x', [{ title: 'T', artist: 'A\nB', duration: 61.4, fileName: 'a.mp3' }]), '#EXTM3U\n#PLAYLIST:Mix #x\n#EXTINF:61,A B - T\na.mp3\n');
});
test('XMLTV: offsets, aliases, entities, now and next', () => {
  assert.equal(xmltvTime('20260101080000 +0800'), Date.UTC(2026, 0, 1));
  const now = Date.UTC(2026, 0, 1, 1);
  const xml = `<?xml version="1.0"?><tv><channel id="x1"><display-name>TV1</display-name></channel>
<programme start="20260101080000 +0800" stop="20260101100000 +0800" channel="x1"><title lang="ms">Berita &amp; Cuaca</title><desc>&#65;</desc></programme>
<programme start="20260101100000 +0800" stop="20260101110000 +0800" channel="x1"><title>Next</title></programme></tv>`;
  const { guide } = parseXmltv(xml, [{ id: 'tv1', title: 'TV1', tvg: 'TV1.my' }], { now });
  assert.equal(guide.tv1[0].title, 'Berita & Cuaca');
  assert.equal(guide.tv1[0].about, 'A');
  const nn = nowNext(guide.tv1, now);
  assert.deepEqual([nn.now.title, nn.next.title], ['Berita & Cuaca', 'Next']);
  assert.throws(() => parseXmltv('<!DOCTYPE tv [<!ENTITY a "b">]><tv></tv>', []), /unsupported/);
});
test('LRC: offset, repeated stamps, word timing', () => {
  const l = parseLrc('[offset:500]\n[00:10.50][00:20.5]Again\n[00:12.00]<00:12.00>Hel<00:12.50>lo');
  assert.deepEqual(l.map((x) => [x.start, x.text]), [[10, 'Again'], [11.5, 'Hello'], [20, 'Again']]);
  assert.equal(l[1].words[1].start, 12);
  assert.deepEqual([activeLine(l, 9), activeLine(l, 10), activeLine(l, 15), activeLine(l, 99)], [-1, 0, 1, 2]);
});
test('SRT becomes WebVTT', () => assert.match(srtToVtt('1\r\n00:00:01,500 --> 00:00:02,000\r\n<font color="x">Hi</font>'), /^WEBVTT\n\n1\n00:00:01\.500 --> 00:00:02\.000\nHi/));
test('UltraStar: beat timing follows BPM × 4 and GAP', () => {
  const s = parseUltrastar('#TITLE:T\n#ARTIST:A\n#BPM:15\n#GAP:1000\n: 0 2 0 Hel\n* 2 2 4 lo\n- 6\nF 8 1 0 yeah\nE\n: 99 1 0 ignored');
  assert.equal(s.perBeat, 1);
  assert.deepEqual(s.parts[0].lines.map((l) => [l.start, l.end, l.text]), [[1, 5, 'Hello'], [9, 10, 'yeah']]);
});
test('UltraStar: duets, relative mode and legacy encoding', () => {
  const d = parseUltrastar('#BPM:15\n#P1:Ann\n#P2:Bo\nP1\n: 0 1 0 a\nP2\n: 4 1 0 b\nE');
  assert.deepEqual(d.parts.map((p) => [p.name, p.lines[0].start]), [['Ann', 0], ['Bo', 4]]);
  const r = parseUltrastar('#BPM:15\n#RELATIVE:yes\n: 0 1 0 a\n- 2 4\n: 1 1 0 b\nE');
  assert.equal(r.parts[0].lines[1].start, 5);
  assert.match(decodeChart(new Uint8Array([35, 84, 73, 84, 76, 69, 58, 0xe9])), /é/);
  assert.throws(() => parseUltrastar(': 0 1 0 a'), /BPM/);
});
test('ID3v2.3 tags, lyrics and artwork', () => {
  const frame = (id, body) => [...id].map((c) => c.charCodeAt(0)).concat([0, 0, body.length >> 8, body.length & 255, 0, 0], body);
  const str = (s) => [...s].map((c) => c.charCodeAt(0));
  const body = [...frame('TIT2', [3, ...str('Song')]), ...frame('TPE1', [3, ...str('Artist')]), ...frame('USLT', [3, ...str('eng'), 0, ...str('[00:01.00]La')]), ...frame('APIC', [0, ...str('image/png'), 0, 3, 0, 1, 2, 3])];
  const t = readTags(new Uint8Array([73, 68, 51, 3, 0, 0, 0, 0, body.length >> 7, body.length & 127, ...body]));
  assert.deepEqual([t.title, t.artist, t.lyrics, [...t.art.bytes]], ['Song', 'Artist', '[00:01.00]La', [1, 2, 3]]);
  assert.deepEqual(readTags(new Uint8Array([73, 68, 51, 3, 0, 0, 0, 0, 127, 127, 84])), {});
});
test('Addresses: HTTPS anywhere, HTTP only for a chosen home server', () => {
  assert.equal(safeUrl('http://example.com/a'), '');
  assert.equal(safeUrl('http://192.168.1.4:8096/'), '');
  assert.equal(safeUrl('http://192.168.1.4:8096/', { allowLan: true }), 'http://192.168.1.4:8096/');
  assert.equal(safeUrl('http://evil.com/', { allowLan: true }), '');
  assert.equal(safeUrl('https://user:pw@example.com/'), '');
  assert.ok(isPrivateHost('nas.local') && !isPrivateHost('10.example.com'.replace('10.', 'ten.')));
});
test('MD5 matches the published vectors', () => {
  assert.equal(md5(''), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(md5('message digest'), 'f96b697d7cb7938d525a2f31aaf161d0');
  assert.equal(md5('1234567890'.repeat(8)), '57edf4a22be3c955ac49da2e2107b67a');
});
test('Licences: only open terms pass', () => {
  for (const ok of ['Public domain', 'CC0', 'CC BY 4.0', 'CC BY-SA 3.0', 'PD-US']) assert.ok(isOpenLicence(ok), ok);
  for (const no of ['CC BY-NC 4.0', 'CC BY-ND 2.0', 'CC BY-NC-SA 3.0', 'Fair use', '', 'Copyrighted']) assert.ok(!isOpenLicence(no), no);
});
test('Films: trailers, closed licences and changed responses are left out', async () => {
  const row = (q, file, minutes) => ({ q: { value: 'http://www.wikidata.org/entity/' + q }, qLabel: { value: 'Film ' + q }, video: { value: 'http://commons.wikimedia.org/wiki/Special:FilePath/' + file }, minutes: { value: minutes } });
  const page = (file, duration, lic) => ({ title: 'File:' + file, imageinfo: [{ url: 'https://u.example/' + file, mime: 'video/webm', duration, thumburl: 'https://u.example/t.jpg', extmetadata: { LicenseShortName: { value: lic } } }] });
  const getJson = async (url) => (url.includes('sparql') ? { results: { bindings: [row('Q1', 'A.webm', 60), row('Q2', 'B.webm', 60), row('Q3', 'C.webm', 60)] } }
    : { query: { pages: [page('A.webm', 3600, 'Public domain'), page('B.webm', 90, 'Public domain'), page('C.webm', 3600, 'CC BY-NC 4.0')] } });
  assert.deepEqual((await findFilms(getJson)).map((f) => f.q), ['Q1']);
  await assert.rejects(findFilms(async () => ({ unexpected: true })));
});
