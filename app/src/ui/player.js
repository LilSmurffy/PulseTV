// Mini-player and Now Playing. One element changes shape, so media never reloads when it expands.
import { h, icon, $, $$, fill } from './dom.js';
import { t, time, minutes } from '../core/i18n.js';
import { on, emit } from '../core/bus.js';
import { state, save, snapshot } from '../core/state.js';
import { recordPlay, saveProgress } from '../core/history.js';
import { Coordinator, modeOf } from '../playback/coordinator.js';
import { resolveItem } from '../playback/resolve.js';
import { clock } from '../core/util.js';
import { parseLrc, activeLine } from '../parse/lyrics.js';
import { nowNext } from '../parse/xmltv.js';
import { native } from '../core/native.js';
import { art, btn, dialog, closeDialog, haptic, heart, iconBtn, menu, toast, externalArt, hue } from './components.js';
import { subtitleOf, addToPlaylist, openPage } from './actions.js';
import { lib, songFor, updateMedia } from '../core/library.js';

let root, screen, panel = 'queue', lyrics = [], lyricIndex = -1, captions = [], qualities = [], returnFocus, sleepAt = 0, sleepTimer, lastSave = 0;

export const player = new Coordinator({
  createMedia: () => { const v = h('video', { playsInline: true, preload: 'auto' }); v.setAttribute('playsinline', ''); v.disableRemotePlayback = false; return v; },
  resolve: resolveItem, hls: () => globalThis.Hls, online: () => navigator.onLine !== false, notify,
});

const isVideo = (i) => i && ['tv', 'film', 'video'].includes(i.kind);
export const isOpen = () => root?.classList.contains('full');

function notify(type, detail) {
  if (!root) return;
  if (type === 'leaving') keepPosition(true);
  else if (type === 'item') { render(); emit('playing'); if (player.item) { recordPlay(player.item); if (player.live) { state.lastChannel = snapshot(player.item); save('lastChannel'); } loadExtras(player.item); } persistSession(); }
  else if (type === 'status') { paintStatus(); mediaSession(); if (player.status === 'playing' && player.item?.kind === 'tv') mark(player.item, true); if (player.status === 'paused') keepPosition(true); }
  else if (type === 'time' || type === 'metadata') { paintTime(); keepPosition(); if (type === 'metadata') mediaSession(); }
  else if (type === 'finished') { if (['film', 'video'].includes(detail.kind)) saveProgress(detail, player.duration, player.duration); }
  else if (type === 'failed') { if (detail?.kind === 'tv' && navigator.onLine !== false && player.error?.code !== 'local-only') mark(detail, false); }
  else if (type === 'alternate') toast(t('Trying another feed for this channel'));
  else if (type === 'element') placeMedia();
  else if (type === 'volume') paintStatus();
  else if (type === 'tracks') paintStatus();
}

let marked = '';
function mark(item, ok) { const key = item.id + ok; if (marked === key) return; marked = key; state.checks[item.id] = { ok, at: Date.now() }; save('checks'); }

function keepPosition(force) {
  const i = player.item;
  if (!i || !['film', 'video'].includes(i.kind) || player.status === 'ended') return;
  if (force || Date.now() - lastSave > 1500) { lastSave = Date.now(); if (player.played) saveProgress(i, player.position, player.duration); }
}
const persistSession = () => {
  if (!state.prefs.history) return;
  for (const mode of ['music', 'movies', 'radio', 'live']) { const s = player.session(mode); if (s) state.sessions[mode] = { items: s.items.slice(Math.max(0, s.index - 100), s.index + 200).map(snapshot), index: Math.min(s.index, 100), repeat: s.repeat, position: s.position }; }
  save('sessions');
};

