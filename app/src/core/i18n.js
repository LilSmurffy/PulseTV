// English text doubles as the key. Missing Malay entries fail the test suite.
import { ms } from './ms.js';
import { state } from './state.js';

export const language = () => state.prefs.language || (/^(ms|id)\b/i.test(navigator.language || '') ? 'ms' : 'en');
const ONE = { 'Your queue, {n} tracks': 'Your queue, {n} track', '{n} tracks': '{n} track', '{n} videos': '{n} video', '{n} karaoke songs': '{n} karaoke song', '{n} lyrics': 'lyrics for {n} track', '{n} captions': 'captions for {n} video', '{n} channels': '{n} channel', '{n} stations': '{n} station', '{n} films': '{n} film', '{n} films found': '{n} film found', '{n} channels added': '{n} channel added', '{n} programmes added': '{n} programme added', '{n} addresses since the app opened': '{n} address since the app opened' };
export function t(text, vars) {
  const s = language() === 'ms' ? ms[text] || text : (String(vars?.n) === '1' && ONE[text]) || text;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : s;
}
/** Wikidata genre labels, shortened: "drama film" → "Drama". */
export const genreName = (g) => { const s = g.replace(/ film$/, ''); return t(s[0].toUpperCase() + s.slice(1)); };
export const locale = () => (language() === 'ms' ? 'ms-MY' : 'en-GB');
export const num = (n) => new Intl.NumberFormat(locale()).format(n);
export const time = (ms_) => new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms_);
export const day = (ms_) => new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short' }).format(ms_);
const regions = {};
export function countryName(code) {
  if (!code) return t('Other');
  try { return (regions[locale()] ??= new Intl.DisplayNames([locale()], { type: 'region' })).of(code) || code; } catch { return code; }
}
export function minutes(sec) { const m = Math.max(1, Math.round(sec / 60)); return m < 60 ? t('{n} min', { n: m }) : t('{h} h {m} min', { h: Math.floor(m / 60), m: m % 60 }); }
