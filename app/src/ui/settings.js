import { h, icon, fill } from './dom.js';
import { t, num, countryName } from '../core/i18n.js';
import { state, setPref, save } from '../core/state.js';
import * as db from '../core/db.js';
import { clearHistory } from '../core/history.js';
import { createBackup, readBackup, restoreBackup } from '../core/backup.js';
import { contacted } from '../core/net.js';
import { native } from '../core/native.js';
import { lib } from '../core/library.js';
import { player } from './player.js';
import { btn, chips, confirm, dialog, field, pickFiles, saveFile, section, toast, toggle } from './components.js';
import { openPage } from './actions.js';
import { arrange } from './home.js';
import { loadGuide, GUIDE, updateDirectory } from './live.js';
import { go } from './router.js';

export const VERSION = '4.0.0';
const row = (ic, title, note, fn) => h('button', { class: 'opt', type: 'button', onclick: fn }, icon(ic), h('span', { class: 'grow' }, h('b', {}, title), note && h('small', {}, note)), icon('chevron'));

export function renderSettings(root) {
  const p = state.prefs, again = () => renderSettings(root), pref = (key, label, hint, after) => toggle(label, hint, !!p[key], async (v) => { await setPref(key, v); after?.(v); });
  const provider = (key, label, hint, after) => toggle(label, hint, p.providers[key], async (v) => { p.providers[key] = v; await setPref('providers', p.providers); if (v) after?.(); }, { disabled: p.localOnly });
  const name = field(t('Your name'), { value: p.name, maxLength: 40, placeholder: t('Optional'), onchange: (e) => setPref('name', e.target.value.trim()) });
  fill(root, h('div', { class: 'pageHead' }, h('h1', { class: 'pageTitle' }, t('Settings'))),
    section(t('Look and language'), [
      h('div', { class: 'optBlock' }, h('b', {}, t('Theme')), chips([['system', t('System')], ['light', t('Light')], ['dark', t('Dark')], ['black', t('True black')]], p.theme, (v) => setPref('theme', v), t('Theme'))),
      h('div', { class: 'optBlock' }, h('b', {}, t('Accent')), chips([['mint', t('Mint')], ['iris', t('Iris')], ['ember', t('Ember')], ['lime', t('Lime')]], p.accent, (v) => setPref('accent', v), t('Accent'))),
      h('div', { class: 'optBlock' }, h('b', {}, t('Language')), chips([['', t('Automatic')], ['en', 'English'], ['ms', 'Bahasa Melayu']], p.language, async (v) => { await setPref('language', v); again(); }, t('Language'))),
      name, pref('reduceMotion', t('Reduce motion'), t('Turns off transitions and moving effects.')), navigator.vibrate || native.has('haptic') ? pref('haptics', t('Touch feedback'), t('A light vibration on key actions.')) : null, row('home', t('Arrange Home'), t('Pin, reorder or hide sections'), arrange)]),
    section(t('Playback'), [pref('startMuted', t('Start muted'), '', (v) => player.setMuted(v)), pref('hideFailed', t('Hide channels that failed'), t('Based on playback on this device in the last 30 minutes.')), row('volume', t('Test sound and picture'), t('Checks this device without a network'), testCard)]),
    section(t('Online sources'), [
      toggle(t('Local-only mode'), t('PulseTV makes no network requests. Local files, playlists and karaoke keep working.'), p.localOnly, async (v) => { if (v && player.item && !/^local-/.test(player.item.id)) player.stop(); await setPref('localOnly', v); again(); }),
      provider('films', t('Free films'), t('Contacts: {hosts}', { hosts: 'commons.wikimedia.org, upload.wikimedia.org, query.wikidata.org' })), provider('channels', t('Worldwide channels'), t('The list is built in. Contacts each broadcaster when you play.')), provider('radio', t('World radio'), t('The list is built in. Contacts each station when you play.')),
      provider('guide', t('Malaysian TV guide'), t('Contacts: {hosts}', { hosts: 'weareblahs.github.io' }), () => loadGuide(GUIDE)), provider('store', t('Store listings'), t('Contacts: {hosts}', { hosts: 'mzstatic.com' }) + ' · ' + t('posters only')),
      toggle(t('Online artwork'), t('Load posters and logos from their sources.'), p.externalArt, (v) => setPref('externalArt', v), { disabled: p.localOnly }), p.providers.channels && !p.localOnly ? row('refresh', t('Update worldwide channels'), 'iptv-org.github.io', updateDirectory) : null]),
    section(t('Privacy and data'), [
      toggle(t('Keep history'), t('Recent plays and resume points, on this device only.'), p.history, async (v) => { await setPref('history', v); if (!v) await clearHistory(); }), row('eye', t('Where PulseTV connected'), t('{n} addresses since the app opened', { n: contacted.size }), showContacts),
      row('download', t('Back up'), t('Settings, playlists, saved items and history. No media files or passwords.'), backup), row('upload', t('Restore a backup'), t('Replaces your current settings and lists'), restore), row('trash', t('Clear all data'), t('Removes everything PulseTV saved on this device'), clearAll),
      h('p', { class: 'dim pad' }, t('PulseTV has no ads, accounts or tracking. Live broadcasters may show commercials in their own feed.'))]),
    section(t('About'), [row('info', 'PulseTV ' + VERSION, { web: t('Browser'), android: 'Android', ios: 'iOS', windows: 'Windows' }[native.platform], () => about()), row('external', t('Source code'), 'github.com/LilSmurffy/PulseTV', () => openPage('https://github.com/LilSmurffy/PulseTV')), db.isPersistent() ? null : h('p', { class: 'error pad' }, t('Storage is blocked in this window, so changes last until you close it.'))]));
}

