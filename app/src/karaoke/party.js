// Optional phone control for the singer queue on the same Wi-Fi.
// The native shell runs the small server. This module owns the rules:
// a random pairing code that expires, host approval for each phone, and size limits.
import { on, emit } from '../core/bus.js';
import { native } from '../core/native.js';
import { state } from '../core/state.js';
import { page } from './party-page.js';

export const LIFETIME = 4 * 3600e3, MAX_GUESTS = 20, MAX_PENDING = 10;

/** Request handling without any network code, so it can be tested directly. */
export class Party {
  constructor({ token, now = () => Date.now(), songs, queue, add, ask }) {
    Object.assign(this, { token, now, songs, queue, add, ask });
    this.expires = now() + LIFETIME;
    this.guests = new Map();
  }

  handle({ path, method, token, guest, body = {} }) {
    if (this.closed || this.now() > this.expires) return { status: 410, error: 'expired' };
    if (typeof token !== 'string' || token !== this.token) return { status: 401, error: 'pairing' };
    if (path === '/api/join' && method === 'POST') {
      const name = String(body.name || '').trim().slice(0, 24);
      if (!name || !/^[a-z0-9]{12,40}$/.test(guest || '')) return { status: 400, error: 'name' };
      const known = this.guests.get(guest);
      if (known) return { status: 200, data: { state: known.state } };
      if (this.guests.size >= MAX_GUESTS || [...this.guests.values()].filter((g) => g.state === 'waiting').length >= MAX_PENDING) return { status: 429, error: 'full' };
      const g = { id: guest, name, state: 'waiting' };
      this.guests.set(guest, g);
      this.ask(g, (ok) => { g.state = ok ? 'approved' : 'refused'; });
      return { status: 200, data: { state: g.state } };
    }
    const g = this.guests.get(guest);
    if (!g) return { status: 403, error: 'join' };
    if (path === '/api/state' && method === 'GET') return { status: 200, data: g.state === 'approved' ? { state: g.state, queue: this.queue(), songs: this.songs() } : { state: g.state } };
    if (g.state !== 'approved') return { status: 403, error: g.state };
    if (path === '/api/add' && method === 'POST') {
      if (this.queue().filter((q) => q.singer === g.name).length >= 5) return { status: 429, error: 'limit' };
      return this.add(String(body.song || ''), g.name) ? { status: 200, data: { ok: true } } : { status: 404, error: 'song' };
    }
    return { status: 404, error: 'path' };
  }
}

export let party = null;
let off = null;
export const partySupported = () => native.has('party');

export async function startParty(deps) {
  if (state.prefs.localOnly) throw Error('Local-only mode is on');
  await stopParty();
  const token = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  party = new Party({ token, ...deps });
  off = on('native:party', (req) => {
    const res = party ? party.handle(req) : { status: 410, error: 'expired' };
    native.tell('partyReply', { request: req.request, status: res.status, body: JSON.stringify(res.data || { error: res.error }) });
  });
  try { party.url = (await native.ask('partyStart', { page, seconds: LIFETIME / 1000 })) + '#' + token; } catch (err) { await stopParty(); throw err; }
  party.timer = setTimeout(stopParty, LIFETIME);
  emit('party');
  return party;
}
export async function stopParty() {
  if (!party) return;
  clearTimeout(party.timer); party.closed = true; party = null; off?.();
  await native.ask('partyStop').catch(() => {});
  emit('party');
}