export function initPlayer() {
  root = $('#player');
  screen = h('div', { class: 'screen' }, player.media, h('div', { class: 'sleeve' }), h('div', { class: 'overlay', role: 'status', 'aria-live': 'polite' }));
  screen.addEventListener('click', (e) => { if (!isOpen()) open(); else if (isVideo(player.item) && e.target.closest('video')) toggleChrome(); });
  root.append(screen, h('button', { class: 'miniMeta', type: 'button', onclick: () => open() }), h('div', { class: 'miniCtl' }), h('div', { class: 'now' }));
  root.addEventListener('dragover', (e) => e.preventDefault());
  placeMedia(); render();
  for (const [mode, s] of Object.entries(state.sessions)) if (s?.items?.length) player.restore(mode, s);
  if (state.prefs.startMuted) player.setMuted(true);
  window.addEventListener('online', () => player.resumeOnline());
  const flush = () => { keepPosition(true); persistSession(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('pagehide', flush);
  on('native:media', ({ action, value }) => mediaAction(action, value));
  on('native:interrupt', () => { if (['playing', 'buffering', 'loading'].includes(player.status)) player.pause(); });
  on('state', (k) => { if (k === 'guide' && isOpen()) renderDetails(); });
  on('library', () => { if (player.item?.kind === 'track') loadExtras(player.item); });
}
const placeMedia = () => player.media.forEach((el, i) => el.classList.toggle('active', i === player.active));

let swiping = null;
function swipe(el) {
  el.addEventListener('pointerdown', (e) => { swiping = { y: e.clientY, x: e.clientX }; });
  el.addEventListener('pointerup', (e) => { if (!swiping) return; const dy = e.clientY - swiping.y, dx = e.clientX - swiping.x; swiping = null; if (dy > 70 && Math.abs(dx) < 60) close(); });
}

/** Animates between mini and full from the same position on screen. */
function morph(change) {
  const still = state.prefs.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || root.hidden || !screen.animate) { change(); return; }
  const a = screen.getBoundingClientRect(); change(); const b = screen.getBoundingClientRect();
  if (!a.width || !b.width) return;
  screen.animate([{ transformOrigin: '0 0', transform: `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${a.width / b.width},${a.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
  $('.now', root).animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
}
export function open(focus = true) {
  if (!player.item || isOpen()) return;
  returnFocus = document.activeElement;
  morph(() => { root.classList.replace('mini', 'full'); $('#shell').inert = true; });
  renderDetails();
  if (focus) $('.now .ib', root)?.focus({ preventScroll: true });
}
export function close() {
  if (!isOpen()) return;
  if (document.fullscreenElement) document.exitFullscreen();
  root.classList.remove('wide');
  morph(() => { root.classList.replace('full', 'mini'); $('#shell').inert = false; });
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
}
function toggleChrome() { if (root.classList.contains('wide')) root.classList.toggle('bare'); else player.toggle(); }

async function wide() {
  const onNow = !root.classList.contains('wide');
  root.classList.toggle('wide', onNow); root.classList.remove('bare');
  if (native.has('fullscreen')) native.tell('fullscreen', { on: onNow });
  else try { if (onNow) { await root.requestFullscreen?.(); await screen.requestFullscreenNotNeeded?.(); } else if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* the wide layout still applies */ }
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) root?.classList.remove('wide'); });

function render() {
  const i = player.item;
  root.hidden = !i;
  document.body.classList.toggle('playing', !!i);
  if (!i) { root.className = 'mini'; $('#shell').inert = false; return; }
  if (!isOpen()) root.classList.add('mini');
  root.classList.toggle('video', isVideo(i));
  root.style.setProperty('--h', tint(i));
  const src = externalArt(i.art);
  root.style.setProperty('--art', src ? `url("${CSS.escape ? src.replace(/["\\\n]/g, '') : src}")` : 'none');
  fill($('.sleeve', root), isVideo(i) ? null : art(i, i.kind === 'radio' ? 'logo' : 'cover'));
  fill($('.miniMeta', root), h('b', {}, i.title), h('small', {}, subtitleOf(i)));
  $('.miniMeta', root).setAttribute('aria-label', t('Open player: {name}', { name: i.title }));
  fill($('.miniCtl', root), h('button', { class: 'ib playpause', type: 'button', onclick: () => { haptic(); player.toggle(); } }), iconBtn('next', t('Next'), () => player.step(1), 'hideSmall'), iconBtn('close', t('Stop'), () => player.stop()));
  const live = player.live, video = isVideo(i);
  fill($('.now', root),
    h('header', {}, iconBtn('down', t('Minimise player'), close), h('div', { class: 'grow' }, h('small', {}, live ? t('Live') : t('Now playing')), h('b', { class: 'cut' }, i.title)), heart(i), iconBtn('more', t('More'), () => moreMenu(i))),
    h('div', { class: 'title' }, h('h1', {}, i.title), h('p', {}, subtitleOf(i))),
    live ? null : h('div', { class: 'seek' }, h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': t('Position'), oninput: (e) => { player.seek(player.duration * e.target.value / 1000); } }), h('span', { class: 'elapsed' }, '0:00'), h('span', { class: 'total' }, '')),
    h('div', { class: 'ctl' },
      i.kind === 'track' ? iconBtn('shuffle', t('Shuffle'), () => { player.queue.setShuffle(!player.queue.shuffled); paintStatus(); renderDetails(); persistSession(); }, 'shuffle') : video && !live ? iconBtn('undo', t('Back 10 seconds'), () => player.seek(player.position - 10)) : iconBtn('mute', t('Mute'), () => player.setMuted(!player.muted), 'mute'),
      iconBtn('prev', t('Previous'), () => { haptic(); player.step(-1); }), h('button', { class: 'ib big playpause', type: 'button', onclick: () => { haptic(); player.toggle(); } }), iconBtn('next', t('Next'), () => { haptic(); player.step(1); }),
      i.kind === 'track' ? iconBtn('repeat', t('Repeat'), () => { const q = player.queue; q.repeat = { off: 'all', all: 'one', one: 'off' }[q.repeat]; toast({ off: t('Repeat off'), all: t('Repeat all'), one: t('Repeat one') }[q.repeat]); paintStatus(); persistSession(); }, 'repeat') : video ? iconBtn('expand', t('Full screen'), wide, 'wideBtn') : iconBtn('moon', t('Sleep timer'), sleepMenu)),
    i.kind === 'track' ? h('button', { class: 'btn sing', type: 'button', onclick: () => sing(i) }, icon('mic'), t('Sing this song')) : null,
    h('div', { class: 'panel' }));
  swipe($('.now header', root)); swipe($('.now .title', root));
  panel = i.kind === 'track' ? 'lyrics' : live ? 'queue' : 'details';
  lyrics = []; captions = []; qualities = [];
  renderDetails(); paintStatus(); paintTime();
}

/** Colour from the title, so it works before or without artwork. */
const tint = (i) => hue(i.album || i.title);

function paintStatus() {
  const { status, item, error } = player;
  if (!item) return;
  const busy = status === 'loading' || status === 'buffering', going = status === 'playing' || busy;
  for (const b of $$('.playpause', root)) { fill(b, icon(going ? 'pause' : 'play', going ? '' : 'solid')); b.setAttribute('aria-label', going ? t('Pause') : t('Play')); }
  root.classList.toggle('busy', busy);
  $('.shuffle', root)?.classList.toggle('on', !!player.queue?.shuffled);
  const rep = $('.repeat', root); if (rep) { rep.classList.toggle('on', player.queue?.repeat !== 'off'); rep.dataset.mode = player.queue?.repeat; }
  $('.mute', root)?.classList.toggle('on', player.muted);
  const box = $('.overlay', root), { now } = nowNext(state.guide[item.id]);
  if (busy) fill(box, h('div', { class: 'tuning' }, isVideo(item) ? art(item, 'logo') : null, h('b', {}, item.title), h('small', {}, now ? now.title : status === 'buffering' ? t('Buffering') : t('Connecting')), h('i', { class: 'bar' })));
  else if (status === 'blocked') fill(box, h('div', { class: 'tuning' }, btn(t('Tap to play'), () => player.start(), { kind: 'primary', icon: 'play' })));
  else if (status === 'offline' || status === 'error') fill(box, h('div', { class: 'tuning' }, icon(status === 'offline' ? 'offline' : 'alert'), h('b', {}, t(error.title)), h('small', {}, t(error.hint)), h('div', { class: 'row wrap center' },
    btn(t('Try again'), () => player.retry(), { kind: 'primary' }), player.live ? btn(t('Next'), () => player.step(1)) : null,
    native.has('systemPlayer') && item.url && isVideo(item) ? btn(t('Device player'), () => { player.stop(); native.tell('systemPlayer', { url: item.url }); }) : null, item.page ? btn(t('Open website'), () => openPage(item.page)) : null)));
  else fill(box);
  box.classList.toggle('on', !!box.children.length);
  if (player.muted && going && !busy && isVideo(item)) { fill(box, btn(t('Unmute'), () => player.setMuted(false), { icon: 'mute' })); box.classList.add('on', 'corner'); } else box.classList.remove('corner');
}

function paintTime() {
  if (!player.item || player.live) return;
  const { position: p, duration: d } = player, range = $('.seek input', root);
  root.style.setProperty('--p', d ? p / d : 0);
  if (range && isOpen()) { if (document.activeElement !== range || !range.matches(':active')) range.value = d ? p / d * 1000 : 0; range.setAttribute('aria-valuetext', `${clock(p)} / ${clock(d)}`); $('.elapsed', root).textContent = clock(p); $('.total', root).textContent = clock(d); }
  if (lyrics.length && isOpen() && panel === 'lyrics') followLyrics(p);
}

function followLyrics(p) {
  const i = activeLine(lyrics, p + 0.15);
  if (i === lyricIndex) return;
  lyricIndex = i;
  const rows = $$('.lyrics button', root);
  rows.forEach((r, n) => r.classList.toggle('on', n === i));
  const row = rows[i], box = $('.lyrics', root);
  if (row && box) box.scrollTo({ top: row.offsetTop - box.clientHeight * 0.35, behavior: state.prefs.reduceMotion ? 'auto' : 'smooth' });
}

async function loadExtras(item) {
  const id = item.id;
  if (item.kind === 'track') {
    let text = lib.media.get(id)?.lyrics || '';
    if (!text && item.server) { const { serverLyrics } = await import('../providers/servers.js'); text = await serverLyrics(lib.servers.find((s) => s.id === item.server) || {}, item.ref); }
    if (player.item?.id !== id) return;
    lyrics = parseLrc(text); lyricIndex = -1; player.plainLyrics = lyrics.length ? '' : text;
  } else if (item.kind === 'film' && !state.prefs.localOnly) {
    const { filmExtras } = await import('../playback/resolve.js');
    const x = await filmExtras(item).catch(() => null);
    if (!x || player.item?.id !== id) return;
    captions = x.captions; qualities = x.qualities;
  } else if (item.kind === 'video') { captions = lib.media.get(id)?.captions || []; if (captions[0]) setCaption(captions[0]); }
  if (isOpen()) renderDetails();
}

function renderDetails() {
  const box = $('.panel', root), i = player.item;
  if (!box || !i) return;
  const tabs = [i.kind === 'track' && ['lyrics', t('Lyrics')], ['queue', player.live ? t('Channels') : t('Queue')], !['track'].includes(i.kind) && ['details', t('Details')]].filter(Boolean);
  if (i.kind === 'radio') tabs[0][1] = t('Stations');
  const body = h('div', { class: 'pbody' });
  fill(box, h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(panel === k), onclick: () => { panel = k; renderDetails(); } }, label))), body);
  if (panel === 'lyrics') { lyricIndex = -1; fill(body, lyrics.length ? h('div', { class: 'lyrics' }, lyrics.map((l) => h('button', { type: 'button', onclick: () => player.seek(l.start) }, l.text))) : player.plainLyrics ? h('div', { class: 'lyrics plain' }, player.plainLyrics.split('\n').map((l) => h('p', {}, l))) :
    h('div', { class: 'empty small' }, h('p', {}, t('No lyrics for this track yet.')), lib.media.has(i.id) ? btn(t('Add an LRC file'), () => attachLyrics(i), { icon: 'plus' }) : null)); paintTime(); }
  else if (panel === 'queue') queuePanel(body);
  else detailsPanel(body, i);
}

