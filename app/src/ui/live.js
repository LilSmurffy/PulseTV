import { h, icon, fill } from './dom.js';
import { t, num, time, day, countryName } from '../core/i18n.js';
import { state, save } from '../core/state.js';
import { channels, lib, addList, removeList, channelById } from '../core/library.js';
import { matches, fold, singleFlight } from '../core/util.js';
import { nowNext } from '../parse/xmltv.js';
import { parseInBackground } from '../core/background.js';
import { fetchText, allow } from '../core/net.js';
import { player } from './player.js';
import { art, btn, chips, closeDialog, confirm, dialog, empty, field, iconBtn, menu, pickFiles, searchBox, toast, toggle, virtualList } from './components.js';
import { addChannels, enableProvider, mediaRow, playItem, subtitleOf } from './actions.js';
import { go } from './router.js';

const f = { q: '', country: '', genre: '', lang: '', view: 'all', list: '' };
let results = [], listEl, checking = null;
const FRESH = 30 * 60000;
const checkOf = (c) => { const r = state.checks[c.id]; return r && Date.now() - r.at < FRESH ? r.ok : undefined; };

export function filterChannels(all, { q, country, genre, lang, view, list }, { favourites = [], hideFailed, availableOnly, check = () => undefined } = {}) {
  const fav = new Set(favourites.map((x) => x.id));
  return all.filter((c) => c.kind !== 'radio' && (!country || c.country === country) && (!genre || c.genres.includes(genre)) && (!lang || c.lang === lang) && (!list || c.provider === list) &&
    (view !== 'saved' || fav.has(c.id)) && (!availableOnly || check(c) === true) && (!hideFailed || view === 'saved' || check(c) !== false) &&
    (!q || matches(`${c.title} ${c.genres.join(' ')} ${countryName(c.country)} ${c.tvg} ${c.number || ''}`, q)));
}

export function renderLive(root, params = {}) {
  if (params.country !== undefined) Object.assign(f, { q: '', genre: '', lang: '', view: 'all', list: '', country: params.country });
  if (params.genre) Object.assign(f, { q: '', country: '', lang: '', view: 'all', list: '', genre: params.genre });
  const all = channels();
  if (!all.length) {
    fill(root, h('h1', { class: 'pageTitle' }, t('Live TV')), empty('pic:tv', t('Bring your channels'), t('Add a playlist you are allowed to use, or browse public channels from around the world.'),
      btn(t('Add channels'), () => addChannels(), { kind: 'primary', icon: 'plus' }), btn(t('Browse worldwide channels'), async () => { await enableProvider('channels'); renderLive(root); }, { icon: 'globe' })));
    return;
  }
  const body = h('div');
  const pickers = h('div', { class: 'filters' });
  const paint = () => {
    results = filterChannels(all, f, { favourites: state.favourites, hideFailed: state.prefs.hideFailed, availableOnly: state.prefs.availableOnly, check: checkOf });
    fill(pickers, filterBtn('globe', t('Country'), f.country ? countryName(f.country) : '', () => pick('country')), filterBtn('grid', t('Genre'), f.genre, () => pick('genre')), all.some((c) => c.lang) ? filterBtn('language', t('Language'), f.lang, () => pick('lang')) : null,
      f.country || f.genre || f.lang || f.list ? h('button', { class: 'link', type: 'button', onclick: () => { Object.assign(f, { country: '', genre: '', lang: '', list: '' }); paint(); } }, t('Reset')) : null);
    fill(body, h('div', { class: 'listHead' }, h('span', {}, t('{n} channels', { n: num(results.length) }), state.prefs.availableOnly ? ' · ' + t('played recently') : ''),
      h('span', { class: 'row' }, iconBtn('check', t('Check these channels'), () => checkBatch(results, paint)), iconBtn('settings', t('Channel options'), () => options(paint)))),
    results.length ? (listEl = virtualList({ items: results, rowHeight: 76, label: t('Channels'), render: row, columns: (w) => Math.floor(w / 430) || 1 })) :
      f.view === 'saved' ? empty('heart', t('No saved channels here'), t('Tap the heart beside a channel to keep it here.')) : empty('search', t('No channels match'), t('Try another country or genre, or clear the search.'), btn(t('Reset'), () => { Object.assign(f, { q: '', country: '', genre: '', lang: '', view: 'all', list: '' }); renderLive(root); })));
  };
  const pick = (key) => {
    const counts = new Map();
    for (const c of filterChannels(all, { ...f, [key]: '' }, { favourites: state.favourites })) for (const v of key === 'genre' ? c.genres : [c[key]]) if (v) counts.set(v, (counts.get(v) || 0) + 1);
    const label = (v) => (key === 'country' ? countryName(v) : v), home = state.prefs.country || 'MY';
    const names = [...counts.keys()].sort((a, b) => (b === home) - (a === home) || label(a).localeCompare(label(b))), box = h('div', { class: 'menu tall' });
    const draw = (q = '') => fill(box, [['', t('All')], ...names.filter((v) => matches(label(v) + ' ' + v, q)).map((v) => [v, label(v)])].map(([v, l]) => h('button', { type: 'button', onclick: () => { f[key] = v; closeDialog(); paint(); } }, h('span', { class: 'grow' }, l), v ? h('small', {}, num(counts.get(v))) : null, f[key] === v ? icon('check', 'accent') : null)));
    draw(); dialog({ country: t('Country'), genre: t('Genre'), lang: t('Language') }[key], [searchBox(t('Search'), '', draw), box]);
  };
  const last = state.lastChannel;
  fill(root, h('div', { class: 'pageHead' }, h('h1', { class: 'pageTitle' }, t('Live TV')), iconBtn('calendar', t('TV guide'), () => guideView(root)), iconBtn('plus', t('Add channels'), () => addChannels())),
    last && player.item?.id !== last.id && last.kind === 'tv' ? h('button', { class: 'lastCh', type: 'button', onclick: () => playItem(channelById(last.id) || last, results) }, art(last, 'logo'), h('span', { class: 'grow' }, h('small', {}, t('Last channel')), h('b', {}, last.title)), icon('play', 'solid')) : null,
    searchBox(t('Search channels'), f.q, (q) => { f.q = q; paint(); }),
    chips([['all', t('All')], ['saved', t('Saved')], ...lib.lists.map((l) => ['list:' + l.id, l.name])], f.list ? 'list:' + f.list : f.view, (v) => { if (v.startsWith('list:')) { f.list = v.slice(5); f.view = 'all'; } else { f.view = v; f.list = ''; } paint(); }, t('Show')),
    pickers, body);
  paint();
}

