import workerSource from 'worker:./worker.js';

let worker, serial = 0;
const waiting = new Map();

export function parseInBackground(job, payload) {
  if (!worker) {
    worker = new Worker(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));
    worker.onmessage = ({ data }) => {
      const w = waiting.get(data.id); waiting.delete(data.id);
      if (data.error) w?.reject(Error(data.error)); else w?.resolve(data.value);
    };
    worker.onerror = () => { for (const w of waiting.values()) w.reject(Error('The file could not be read')); waiting.clear(); worker = null; };
  }
  return new Promise((resolve, reject) => { const id = ++serial; waiting.set(id, { resolve, reject }); worker.postMessage({ id, job, ...payload }); });
}