async function attachLyrics(i) {
  const { pickFiles } = await import('./components.js');
  const [f] = await pickFiles({ accept: '.lrc,.txt', multiple: false });
  if (!f) return;
  if (f.size > 2e6) { toast(t('The file is too large')); return; }
  await updateMedia(i.id, { lyrics: await f.text() }); toast(t('Lyrics added'));
}

function queuePanel(body) {
  const q = player.queue; if (!q) return;
  const from = Math.max(0, q.index - 3), rows = q.items.slice(from, from + 60), editable = !player.live;
  fill(body, h('ol', { class: 'queue' }, rows.map((x, k) => {
    const at = from + k;
    const li = h('li', { class: at === q.index ? 'on' : '', draggable: editable, data: { at } },
      h('button', { class: 'main', type: 'button', onclick: () => player.jump(at) }, art(x, x.kind === 'track' ? 'cover' : 'logo'), h('span', { class: 'grow' }, h('b', {}, x.title), h('small', {}, subtitleOf(x))), at === q.index ? icon('wave', 'accent') : null),
      editable ? [iconBtn('up', t('Move up'), () => { q.move(at, at - 1); renderDetails(); persistSession(); }), at !== q.index ? iconBtn('close', t('Remove from queue'), () => { q.remove(at); renderDetails(); persistSession(); }) : null] : null);
    li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', String(at)); e.dataTransfer.effectAllowed = 'move'; });
    li.addEventListener('drop', (e) => { e.preventDefault(); const f = +e.dataTransfer.getData('text/plain'); if (Number.isInteger(f) && editable) { q.move(f, at); renderDetails(); persistSession(); } });
    return li;
  })), q.items.length > from + 60 ? h('p', { class: 'dim' }, t('{n} more', { n: q.items.length - from - 60 })) : null);
}