const filterBtn = (ic, name, value, onclick) => h('button', { class: 'filter' + (value ? ' on' : ''), type: 'button', onclick, 'aria-label': `${name}: ${value || t('All')}` }, icon(ic), h('span', { class: 'cut' }, value || name), icon('down'));

function row(c) {
  const { now, next } = nowNext(state.guide[c.id]), ok = checkOf(c);
  const sub = now ? `${now.title} · ${t('until {time}', { time: time(now.stop) })}` : next ? `${time(next.start)} ${next.title}` : [subtitleOf(c), !c.url && t('Opens website')].filter(Boolean).join(' · ');
  const el = mediaRow(c, { queue: () => results.filter((x) => x.url), sub, extra: ok === undefined ? null : h('span', { class: 'dot ' + (ok ? 'ok' : 'bad'), title: ok ? t('Played recently') : t('Did not play recently') }) });
  if (now) el.querySelector('.grow').append(h('i', { class: 'prog', style: { '--v': (Date.now() - now.start) / (now.stop - now.start) } }));
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); schedule(c); });
  return el;
}

function options(paint) {
  dialog(t('Channel options'), [
    toggle(t('Only channels that played recently'), t('Based on playback on this device in the last 30 minutes.'), state.prefs.availableOnly, (v) => { state.prefs.availableOnly = v; save('prefs'); paint(); }),
    toggle(t('Hide channels that failed'), '', state.prefs.hideFailed, (v) => { state.prefs.hideFailed = v; save('prefs'); paint(); }),
    state.prefs.providers.channels ? opt('globe', t('Update worldwide channels'), t('From IPTV-org. Your saved channels stay.'), () => updateDirectory()) : null,
    ...lib.lists.filter((l) => l.id !== 'iptv-org').map((l) => opt('list', l.name, t('{n} channels', { n: num(l.channels.length) }) + (l.skipped ? ' · ' + t('{n} unsupported', { n: num(l.skipped) }) : ''), () => listMenu(l))),
    opt('calendar', t('Programme guide'), t('Load or import an XMLTV guide'), guideMenu), opt('plus', t('Add channels'), '', () => addChannels()),
  ]);
}
const opt = (ic, title, note, fn) => h('button', { class: 'opt', type: 'button', onclick: fn }, icon(ic), h('span', { class: 'grow' }, h('b', {}, title), note && h('small', {}, note)), icon('chevron'));
const listMenu = (l) => menu(l.name, [
  l.url && ['refresh', t('Update now'), async () => { toast(t('Updating…')); try { const r = await addList({ id: l.id, url: l.url }); toast(t('{n} channels', { n: num(r.channels.length) })); } catch (err) { toast(t('Update failed. Your previous list is unchanged.') + ' ' + t(err.message)); } }],
  l.guideUrl && ['calendar', t('Load its programme guide'), () => loadGuide(l.guideUrl)],
  ['trash', t('Remove list'), () => confirm(t('Remove {name}?', { name: l.name }), t('Saved channels from this list stay in your library.'), t('Remove'), () => removeList(l.id))]]);