const showContacts = () => dialog(t('Where PulseTV connected'), contacted.size ? [h('p', { class: 'dim' }, t('Addresses contacted since the app opened. This list is not saved or sent.')), h('ul', { class: 'plain' }, [...contacted].sort((a, b) => b[1] - a[1]).map(([host, n]) => h('li', {}, h('b', {}, host), h('small', {}, num(n)))))] : h('p', {}, t('No connections since the app opened.')));

async function backup() { saveFile(`PulseTV backup ${new Date().toISOString().slice(0, 10)}.json`, await createBackup()); toast(t('Backup created')); }
async function restore() {
  const [file] = await pickFiles({ accept: '.json,application/json', multiple: false }); if (!file) return;
  try { const data = readBackup(await file.text()); confirm(t('Restore this backup?'), t('It contains {a} saved items and {b} playlists. Your current settings, saved items, playlists and history are replaced. Media files stay.', { a: data.state.favourites.length, b: data.tables.playlists.length }), t('Restore'), async () => { player.stop(); await restoreBackup(data); location.reload(); }); } catch (err) { toast(t(err.message)); }
}
const clearAll = () => confirm(t('Clear all data?'), t('Settings, saved items, playlists, channel lists, connected libraries, copies of your media and recordings are deleted from this device. This cannot be undone.'), t('Delete everything'), async () => {
  player.stop(); for (const s of lib.servers) await native.secrets.remove('server:' + s.id).catch(() => {});
  for (const s of db.STORES) await db.clear(s);
  await db.put('kv', { from: 'cleared', at: Date.now() }, 'migrated');
  try { Object.keys(localStorage).filter((k) => k.startsWith('ptv.')).forEach((k) => localStorage.removeItem(k)); indexedDB.deleteDatabase('pulse-personal'); indexedDB.deleteDatabase('pulse-directory-v1'); } catch { /* storage blocked */ }
  location.reload();
});

function testCard() {
  let ctx, frame; const c = h('canvas', { width: 640, height: 360, class: 'test' }), out = h('p', { role: 'status' }, t('Listen for the left side, then the right.'));
  const g = c.getContext('2d'); let x = 0;
  const draw = () => { ['#F6F7FA', '#E8D44D', '#4DD8E8', '#4DE88A', '#E84DD0', '#E85A4D', '#4D6BE8'].forEach((k, i) => { g.fillStyle = k; g.fillRect(i * 92, 0, 92, 360); }); g.fillStyle = '#0D1017'; x = (x + 4) % 700; g.fillRect(x - 60, 150, 60, 60); frame = requestAnimationFrame(draw); }; draw();
  dialog(t('Test sound and picture'), [c, out, h('div', { class: 'row end' }, btn(t('Play the test'), () => { player.pause(); ctx?.close(); ctx = new AudioContext(); [[-1, t('Left')], [1, t('Right')], [-1, t('Left')], [1, t('Right')]].forEach(([side, label], i) => { const o = ctx.createOscillator(), v = ctx.createGain(), pan = ctx.createStereoPanner(); pan.pan.value = side; o.frequency.value = side < 0 ? 440 : 660; v.gain.value = 0.2; o.connect(v).connect(pan).connect(ctx.destination); o.start(ctx.currentTime + i * 0.8); o.stop(ctx.currentTime + i * 0.8 + 0.6); setTimeout(() => { out.textContent = label; }, i * 800); }); }, { kind: 'primary', icon: 'play' }))], { onclose: () => { cancelAnimationFrame(frame); ctx?.close(); } });
}
const about = () => dialog('PulseTV ' + VERSION, [h('p', {}, t('Free and open source under the MIT licence.')), h('p', { class: 'dim' }, t('Uses hls.js, DM Sans and Lucide icons. Channel data from IPTV-org, stations from Radio Browser, and films from Wikidata and Wikimedia Commons.')), h('p', { class: 'dim' }, t('Channel and film names belong to their owners.'))]);
void countryName; void save; void go;