function detailsPanel(body, i) {
  const list = state.guide[i.id] || [], { now, next } = nowNext(list);
  fill(body,
    now || next ? h('div', { class: 'epg' }, [[t('Now'), now], [t('Next'), next]].filter((x) => x[1]).map(([l, p]) => h('div', {}, h('small', {}, `${l} · ${time(p.start)}–${time(p.stop)}`), h('b', {}, p.title), p.about ? h('p', {}, p.about) : null))) : null,
    i.about ? h('p', {}, i.about) : null,
    h('div', { class: 'row wrap' }, isVideo(i) ? trackButtons(i) : null, i.page ? btn(i.kind === 'film' ? t('Source') : t('Website'), () => openPage(i.page), { icon: 'external' }) : null),
    h('dl', {}, [[t('Director'), i.kind === 'film' && i.subtitle], [t('Language'), i.lang], [t('Rights'), i.rights], [t('Credit'), i.credit], [t('Quality'), i.quality], [t('Note'), i.note]].filter((r) => r[1]).map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])));
}

function trackButtons(i) {
  const out = [];
  if (captions.length) out.push(btn(t('Captions'), () => menu(t('Captions'), [['close', t('Off'), () => setCaption(null)], ...captions.map((c) => ['captions', c.label || c.lang, () => setCaption(c)])]), { icon: 'captions' }));
  if (lib.media.has(i.id)) out.push(btn(t('Add captions'), async () => {
    const { pickFiles } = await import('./components.js'); const [f] = await pickFiles({ accept: '.srt,.vtt', multiple: false });
    if (f && f.size < 5e6) { const c = { label: f.name, text: await f.text() }; await updateMedia(i.id, { captions: [...(lib.media.get(i.id).captions || []), c] }); captions = lib.media.get(i.id).captions; setCaption(c); renderDetails(); }
  }, { icon: 'plus' }));
  if (qualities.length > 1) out.push(btn(t('Quality'), () => menu(t('Quality'), qualities.map((q) => ['film', q.original ? t('Original') + (q.height ? ` · ${q.height}p` : '') : q.height + 'p', () => player.swap(q.url), player.source?.url === q.url ? t('Playing') : ''])), { icon: 'settings' }));
  if (player.audioTracks.length > 1) out.push(btn(t('Audio'), () => menu(t('Audio'), player.audioTracks.map((a) => [a.index === player.audioTrack ? 'check' : 'volume', a.name, () => { player.audioTrack = a.index; }])), { icon: 'volume' }));
  if (document.pictureInPictureEnabled && player.el.requestPictureInPicture) out.push(btn(t('Picture in picture'), () => player.el.requestPictureInPicture().catch(() => toast(t('Not available for this video'))), { icon: 'pip' }));
  else if (native.has('pip')) out.push(btn(t('Picture in picture'), () => { root.classList.add('wide', 'bare'); native.tell('pip'); }, { icon: 'pip' }));
  return out;
}

