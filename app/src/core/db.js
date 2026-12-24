// Versioned on-device database. Falls back to memory when storage is blocked,
// so the app still works in private windows.
export const DB_NAME = 'pulsetv';
export const DB_VERSION = 1;
export const STORES = ['kv', 'media', 'playlists', 'history', 'progress', 'lists', 'songs', 'recordings'];

// One entry per schema version. Append to upgrade. Never edit a released step.
const upgrades = [
  (db) => {
    db.createObjectStore('kv');
    for (const name of STORES.slice(1)) db.createObjectStore(name, { keyPath: 'id' });
  },
];

let handle = null;
let memory = null;

const wrap = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export async function openDb(idb = globalThis.indexedDB) {
  if (handle || memory) return !memory;
  try {
    const req = idb.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => { for (let v = e.oldVersion; v < DB_VERSION; v++) upgrades[v](req.result); };
    handle = await Promise.race([wrap(req), new Promise((_, no) => { setTimeout(() => no(Error('Storage timed out')), 6000); })]);
    handle.onversionchange = () => { handle.close(); handle = null; };
    return true;
  } catch {
    memory = Object.fromEntries(STORES.map((s) => [s, new Map()]));
    return false;
  }
}

export const isPersistent = () => !!handle;

async function run(store, mode, fn) {
  if (!handle) throw Error('Database is not open');
  const tx = handle.transaction(store, mode);
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = tx.onerror = () => reject(tx.error || Error('Storage failed'));
  });
  const result = fn(tx.objectStore(store));
  const value = result ? await wrap(result) : undefined;
  await done;
  return value;
}

export async function get(store, key) {
  return memory ? memory[store].get(key) : run(store, 'readonly', (s) => s.get(key));
}
export async function all(store) {
  return memory ? [...memory[store].values()] : run(store, 'readonly', (s) => s.getAll());
}
export async function put(store, value, key) {
  if (memory) { memory[store].set(key ?? value.id, value); return; }
  await run(store, 'readwrite', (s) => (store === 'kv' ? s.put(value, key) : s.put(value)));
}
export async function putAll(store, values) {
  if (memory) { for (const v of values) memory[store].set(v.id, v); return; }
  await run(store, 'readwrite', (s) => { for (const v of values) s.put(v); });
}
export async function remove(store, key) {
  if (memory) { memory[store].delete(key); return; }
  await run(store, 'readwrite', (s) => s.delete(key));
}
export async function clear(store) {
  if (memory) { memory[store].clear(); return; }
  await run(store, 'readwrite', (s) => s.clear());
}
