// The only place the app starts a network request.
import { state } from './state.js';
import { safeUrl, redact } from './url.js';
import { native } from './native.js';

export class NetError extends Error {
  constructor(code, message, status) { super(message); this.code = code; this.status = status; }
}

/** Destinations contacted in this session, shown under Settings → Privacy. */
export const contacted = new Map();

/** Call before any fetch or before handing an address to a media element. */
export function allow(url, { lan = false } = {}) {
  if (/^(?:blob|data):/.test(url)) return url;
  if (state.prefs.localOnly) throw new NetError('local-only', 'Local-only mode is on');
  const safe = safeUrl(url, { allowLan: lan });
  if (!safe) throw new NetError('address', 'Unsupported address');
  const host = new URL(safe).host;
  contacted.set(host, (contacted.get(host) || 0) + 1);
  return safe;
}

// AbortSignal.any is missing before Chrome 116 and Safari 17.4.
function anySignal(a, b) {
  if (!a) return b;
  if (AbortSignal.any) return AbortSignal.any([a, b]);
  const c = new AbortController(), stop = () => c.abort();
  for (const s of [a, b]) { if (s.aborted) stop(); s.addEventListener('abort', stop, { once: true }); }
  return c.signal;
}

async function readLimited(res, maxBytes) {
  if (+res.headers.get('content-length') > maxBytes) throw new NetError('size', 'The file is too large');
  if (!res.body?.getReader) {
    const text = await res.text();
    if (text.length > maxBytes) throw new NetError('size', 'The file is too large');
    return text;
  }
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let size = 0, out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    size += value.length;
    if (size > maxBytes) { reader.cancel(); throw new NetError('size', 'The file is too large'); }
    out += decoder.decode(value, { stream: true });
  }
}

export async function fetchText(url, { lan = false, maxBytes = 30e6, timeout = 20000, signal, method = 'GET', headers, body } = {}) {
  const safe = allow(url, { lan });
  const limit = AbortSignal.timeout(timeout);
  try {
    const res = await fetch(safe, {
      method, headers, body, referrerPolicy: 'no-referrer', credentials: 'omit', redirect: 'follow',
      signal: anySignal(signal, limit),
    });
    if (!res.ok) throw new NetError('http', `The server answered ${res.status}`, res.status);
    return await readLimited(res, maxBytes);
  } catch (err) {
    if (err instanceof NetError) throw err;
    if (signal?.aborted) throw new NetError('cancelled', 'Cancelled');
    if (limit.aborted) throw new NetError('timeout', 'The server took too long');
    // Browsers hide cross-origin refusals. A native shell can fetch the text for us.
    if (native.has('fetch')) return native.fetchText({ url: safe, method, headers, body, maxBytes, timeout });
    if (navigator.onLine === false) throw new NetError('offline', 'You are offline');
    throw new NetError('network', `Could not reach ${redact(safe)}`);
  }
}

export async function fetchJson(url, options) {
  const text = await fetchText(url, options);
  try { return JSON.parse(text); } catch { throw new NetError('format', 'Unexpected response from the server'); }
}
