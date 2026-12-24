import { h, icon, fill, $ } from './dom.js';
import { t, num, day } from '../core/i18n.js';
import { on } from '../core/bus.js';
import { state, save, setPref } from '../core/state.js';
import * as db from '../core/db.js';
import { lib, addSong, updateSong, removeSong, tracks } from '../core/library.js';
import { matches, uid } from '../core/util.js';
import { parseUltrastar } from '../parse/ultrastar.js';
import { parseLrc } from '../parse/lyrics.js';
import { fetchText } from '../core/net.js';
import { resolveItem } from '../playback/resolve.js';
import { openStage, stageOpen, explainScore } from '../karaoke/stage.js';
import { fairOrder } from '../karaoke/rota.js';
import { demos, renderBacking } from '../karaoke/songs.js';
import { Mic } from '../karaoke/mic.js';
import { qr } from '../karaoke/qr.js';
import { party, partySupported, startParty, stopParty } from '../karaoke/party.js';
import { art, btn, closeDialog, confirm, dialog, empty, field, iconBtn, menu, pickFiles, saveFile, searchBox, section, toast } from './components.js';
import { importMedia } from './actions.js';
import { player } from './player.js';
import { go, route } from './router.js';

export const rota = { waiting: [], sung: [] };
const f = { q: '' };
const demoAudio = new Map();
const allSongs = () => [...lib.songs.values()].sort((a, b) => a.title.localeCompare(b.title)).concat(demos.map((d) => ({ ...d, demo: true })));
const best = (id) => state.scores.filter((s) => s.song === id).reduce((m, s) => Math.max(m, s.score), 0);

export function renderKaraoke(root) {
  const list = h('div', { class: 'stackRows' }), queue = h('div');
  const paint = () => { const l = allSongs().filter((s) => !f.q || matches(s.title + ' ' + s.artist, f.q)); fill(list, l.length ? l.map(songRow) : empty('search', t('No songs match'), t('Try another word.'))); };
  const paintQueue = () => fill(queue, rota.waiting.length || party ? section(t('Singer queue'), [rota.waiting.length ? h('ol', { class: 'rota' }, rota.waiting.map((e, i) => h('li', {}, h('b', { class: 'n' }, i + 1), h('span', { class: 'grow' }, h('b', {}, e.singer), h('small', {}, e.title)), iconBtn('up', t('Move up'), () => { if (i) { [rota.waiting[i - 1], rota.waiting[i]] = [e, rota.waiting[i - 1]]; paintQueue(); } }), iconBtn('close', t('Remove'), () => { rota.waiting.splice(i, 1); paintQueue(); })))) : h('p', { class: 'dim' }, t('Nobody is waiting yet.')),
    h('div', { class: 'row wrap' }, rota.waiting.length ? btn(t('Start next singer'), nextSinger, { kind: 'primary', icon: 'mic' }) : null, rota.waiting.length > 1 ? btn(t('Make the order fair'), () => { rota.waiting = fairOrder(rota.waiting, rota.sung); paintQueue(); }, { icon: 'users' }) : null)]) : null);
  refreshQueue = paintQueue;
  fill(root, h('div', { class: 'pageHead' }, h('h1', { class: 'pageTitle' }, t('Karaoke')), iconBtn('more', t('Karaoke tools'), tools), iconBtn('plus', t('Add songs'), addSongs)),
    lib.songs.size ? null : h('div', { class: 'banner mic' }, h('div', {}, h('h2', {}, t('Take the stage')), h('p', {}, t('Start with a built-in song, or add your own UltraStar charts with their audio files. Your voice is analysed on this device and not kept.')), h('div', { class: 'row wrap' }, btn(t('Try a song'), () => openSong('demo-twinkle'), { kind: 'primary', icon: 'mic' }), btn(t('Add songs'), addSongs, { icon: 'plus' })))),
    queue, searchBox(t('Search songs'), f.q, (q) => { f.q = q; paint(); }), list);
  paint(); paintQueue();
}
let refreshQueue = () => {};
on('party', () => { if (route.tab === 'karaoke') refreshQueue(); });

