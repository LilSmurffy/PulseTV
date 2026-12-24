// Tiny synchronous event bus. Each subsystem owns its event names.
const handlers = new Map();

export function on(name, fn) {
  if (!handlers.has(name)) handlers.set(name, new Set());
  handlers.get(name).add(fn);
  return () => handlers.get(name).delete(fn);
}

export function emit(name, detail) {
  for (const fn of [...(handlers.get(name) || [])]) {
    try { fn(detail); } catch (err) { console.error(`[bus] ${name}`, err); }
  }
}
