// UltraStar TXT reader, written from the published format description.
const TYPES = { ':': 'normal', '*': 'golden', R: 'rap', G: 'goldenRap', F: 'freestyle' };
const number = (s) => parseFloat(String(s ?? '').replace(',', '.'));

export function decodeChart(bytes) {
  let text = new TextDecoder('utf-8').decode(bytes);
  const enc = /^#ENCODING:\s*(\S+)/im.exec(text)?.[1]?.toUpperCase();
  const label = { CP1252: 'windows-1252', CP1250: 'windows-1250' }[enc] || (text.includes('\uFFFD') ? 'windows-1252' : '');
  if (label) text = new TextDecoder(label).decode(bytes);
  return text.replace(/^\uFEFF/, '');
}

export function parseUltrastar(text) {
  if (text.length > 2e6) throw Error('This chart is too large.');
  const tags = {}, voices = {};
  let voice = 'P1', offset = 0, line = null;
  const relative = () => /^yes$/i.test(tags.RELATIVE || '');
  const lines = () => (voices[voice] ??= []);
  const open = () => { line = { notes: [] }; lines().push(line); };
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const row = raw.trimStart();
    if (!row.trim()) continue;
    if (row[0] === '#') {
      const i = row.indexOf(':');
      if (i > 0) { const v = row.slice(i + 1).trim(); if (v) tags[row.slice(1, i).trim().toUpperCase()] = v; }
      continue;
    }
    if (/^E\s*$/.test(row)) break;
    const p = /^P\s*([1-9])/.exec(row);
    if (p) { voice = 'P' + p[1]; offset = 0; line = null; continue; }
    if (row[0] === '-') {
      const [a, b] = row.slice(1).trim().split(/\s+/).map(Number);
      if (line) line.breakAt = a + offset;
      if (relative()) offset += Number.isFinite(b) ? b : a;
      line = null;
      continue;
    }
    const m = /^(\S)\s+(-?\d+)\s+(\d+)\s+(-?\d+) ?(.*)$/.exec(row);
    if (!m || !TYPES[m[1]]) continue;
    if (!line) open();
    line.notes.push({ type: TYPES[m[1]], beat: +m[2] + offset, length: Math.max(0, +m[3]), pitch: +m[4], text: m[5] });
  }
  const bpm = number(tags.BPM);
  if (!(bpm > 0)) throw Error('The chart has no valid BPM.');
  const gap = (number(tags.GAP) || 0) / 1000, perBeat = 60 / (bpm * 4);
  const parts = Object.entries(voices).map(([id, ls]) => ({
    id, name: tags[id] || tags['DUETSINGER' + id] || '',
    lines: ls.filter((l) => l.notes.length).map((l) => {
      const notes = l.notes.sort((a, b) => a.beat - b.beat).map((n) => ({ ...n, start: gap + n.beat * perBeat, end: gap + (n.beat + n.length) * perBeat }));
      return { notes, start: notes[0].start, end: Math.max(...notes.map((n) => n.end)), text: notes.map((n) => (n.text === '~' ? '' : n.text.replace(/^~/, ''))).join('').trim() };
    }),
  })).filter((v) => v.lines.length);
  if (!parts.length) throw Error('The chart has no notes.');
  return {
    title: tags.TITLE || '', artist: tags.ARTIST || '', language: tags.LANGUAGE || '', year: tags.YEAR || '',
    audio: tags.AUDIO || tags.MP3 || '', instrumental: tags.INSTRUMENTAL || '', video: tags.VIDEO || '', cover: tags.COVER || '',
    startAt: number(tags.START) || 0, endAt: (number(tags.END) || 0) / 1000,
    bpm, gap, perBeat, parts, duet: parts.length > 1,
  };
}