function songRow(s) {
  const top = best(s.id);
  return h('div', { class: 'mrow' }, h('button', { class: 'main', type: 'button', onclick: () => openSong(s.id), 'aria-label': t('Sing {name}', { name: s.title }) }, art({ kind: 'song', title: s.title }), h('span', { class: 'grow' }, h('b', {}, s.title), h('small', {}, [s.artist, s.demo && t('Built in'), s.duet && t('Duet'), s.missingAudio && t('Needs an audio file'), top && t('Best {n}', { n: num(top) })].filter(Boolean).join(' · ')))),
    iconBtn('users', t('Add {name} to the queue', { name: s.title }), () => enqueue(s)), iconBtn('more', t('More for {name}', { name: s.title }), () => songMenu(s)));
}
function songMenu(s) {
  const scores = state.scores.filter((x) => x.song === s.id).slice(0, 10);
  menu(s.title, [['mic', t('Sing without scoring'), () => openSong(s.id, { unscored: true })], ['users', t('Add to the queue'), () => enqueue(s)],
    !s.demo && ['music', s.audio ? t('Replace the audio file') : t('Add the audio file'), () => attach(s, 'audio')], !s.demo && ['wave', s.instrumental ? t('Replace the instrumental file') : t('Add an instrumental file'), () => attach(s, 'instrumental'), t('Used instead of the original when singing')],
    scores.length && ['list', t('Scores'), () => dialog(t('Scores'), h('ul', { class: 'plain' }, scores.map((x) => h('li', {}, h('b', {}, num(x.score)), h('small', {}, [x.singer, day(x.at)].filter(Boolean).join(' · '))))))],
    !s.demo && ['trash', t('Remove song'), () => confirm(t('Remove {name}?', { name: s.title }), t('The copy inside PulseTV is deleted. Your original file stays where it is.'), t('Remove'), () => removeSong(s.id))]]);
}
async function attach(s, key) { const [file] = await pickFiles({ accept: 'audio/*,.mp3,.m4a,.ogg,.wav,.flac', multiple: false }); if (file) { await updateSong(s.id, { [key]: file }); toast(t('Saved')); } }

const addSongs = () => menu(t('Add songs'), [['folder', t('Choose song files'), async () => { const r = await importMedia('.txt,audio/*,.mp3,.m4a,.ogg,.wav,image/*'); if (r?.songs) go('karaoke'); }, t('Select the UltraStar .txt together with its audio file')], ['link', t('Chart from a web address'), chartFromUrl, t('For charts you are allowed to use')]]);
function chartFromUrl() {
  const u = field(t('Address of the .txt file'), { type: 'url', required: true, placeholder: 'https://' }), error = h('p', { class: 'error', role: 'alert' });
  dialog(t('Chart from a web address'), h('form', { class: 'stack', onsubmit: async (e) => { e.preventDefault(); try { const text = await fetchText(u.querySelector('input').value, { maxBytes: 2e6 }); await addSong(new File([text], 'song.txt')); closeDialog(); toast(t('Song added. Add its audio file from the song menu.')); } catch (err) { error.textContent = t(err.message); } } }, u, error, h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'submit' }, t('Add')))));
}

/** Opens a song by ID, with scoring when its chart and the microphone allow it. */
export async function openSong(id, { singers = [], unscored = false, position = 0, from, onclose, nextLabel } = {}) {
  const song = lib.songs.get(id) || demos.find((d) => d.id === id);
  if (!song) { toast(t('This song is no longer in the library')); return; }
  const chart = parseUltrastar(song.chart);
  let audioBlob = song.instrumental || song.audio, backing = !!song.instrumental;
  if (!song.audio && !song.instrumental && demos.includes(song)) { if (!demoAudio.has(id)) { toast(t('Preparing the backing track…')); demoAudio.set(id, await renderBacking(song)); } audioBlob = demoAudio.get(id); backing = true; }
  if (!audioBlob) {
    const track = tracks().find((x) => x.title && matches(x.title, song.title) && (!song.artist || matches(x.artist || '', song.artist)) && lib.media.has(x.id));
    if (track) audioBlob = lib.media.get(track.id).blob;
    else { dialog(song.title, [h('p', {}, t('This song needs its audio file.') + (typeof song.missingAudio === 'string' ? ' ' + t('The chart asks for “{name}”.', { name: song.missingAudio }) : '')), h('div', { class: 'row end' }, btn(t('Add the audio file'), async () => { closeDialog(); await attach(song, 'audio'); }, { kind: 'primary' }))]); return; }
  }
  if (chart.duet && !singers[1]) singers = [singers[0] || chart.parts[0].name || t('Singer {n}', { n: 1 }), chart.parts[1].name || t('Singer {n}', { n: 2 })];
  const release = player.item ? player.claim('stage', () => import('../karaoke/stage.js').then((m) => m.closeStage())) : () => {};
  const stage = openStage({ id, title: song.title, artist: song.artist, chart, audioBlob, backing, singers, position, from, nextLabel, onclose: (r) => { release(); onclose?.(r); if (route.tab === 'karaoke') go('karaoke'); } });
  if (unscored) stage.scored = false;
}

