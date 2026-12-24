// Fair singer order: whoever has waited longest since their last turn sings next.
// Each person's own songs stay in the order they chose them.
export function fairOrder(entries, sung = []) {
  const lastTurn = new Map(), turns = new Map(), arrived = new Map(), waiting = new Map();
  sung.forEach((e, i) => { lastTurn.set(e.singer, i); turns.set(e.singer, (turns.get(e.singer) || 0) + 1); });
  entries.forEach((e, i) => {
    if (!arrived.has(e.singer)) arrived.set(e.singer, i);
    if (!waiting.has(e.singer)) waiting.set(e.singer, []);
    waiting.get(e.singer).push(e);
  });
  const out = [];
  let clock = sung.length;
  while (out.length < entries.length) {
    const next = [...waiting.keys()].filter((s) => waiting.get(s).length)
      .sort((a, b) => (lastTurn.get(a) ?? -1) - (lastTurn.get(b) ?? -1) || arrived.get(a) - arrived.get(b))[0];
    out.push(waiting.get(next).shift());
    lastTurn.set(next, clock++);
  }
  return out;
}