let captionUrl = '';
export async function setCaption(c) {
  for (const el of player.media) $$('track', el).forEach((x) => x.remove());
  if (captionUrl) URL.revokeObjectURL(captionUrl); captionUrl = '';
  if (!c) return;
  try {
    const { srtToVtt } = await import('../parse/lyrics.js');
    let text = c.text; if (!text) { const { fetchText } = await import('../core/net.js'); text = await fetchText(c.url, { maxBytes: 5e6 }); }
    captionUrl = URL.createObjectURL(new Blob([srtToVtt(text)], { type: 'text/vtt' }));
    const el = h('track', { kind: 'captions', label: c.label || c.lang || '', srclang: c.lang || 'en', src: captionUrl, default: true });
    player.el.append(el); el.track.mode = 'showing'; state.lastCaption = c.label;
  } catch (err) { toast(t(err.message)); }
}

function sing(item) { const from = screen.getBoundingClientRect(), song = songFor(item); import('./karaoke.js').then((m) => m.singTrack(item, { song, lyrics, from, position: player.position })); }

function moreMenu(i) {
  menu(i.title, [
    i.kind === 'track' && ['list', t('Add to playlist'), () => addToPlaylist(i)],
    ['moon', sleepAt ? t('Sleep timer: stops at {time}', { time: time(sleepAt) }) : t('Sleep timer'), sleepMenu],
    !player.live && ['clock', t('Speed'), () => menu(t('Speed'), [0.75, 1, 1.25, 1.5, 2].map((r) => [r === player.rate ? 'check' : 'clock', r + '×', () => player.setRate(r)]))],
    ['volume', t('Volume'), volume], ['close', t('Stop'), () => { close(); player.stop(); }],
  ]);
}
const volume = () => dialog(t('Volume'), [h('input', { type: 'range', min: 0, max: 100, value: player.volume * 100, 'aria-label': t('Volume'), oninput: (e) => player.setVolume(e.target.value / 100) }), h('div', { class: 'row end' }, btn(player.muted ? t('Unmute') : t('Mute'), () => { player.setMuted(!player.muted); closeDialog(); }))]);