export const INDEX = 'https://iptv-org.github.io/iptv/index.category.m3u', MIRROR = 'https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/index.category.m3u';
export const updateDirectory = singleFlight(async () => {
  toast(t('Updating channels…'));
  for (const url of [INDEX, MIRROR]) {
    try {
      const text = await fetchText(url, { maxBytes: 40e6, timeout: 45000 });
      const { channels: fresh } = await parseInBackground('m3u', { text, options: { listId: 'iptv-org' } });
      // Treat a sharply smaller answer as a provider change, not as an update.
      if (fresh.length < 2000 || new Set(fresh.flatMap((c) => c.genres)).size < 10) throw Error('The directory looks incomplete');
      await addList({ id: 'iptv-org', name: 'IPTV-org', text });
      toast(t('{n} channels', { n: num(fresh.length) })); return true;
    } catch (err) { if (err.code === 'local-only') { toast(t(err.message)); return false; } }
  }
  toast(t('Update failed. Your previous list is unchanged.')); return false;
});

// ── Guide ────────────────────────────────────────────────────────────────────
export const GUIDE = 'https://weareblahs.github.io/epg/mytv.xml';
async function applyGuide(text) {
  const slim = channels().map(({ id, title, tvg }) => ({ id, title, tvg }));
  const { guide, count } = await parseInBackground('xmltv', { text, channels: slim });
  const now = Date.now();
  state.guide = Object.fromEntries(Object.entries({ ...state.guide, ...guide }).map(([k, l]) => [k, l.filter((p) => p.stop > now)]).filter(([, l]) => l.length));
  await save('guide');
  toast(t('{n} programmes added', { n: num(count) })); listEl?.refresh();
}
export async function loadGuide(url) { toast(t('Loading guide…')); try { await applyGuide(await fetchText(url, { maxBytes: 80e6, timeout: 60000 })); } catch (err) { toast(t(err.message)); } }
function guideMenu() {
  menu(t('Programme guide'), [['download', t('Malaysian schedule'), () => { enableProvider('guide'); loadGuide(GUIDE); }, 'weareblahs.github.io'],
    ['link', t('Guide address'), () => { const u = field(t('XMLTV address'), { type: 'url', required: true, placeholder: 'https://' }); dialog(t('Guide address'), h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); closeDialog(); loadGuide(u.querySelector('input').value); } }, u, h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'submit' }, t('Load'))))); }],
    ['file', t('Guide file'), async () => { const [file] = await pickFiles({ accept: '.xml,.xmltv,.gz', multiple: false }); if (file) try { await applyGuide(file); } catch (err) { toast(t(err.message)); } }],
    Object.keys(state.guide).length && ['trash', t('Clear guide'), () => { state.guide = {}; save('guide'); toast(t('Guide cleared')); }]]);
}

function guideView(root) {
  const have = channels().filter((c) => nowNext(state.guide[c.id]).now || nowNext(state.guide[c.id]).next);
  const fav = new Set(state.favourites.map((x) => x.id)); have.sort((a, b) => fav.has(b.id) - fav.has(a.id));
  fill(root, h('div', { class: 'pageHead' }, iconBtn('back', t('Back'), () => go('live')), h('h1', { class: 'pageTitle' }, t('TV guide')), iconBtn('plus', t('Programme guide'), guideMenu)),
    have.length ? h('div', { class: 'guide' }, have.slice(0, 200).map((c) => { const { now, next } = nowNext(state.guide[c.id]); return h('div', { class: 'grow_' }, h('button', { class: 'gch', type: 'button', onclick: () => playItem(c, have.filter((x) => x.url)) }, art(c, 'logo'), h('b', { class: 'cut' }, c.title)),
      h('button', { class: 'gslots', type: 'button', 'aria-label': t('Schedule for {name}', { name: c.title }), onclick: () => schedule(c) }, [now, next].map((p) => h('span', {}, p ? [h('small', {}, time(p.start) + '–' + time(p.stop)), h('b', { class: 'cut' }, p.title)] : h('small', {}, '–'))))); })) :
      empty('calendar', t('No listings yet'), t('Load the Malaysian schedule or import an XMLTV guide.'), btn(t('Add a guide'), guideMenu, { kind: 'primary' })));
}

