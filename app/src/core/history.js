// Recent plays and resume positions. Both honour the history-off setting.
import * as db from './db.js';
import { state, snapshot } from './state.js';
import { emit } from './bus.js';

const START_SAVE = 5;     // seconds before a position is worth keeping
export const progress = new Map();
export let recent = [];

export async function loadHistory() {
  recent = (await db.all('history')).sort((a, b) => b.at - a.at);
  progress.clear();
  for (const p of await db.all('progress')) progress.set(p.id, p);
}

export async function recordPlay(item) {
  if (!state.prefs.history) return;
  const old = recent.find((r) => r.id === item.id);
  const row = { id: item.id, item: snapshot(item), at: Date.now(), count: (old?.count || 0) + 1 };
  recent = [row, ...recent.filter((r) => r.id !== item.id)];
  await db.put('history', row);
  for (const extra of recent.splice(500)) await db.remove('history', extra.id);
  emit('history');
}

/** A title counts as finished in its last 60 seconds, provided three quarters has played. */
export function isFinished(pos, dur) { return pos >= dur - Math.min(60, dur * 0.05) && pos >= dur * 0.75; }

export async function saveProgress(item, pos, dur) {
  if (!state.prefs.history || !Number.isFinite(dur) || dur <= 0) return;
  if (isFinished(pos, dur)) {
    if (progress.delete(item.id)) await db.remove('progress', item.id);
    return;
  }
  if (pos < START_SAVE && pos < dur / 4) return;
  const row = { id: item.id, item: snapshot(item), pos, dur, at: Date.now() };
  progress.set(item.id, row);
  await db.put('progress', row);
}

export const resumePoint = (id) => progress.get(id)?.pos || 0;
export const unfinished = () => [...progress.values()].sort((a, b) => b.at - a.at);

export async function clearHistory() {
  recent = [];
  progress.clear();
  await db.clear('history');
  await db.clear('progress');
  state.sessions = {};
  state.lastChannel = null;
  await db.put('kv', {}, 'sessions');
  await db.put('kv', null, 'lastChannel');
  emit('history');
}
