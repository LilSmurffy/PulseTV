// Optional bridge to the Android, iOS and Windows shells. Everything degrades to web behaviour.
//
// JS → shell: a JSON message { id, type, ...data }.  Shell → JS: window.__pulse(type, data).
import { emit } from './bus.js';

const waiting = new Map();
let serial = 0;
const info = globalThis.__pulseShell || (globalThis.PulseNative?.info ? JSON.parse(globalThis.PulseNative.info()) : { platform: 'web', features: [] });

function post(message) {
  const text = JSON.stringify(message);
  if (globalThis.PulseNative?.post) globalThis.PulseNative.post(text);                       // Android
  else if (globalThis.webkit?.messageHandlers?.pulse) globalThis.webkit.messageHandlers.pulse.postMessage(text); // iOS
  else if (globalThis.chrome?.webview) globalThis.chrome.webview.postMessage(text);          // Windows
}

globalThis.__pulse = (type, data) => {
  if (type === 'reply') {
    const w = waiting.get(data.id);
    if (!w) return;
    waiting.delete(data.id);
    if (data.error) w.reject(Error(data.error)); else w.resolve(data.value);
  } else emit('native:' + type, data);
};

function ask(type, data = {}, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    waiting.set(id, { resolve, reject });
    setTimeout(() => { if (waiting.delete(id)) reject(Error('The app did not answer')); }, timeout);
    post({ id, type, ...data });
  });
}

const memorySecrets = new Map();

export const native = {
  platform: info.platform,
  has: (feature) => info.features.includes(feature),
  tell: (type, data = {}) => { if (info.platform !== 'web') post({ type, ...data }); },
  ask,
  fetchText: (req) => ask('fetch', req, (req.timeout || 20000) + 2000),
  // Credentials live in the platform keystore. In a browser they last for the session only.
  secrets: {
    durable: info.features.includes('secrets'),
    async get(key) { return this.durable ? ask('secretGet', { key }) : memorySecrets.get(key); },
    async set(key, value) { if (this.durable) await ask('secretSet', { key, value }); else memorySecrets.set(key, value); },
    async remove(key) { if (this.durable) await ask('secretRemove', { key }); else memorySecrets.delete(key); },
  },
};
