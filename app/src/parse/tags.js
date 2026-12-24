// Reads titles, artwork and lyrics from the listener's own audio files.
const latin = new TextDecoder('windows-1252'), utf8 = new TextDecoder('utf-8');
const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const syncsafe = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));
const first = (s) => s.split('\0').filter(Boolean)[0]?.trim() || '';
const MAX_ART = 3e6;

function decodeText(enc, bytes) {
  if (enc === 3) return utf8.decode(bytes);
  if (enc === 1 || enc === 2) {
    const be = enc === 2 || (bytes[0] === 0xfe && bytes[1] === 0xff);
    return new TextDecoder(be ? 'utf-16be' : 'utf-16le').decode(bytes).replace(/^\uFEFF/, '');
  }
  return latin.decode(bytes);
}
// Skips a terminated string and returns the offset after it.
function skipString(b, i, wide) {
  if (!wide) { while (i < b.length && b[i]) i++; return i + 1; }
  while (i + 1 < b.length && (b[i] || b[i + 1])) i += 2;
  return i + 2;
}

function id3(b) {
  const v = b[3], end = Math.min(b.length, 10 + syncsafe(b, 6)), out = {};
  const names = { TIT2: 'title', TPE1: 'artist', TALB: 'album', TPE2: 'albumArtist', TRCK: 'track', TCON: 'genre', TYER: 'year', TDRC: 'year', TT2: 'title', TP1: 'artist', TAL: 'album', TRK: 'track', TCO: 'genre', TYE: 'year' };
  const head = v === 2 ? 6 : 10, idLen = v === 2 ? 3 : 4;
  let i = 10;
  if (v > 2 && b[5] & 0x40) i += v === 4 ? syncsafe(b, 10) : u32(b, 10) + 4;
  while (i + head < end && b[i]) {
    const id = ascii(b, i, idLen);
    const size = v === 2 ? (b[i + 3] << 16) | (b[i + 4] << 8) | b[i + 5] : v === 4 ? syncsafe(b, i + 4) : u32(b, i + 4);
    const at = i + head;
    if (size <= 0 || at + size > b.length) break;
    const f = b.subarray(at, at + size), wide = f[0] === 1 || f[0] === 2;
    if (names[id]) out[names[id]] ||= first(decodeText(f[0], f.subarray(1)));
    else if ((id === 'USLT' || id === 'ULT') && !out.lyrics) out.lyrics = decodeText(f[0], f.subarray(skipString(f, 4, wide))).replace(/\0+$/, '');
    else if ((id === 'APIC' || id === 'PIC') && !out.art && size < MAX_ART) {
      let p, mime;
      if (id === 'PIC') { mime = ascii(f, 1, 3) === 'PNG' ? 'image/png' : 'image/jpeg'; p = 5; }
      else { p = skipString(f, 1, false); mime = latin.decode(f.subarray(1, p - 1)); p++; }
      p = skipString(f, p, wide);
      if (/^image\/(png|jpe?g|webp|gif)$/i.test(mime)) out.art = { mime, bytes: f.slice(p) };
    }
    i = at + size;
  }
  return out;
}

function comments(b, i, out) {
  const names = { TITLE: 'title', ARTIST: 'artist', ALBUM: 'album', ALBUMARTIST: 'albumArtist', TRACKNUMBER: 'track', GENRE: 'genre', DATE: 'year', LYRICS: 'lyrics', UNSYNCEDLYRICS: 'lyrics' };
  i += 4 + u32le(b, i);
  let n = u32le(b, i); i += 4;
  while (n-- > 0 && i + 4 <= b.length) {
    const len = u32le(b, i); i += 4;
    if (i + len > b.length) break;
    const s = utf8.decode(b.subarray(i, i + len)), eq = s.indexOf('='), k = names[s.slice(0, eq).toUpperCase()];
    if (k) out[k] ||= s.slice(eq + 1).trim();
    i += len;
  }
}

