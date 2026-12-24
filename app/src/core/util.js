// Stable IDs. Same hash as Pulse TV 3.0 so favourites and saved files keep matching.
export function hashId(str) {
  let a = 17, b = 7;
  for (let i = 0; i < str.length; i++) {
    a = Math.imul(a ^ str.charCodeAt(i), 16777619);
    b = Math.imul(b + str.charCodeAt(i), 31);
  }
  return 'u' + (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, '0')).join('');

/** Case- and accent-insensitive text used for matching. */
export const fold = (s) => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
export const matches = (haystack, query) => {
  const h = fold(haystack);
  return fold(query).split(/\s+/).filter(Boolean).every((w) => h.includes(w));
};

/** Title key for comparing the same song or channel across sources. */
export const titleKey = (s) => fold(s).replace(/\([^)]*\)|\[[^\]]*\]|\b(?:hd|fhd|uhd|sd|official|lyrics?|remaster(?:ed)?)\b/g, '').replace(/[^\p{L}\p{N}]/gu, '');

export function shuffle(list, random = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function clock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '–:––';
  const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0');
}

export function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/** Collapses concurrent calls into one shared promise. */
export function singleFlight(fn) {
  let pending = null;
  return (...args) => (pending ??= Promise.resolve().then(() => fn(...args)).finally(() => { pending = null; }));
}
