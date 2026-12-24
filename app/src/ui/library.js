import { h, fill } from './dom.js';
import { t, day, time } from '../core/i18n.js';
import { state, save } from '../core/state.js';
import { recent, clearHistory } from '../core/history.js';
import { btn, chips, confirm, empty, iconBtn } from './components.js';
import { mediaRow, posterCard, playItem } from './actions.js';
import { filmPage } from './movies.js';
import { go } from './router.js';

let view = 'saved';
export function renderLibrary(root) {
  const body = h('div');
  const paint = () => {
    if (view === 'saved') {
      const groups = [['tv', t('Channels')], ['radio', t('Radio')], ['track', t('Tracks')], ['film', t('Films')], ['video', t('My videos')], ['song', t('Karaoke')]].map(([k, l]) => [l, state.favourites.filter((x) => x.kind === k), k]).filter((g) => g[1].length);
      fill(body, groups.length ? groups.map(([l, list, k]) => h('section', { class: 'sec' }, h('header', {}, h('h2', {}, l)), k === 'film' || k === 'video' ? h('div', { class: 'grid posters' }, list.map((x) => h('div', { class: 'cell' }, posterCard(x, () => (k === 'film' ? filmPage(x) : playItem(x)))))) : h('div', { class: 'stackRows' }, list.map((x) => mediaRow(x, { queue: () => list }))))) : empty('heart', t('Nothing saved yet'), t('Tap a heart anywhere in PulseTV to keep it here.')));
    } else if (view === 'history') {
      fill(body, recent.length ? [h('div', { class: 'row end' }, btn(t('Clear history'), () => confirm(t('Clear history?'), t('This removes recent plays, resume points and saved queues from this device.'), t('Clear'), async () => { await clearHistory(); paint(); }), { icon: 'trash' })), h('div', { class: 'stackRows' }, recent.slice(0, 200).map((r) => mediaRow(r.item, { sub: day(r.at) + ' · ' + time(r.at) })))] : empty('clock', state.prefs.history ? t('No history yet') : t('History is off'), state.prefs.history ? t('Things you play appear here, on this device only.') : t('You can turn it on in Settings.')));
    } else fill(body, state.reminders.length ? state.reminders.slice().sort((a, b) => a.start - b.start).map((r) => h('div', { class: 'opt' }, h('span', { class: 'grow' }, h('b', {}, r.title), h('small', {}, [r.channel, day(r.start), time(r.start)].filter(Boolean).join(' · '))), iconBtn('close', t('Remove reminder'), async () => { state.reminders = state.reminders.filter((x) => x !== r); await save('reminders'); paint(); }))) : empty('bell', t('No reminders'), t('Set one from a channel’s schedule.'), btn(t('Open Live TV'), () => go('live'))));
  };
  fill(root, h('div', { class: 'pageHead' }, h('h1', { class: 'pageTitle' }, t('Library'))), chips([['saved', t('Saved')], ['history', t('History')], ['reminders', t('Reminders')]], view, (v) => { view = v; paint(); }, t('Library sections')), body);
  paint();
}
