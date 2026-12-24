// Every remote address passes through here before it is stored, fetched or played.
const PRIVATE = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|127\.)|^localhost$|\.local$|\.lan$|^\[?(?:::1|fe80:|f[cd][0-9a-f]{2}:)/i;

export const isPrivateHost = (host) => PRIVATE.test(host);

/**
 * Returns a normalised address or ''.
 * HTTPS is accepted anywhere. Plain HTTP is accepted only for a home server the user typed in.
 */
export function safeUrl(input, { base, allowLan = false } = {}) {
  try {
    const u = new URL(input, base);
    if (u.username || u.password || u.href.length > 5000) return '';
    if (u.protocol === 'https:') return u.href;
    if (allowLan && u.protocol === 'http:' && isPrivateHost(u.hostname)) return u.href;
  } catch { /* fall through */ }
  return '';
}

/** Removes query strings before an address is logged or shown in an error. */
export const redact = (url) => { try { const u = new URL(url); return u.origin + u.pathname; } catch { return 'address'; } };