function flac(b) {
  const out = {};
  for (let i = 4, last = false; !last && i + 4 <= b.length;) {
    last = !!(b[i] & 0x80);
    const type = b[i] & 0x7f, size = (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3], at = i + 4;
    if (at + size > b.length) break;
    if (type === 0) {
      const rate = (b[at + 10] << 12) | (b[at + 11] << 4) | (b[at + 12] >> 4);
      const total = (b[at + 13] & 15) * 2 ** 32 + u32(b, at + 14);
      if (rate) out.duration = total / rate;
    } else if (type === 4) comments(b, at, out);
    else if (type === 6 && size < MAX_ART) {
      let p = at + 4; const ml = u32(b, p); const mime = ascii(b, p + 4, Math.min(ml, 40)); p += 4 + ml;
      p += 4 + u32(b, p) + 16; const len = u32(b, p);
      if (/^image\//.test(mime)) out.art ||= { mime, bytes: b.slice(p + 4, p + 4 + len) };
    }
    i = at + size;
  }
  return out;
}

function mp4(b) {
  const out = {}, names = { '\xa9nam': 'title', '\xa9ART': 'artist', '\xa9alb': 'album', aART: 'albumArtist', '\xa9gen': 'genre', '\xa9day': 'year', '\xa9lyr': 'lyrics' };
  const walk = (i, end, depth) => {
    while (i + 8 <= end) {
      const size = u32(b, i), type = ascii(b, i + 4, 4);
      if (size < 8 || i + size > end) return;
      if (['moov', 'udta', 'ilst'].includes(type)) walk(i + 8, i + size, depth + 1);
      else if (type === 'meta') walk(i + 12, i + size, depth + 1);
      else if (depth >= 3 && ascii(b, i + 12, 4) === 'data') {
        const data = b.subarray(i + 24, i + 8 + u32(b, i + 8));
        if (names[type]) out[names[type]] ||= utf8.decode(data).trim();
        else if (type === 'trkn') out.track ||= String((data[2] << 8) | data[3]);
        else if (type === 'covr' && data.length < MAX_ART) out.art ||= { mime: data[0] === 0x89 ? 'image/png' : 'image/jpeg', bytes: data.slice() };
      }
      i += size;
    }
  };
  walk(0, b.length, 0);
  return out;
}

export function readTags(bytes) {
  try {
    if (ascii(bytes, 0, 3) === 'ID3') return id3(bytes);
    if (ascii(bytes, 0, 4) === 'fLaC') return flac(bytes);
    if (ascii(bytes, 4, 4) === 'ftyp') return mp4(bytes);
    if (ascii(bytes, 0, 4) === 'OggS') {
      for (const [mark, skip] of [['OpusTags', 8], ['\x03vorbis', 7]]) {
        const at = indexOf(bytes, mark);
        if (at >= 0) { const out = {}; comments(bytes, at + skip, out); return out; }
      }
    }
  } catch { /* damaged tags are not fatal */ }
  return {};
}
function indexOf(b, s) {
  outer: for (let i = 0; i < Math.min(b.length, 65536) - s.length; i++) {
    for (let j = 0; j < s.length; j++) if (b[i + j] !== s.charCodeAt(j)) continue outer;
    return i;
  }
  return -1;
}

/** Reads the start of a file, or all of an MP4 whose index sits at the end. */
export async function tagsFromFile(file) {
  let head = new Uint8Array(await file.slice(0, 1.5e6).arrayBuffer());
  if (ascii(head, 0, 3) === 'ID3') {
    const need = 10 + syncsafe(head, 6);
    if (need > head.length && need < 2e7) head = new Uint8Array(await file.slice(0, need).arrayBuffer());
  } else if (ascii(head, 4, 4) === 'ftyp' && file.size < 6e7) head = new Uint8Array(await file.arrayBuffer());
  const tags = readTags(head);
  if (!tags.title) {
    const base = file.name.replace(/\.[a-z\d]{2,5}$/i, ''), cut = base.indexOf(' - ');
    tags.title = cut > 0 ? base.slice(cut + 3) : base;
    if (cut > 0) tags.artist ||= base.slice(0, cut);
  }
  tags.track = parseInt(tags.track, 10) || 0;
  tags.year = /\d{4}/.exec(tags.year || '')?.[0] || '';
  return tags;
}