export function schedule(c) {
  const list = state.guide[c.id] || [];
  dialog(c.title, [btn(c.url ? t('Watch') : t('Open website'), () => { closeDialog(); playItem(c); }, { kind: 'primary', icon: 'play' }),
    list.length ? h('div', { class: 'sched' }, list.slice(0, 80).map((p, i) => h('div', { class: 'opt' }, h('span', { class: 'grow' }, h('small', {}, (i === 0 || day(p.start) !== day(list[i - 1].start) ? day(p.start) + ' · ' : '') + time(p.start) + '–' + time(p.stop)), h('b', {}, p.title), p.about ? h('small', {}, p.about) : null), p.start > Date.now() ? bell(c, p) : null))) : h('p', { class: 'dim' }, t('No listings for this channel.'))]);
}
function bell(c, p) {
  const same = (r) => r.id === c.id && r.start === p.start, has = () => state.reminders.some(same);
  const b = iconBtn('bell', t('Remind me'), async () => { state.reminders = has() ? state.reminders.filter((r) => !same(r)) : [...state.reminders, { id: c.id, channel: c.title, title: p.title, start: p.start, stop: p.stop }]; await save('reminders'); paint(); toast(has() ? t('Reminder set. It appears while PulseTV is open.') : t('Reminder removed')); });
  const paint = () => { fill(b, icon(has() ? 'bellOn' : 'bell')); b.classList.toggle('on', has()); b.setAttribute('aria-pressed', has()); };
  paint(); return b;
}
export function checkReminders() {
  const due = state.reminders.filter((r) => r.start <= Date.now() + 60000);
  if (!due.length) return;
  state.reminders = state.reminders.filter((r) => !due.includes(r)); save('reminders');
  for (const r of due) if (r.stop > Date.now()) toast(t('{title} is starting on {channel}', r), { label: t('Watch'), run: () => { const c = channelById(r.id); if (c) playItem(c); } });
}

// ── Availability check: at most eight at a time, one after another, only on request ──
function checkBatch(list, paint) {
  if (checking) { checking.stop = true; return; }
  const batch = list.filter((c) => c.url && checkOf(c) === undefined).slice(0, 8);
  if (!batch.length) { toast(t('These channels were checked recently')); return; }
  dialog(t('Check channels'), [h('p', {}, t('PulseTV will open up to {n} streams for a few seconds each, without sound, to see which ones play. This uses data and contacts each broadcaster.', { n: batch.length })), h('div', { class: 'row end' }, btn(t('Start'), async () => {
    closeDialog(); const job = checking = { stop: false }; let good = 0;
    for (const [i, c] of batch.entries()) { if (job.stop) break; toast(t('Checking {n} of {of}…', { n: i + 1, of: batch.length }), { label: t('Stop'), run: () => { job.stop = true; } }); const ok = await probe(c); if (ok) good++; state.checks[c.id] = { ok, at: Date.now() }; }
    checking = null; await save('checks'); paint(); toast(t('{n} of {of} channels played', { n: good, of: batch.length }));
  }, { kind: 'primary' }))]);
}
function probe(c) {
  return new Promise((resolve) => {
    const el = h('video', { muted: true, playsInline: true }); let engine;
    const done = (ok) => { clearTimeout(timer); clearInterval(poll); engine?.destroy(); el.removeAttribute('src'); el.load(); resolve(ok); };
    const timer = setTimeout(() => done(false), 12000), poll = setInterval(() => { if (el.currentTime > 0.6 && el.videoWidth) done(true); }, 250);
    let url; try { url = allow(c.url); } catch { done(false); return; }
    el.onerror = () => done(false);
    if (globalThis.Hls?.isSupported()) { engine = new Hls({ enableWorker: false }); engine.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) done(false); }); engine.loadSource(url); engine.attachMedia(el); } else el.src = url;
    el.play().catch(() => {});
  });
}
void fold;