/** From Now Playing: grows into the stage at the same moment, then hands back to the queue. */
export async function singTrack(item, { song, lyrics, from, position }) {
  if (stageOpen()) return;
  if (song && (song.audio || song.instrumental || lib.media.has(item.id))) { await openSong(song.id, { from, position }); return; }
  if (!lyrics.length) { dialog(t('Sing this song'), [h('p', {}, t('PulseTV needs timed lyrics to show the words. Add an LRC file for practice, or an UltraStar chart for notes and scoring.')), h('div', { class: 'row end' }, btn(t('Add an UltraStar song'), addSongs, { kind: 'primary' }))]); return; }
  let audioBlob = lib.media.get(item.id)?.blob;
  if (!audioBlob) { try { toast(t('Preparing…')); const src = await resolveItem(item); audioBlob = await (await fetch(src.url)).blob(); } catch { toast(t('This track can’t be used on the stage. Add it as a file instead.')); return; } }
  const release = player.claim('stage', () => import('../karaoke/stage.js').then((m) => m.closeStage()));
  openStage({ id: item.id, title: item.title, artist: item.artist, lines: lyrics, audioBlob, backing: false, singers: [], position, from, onclose: release });
}
void parseLrc;

function enqueue(s, singer) {
  if (singer) { rota.waiting.push({ id: uid(), song: s.id, title: s.title, singer }); refreshQueue(); return; }
  const names = [...new Set([...rota.waiting, ...rota.sung].map((e) => e.singer))], x = field(t('Singer name'), { maxLength: 24, required: true }), input = x.querySelector('input');
  const done = (n) => { closeDialog(); enqueue(s, n); toast(t('{name} is in the queue', { name: n })); };
  dialog(t('Who is singing?'), h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) done(input.value.trim()); } }, names.length ? h('div', { class: 'row wrap' }, names.map((n) => btn(n, () => done(n)))) : null, x, h('div', { class: 'row end' }, h('button', { class: 'btn primary', type: 'submit' }, t('Add')))));
  input.focus();
}
function nextSinger() { const e = rota.waiting.shift(); if (!e) return; rota.sung.push(e); refreshQueue(); openSong(e.song, { singers: [e.singer], nextLabel: rota.waiting.length ? t('Next: {name}', { name: rota.waiting[0].singer }) : undefined, onclose: ({ finished }) => { if (finished && rota.waiting.length) nextSinger(); } }); }

const tools = () => menu(t('Karaoke tools'), [['mic', t('Calibrate the microphone'), calibrate], ['users', t('Party control by phone'), partyDialog], ['record', t('Recordings'), recordings], ['info', t('How scoring works'), () => explainScore()]]);

// ── Calibration: plays clicks and measures when the microphone hears them ────
function calibrate() {
  const out = h('p', { role: 'status' }, t('Put the microphone near the speaker and turn the volume up. PulseTV plays eight clicks and measures the delay.')), meter = h('meter', { min: 0, max: 0.3, value: 0, 'aria-label': t('Microphone level') });
  const mic = new Mic(); let frame, ctx;
  const stop = () => { cancelAnimationFrame(frame); mic.stop(); ctx?.close(); };
  dialog(t('Calibrate the microphone'), [out, meter, h('div', { class: 'row end' }, btn(t('Start'), async (e) => {
    e.target.disabled = true;
    player.pause();
    try { await mic.start(state.prefs.mic1); } catch { out.textContent = t('Microphone access is off, so this is lyrics-only practice. You can allow it in your device settings.'); return; }
    ctx = mic.ctx; const first = ctx.currentTime + 0.8, clicks = Array.from({ length: 8 }, (_, i) => first + i * 0.6), heard = [], buffer = new Float32Array(256), node = ctx.createAnalyser(); node.fftSize = 256; ctx.createMediaStreamSource(mic.stream).connect(node);
    for (const at of clicks) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 1800; g.gain.setValueAtTime(0.9, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.03); o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.04); }
    let floor = 0.01, quiet = true;
    const listen = () => {
      node.getFloatTimeDomainData(buffer); const peak = buffer.reduce((m, v) => Math.max(m, Math.abs(v)), 0), now = ctx.currentTime; meter.value = peak;
      if (now < first) floor = Math.max(floor, peak * 2.5); else if (peak > floor && quiet) { heard.push(now); quiet = false; setTimeout(() => { quiet = true; }, 300); }
      if (now < clicks[7] + 0.6) { frame = requestAnimationFrame(listen); return; }
      const gaps = clicks.map((c) => heard.find((x) => x >= c && x < c + 0.5) - c).filter(Number.isFinite).sort((a, b) => a - b); mic.stop();
      if (gaps.length < 5 || gaps.at(-2) - gaps[1] > 0.08) { out.textContent = t('The clicks were not heard clearly. Turn the volume up or set the delay by hand in Stage options.'); e.target.disabled = false; return; }
      const ms = Math.round(gaps[gaps.length >> 1] * 100) * 10; setPref('micDelay', ms); out.textContent = t('Done. Voice delay is set to {n} ms.', { n: ms });
    };
    listen();
  }, { kind: 'primary' }))], { onclose: stop });
}