function sleepMenu() {
  menu(t('Sleep timer'), [...[15, 30, 45, 60, 90].map((m) => ['moon', t('{n} min', { n: m }), () => setSleep(m)]), !player.live && ['music', t('End of this item'), () => { player.stopAfter = true; toast(t('Stops when this ends')); }], (sleepAt || player.stopAfter) && ['close', t('Turn off'), () => { clearTimeout(sleepTimer); sleepAt = 0; player.stopAfter = false; }]]);
}
function setSleep(m) { clearTimeout(sleepTimer); sleepAt = Date.now() + m * 60000; sleepTimer = setTimeout(() => { sleepAt = 0; player.pause(); toast(t('Sleep timer ended')); }, m * 60000); toast(t('Stops in {time}', { time: minutes(m * 60) })); }

// ── System media controls ────────────────────────────────────────────────────
function mediaAction(action, value) {
  if (action === 'play') { if (player.item) player.start(); } else if (action === 'pause') player.pause(); else if (action === 'toggle') player.toggle();
  else if (action === 'next') player.step(1); else if (action === 'previous') player.step(-1); else if (action === 'stop') player.stop(); else if (action === 'seek') player.seek(value);
}
let lastTold = '';
function mediaSession() {
  const i = player.item, ms = navigator.mediaSession, playing = ['playing', 'buffering', 'loading'].includes(player.status);
  const told = JSON.stringify([i?.id, playing, Math.round(player.duration)]);
  if (told !== lastTold) { lastTold = told; native.tell('nowPlaying', i ? { title: i.title, artist: subtitleOf(i), playing, video: isVideo(i), live: player.live, position: player.position, duration: player.duration } : { playing: false, stopped: true }); }
  if (!ms) return;
  if (!i) { ms.metadata = null; ms.playbackState = 'none'; return; }
  if (ms.metadata?.title !== i.title && globalThis.MediaMetadata) { const src = externalArt(i.art); ms.metadata = new MediaMetadata({ title: i.title, artist: subtitleOf(i), album: i.album || '', artwork: src ? [{ src }] : [] }); }
  ms.playbackState = playing ? 'playing' : 'paused';
  for (const [k, fn] of Object.entries({ play: () => player.start(), pause: () => player.pause(), previoustrack: () => player.step(-1), nexttrack: () => player.step(1), stop: () => player.stop(), seekto: (e) => player.seek(e.seekTime) })) try { ms.setActionHandler(k, fn); } catch { /* unsupported action */ }
  try { if (!player.live && player.duration) ms.setPositionState({ duration: player.duration, position: Math.min(player.position, player.duration), playbackRate: player.rate }); } catch { /* invalid while loading */ }
}
void modeOf; void dialog;
