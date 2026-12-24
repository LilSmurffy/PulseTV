import { shuffle as mix } from '../core/util.js';

/** Ordered play queue with shuffle that can be undone. */
export class Queue {
  constructor(data = {}) {
    this.items = data.items || [];
    this.index = Math.min(Math.max(data.index ?? (this.items.length ? 0 : -1), -1), this.items.length - 1);
    this.repeat = data.repeat || 'off';           // off | all | one
    this.original = data.original || null;        // order before shuffling
  }

  get current() { return this.items[this.index]; }
  get shuffled() { return !!this.original; }

  set(items, index = 0) { this.items = items.slice(); this.index = items.length ? index : -1; this.original = null; }

  setShuffle(on, random) {
    if (on === this.shuffled) return;
    const now = this.current;
    if (on) {
      this.original = this.items.slice();
      const rest = this.items.filter((_, i) => i !== this.index);
      this.items = now ? [now, ...mix(rest, random)] : mix(rest, random);
      this.index = now ? 0 : -1;
    } else {
      const known = new Set(this.items);
      const kept = this.original.filter((x) => known.has(x));
      this.items = [...kept, ...this.items.filter((x) => !this.original.includes(x))];
      this.index = this.items.indexOf(now);
      this.original = null;
    }
  }

  /** Next index, or -1 at the end. `auto` is true when a track finished by itself. */
  peek(step = 1, auto = false) {
    if (!this.items.length) return -1;
    if (auto && this.repeat === 'one') return this.index;
    const i = this.index + step;
    if (i >= 0 && i < this.items.length) return i;
    return this.repeat === 'all' || !auto && this.wrap ? (i + this.items.length) % this.items.length : -1;
  }

  insertNext(item) { this.items.splice(this.index + 1, 0, item); this.original?.push(item); }
  append(...items) { this.items.push(...items); this.original?.push(...items); if (this.index < 0) this.index = 0; }

  remove(i) {
    const [gone] = this.items.splice(i, 1);
    if (this.original) this.original.splice(this.original.indexOf(gone), 1);
    if (i < this.index || this.index >= this.items.length) this.index--;
    return gone;
  }

  move(from, to) {
    if (from === to || to < 0 || to >= this.items.length) return;
    const now = this.current;
    this.items.splice(to, 0, ...this.items.splice(from, 1));
    this.index = this.items.indexOf(now);
  }

  toJSON() { return { items: this.items, index: this.index, repeat: this.repeat, original: this.original }; }
}