async function recordings() {
  const list = (await db.all('recordings')).sort((a, b) => b.at - a.at), urls = [];
  dialog(t('Recordings'), list.length ? list.map((r) => { const url = URL.createObjectURL(r.blob); urls.push(url); return h('div', { class: 'opt col' }, h('b', {}, r.title), h('small', {}, day(r.at)), h('audio', { controls: true, src: url }), h('div', { class: 'row' }, btn(t('Save a copy'), () => saveFile(r.title.replace(/[^\p{L}\p{N} _-]/gu, '') + (/mp4/.test(r.blob.type) ? '.m4a' : '.webm'), r.blob, r.blob.type), { icon: 'download' }), btn(t('Delete'), async () => { await db.remove('recordings', r.id); recordings(); }, { icon: 'trash' }))); }) : h('p', { class: 'dim' }, t('No recordings. Turn on “Record my voice” in Stage options to keep one.')), { onclose: () => urls.forEach((u) => URL.revokeObjectURL(u)) });
}

async function partyDialog() {
  if (!partySupported()) { dialog(t('Party control by phone'), h('p', {}, t('Phone control needs the Android app as the host. On this device, pass it around and use the singer queue.'))); return; }
  if (!party) {
    dialog(t('Party control by phone'), [h('p', {}, t('Phones on the same Wi-Fi can scan a code and ask to join. You approve each one. The code stops working after four hours or when you end the party.')), h('div', { class: 'row end' }, btn(t('Start a party'), async () => {
      try { await startParty({ songs: () => allSongs().filter((s) => !s.missingAudio).slice(0, 500).map(({ id, title, artist }) => ({ id, title, artist: artist || '' })), queue: () => rota.waiting.map(({ title, singer }) => ({ title, singer })),
        add: (id, singer) => { const s = allSongs().find((x) => x.id === id); if (!s) return false; enqueue(s, singer); rota.waiting = fairOrder(rota.waiting, rota.sung); refreshQueue(); return true; },
        ask: (g, answer) => { if (stageOpen()) { toast(t('{name} wants to join', g), { label: t('Allow'), run: () => answer(true) }); return; } let said = false; dialog(t('{name} wants to join', g), h('div', { class: 'row end' }, btn(t('Decline'), () => { said = true; answer(false); closeDialog(); }), btn(t('Allow'), () => { said = true; answer(true); closeDialog(); }, { kind: 'primary' })), { onclose: () => { if (!said) answer(false); } }); } }); partyDialog(); } catch (err) { toast(t(err.message)); }
    }, { kind: 'primary' }))]);
    return;
  }
  const code = qr(party.url), n = code.length + 8, svg = `M${code.flatMap((r, y) => r.map((d, x) => (d ? `${x + 4} ${y + 4}h1v1h-1z` : ''))).filter(Boolean).join('M')}`;
  const box = h('div', { class: 'qr' }); box.innerHTML = `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="${n}" height="${n}" fill="#fff"/><path d="${svg}" fill="#000"/></svg>`;
  dialog(t('Scan to join'), [box, h('p', { class: 'center dim' }, party.url.split('#')[0]), h('div', { class: 'row end' }, btn(t('End the party'), async () => { await stopParty(); closeDialog(); }, { kind: 'danger' }), btn(t('Done'), closeDialog, { kind: 'primary' }))]);
}
void save; void $;
