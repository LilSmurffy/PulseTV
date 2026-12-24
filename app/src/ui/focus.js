// Arrow keys move to the nearest control, for TV remotes and keyboards.
const SELECT = 'button:not([disabled]),a[href],input:not([disabled]):not([hidden]),select,textarea,[tabindex="0"]';
export const nearest = (from, boxes, dir) => {
  const cx = (r) => r.left + r.width / 2, cy = (r) => r.top + r.height / 2, [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[dir];
  let best = null, cost = Infinity;
  for (const b of boxes) {
    const r = b.rect, along = dx ? (dx > 0 ? r.left - from.right : from.left - r.right) : dy > 0 ? r.top - from.bottom : from.top - r.bottom;
    if (along < -4 - (dx ? from.width : from.height) * 0.3 || (dx ? (cx(r) - cx(from)) * dx : (cy(r) - cy(from)) * dy) <= 1) continue;
    const overlap = dx ? Math.min(r.bottom, from.bottom) - Math.max(r.top, from.top) : Math.min(r.right, from.right) - Math.max(r.left, from.left);
    const across = overlap > 0 ? 0 : -overlap, drift = dx ? Math.abs(cy(r) - cy(from)) : Math.abs(cx(r) - cx(from)) * 0.3;
    const c = Math.max(0, along) + across * 3 + drift * 0.3;
    if (c < cost) { cost = c; best = b; }
  }
  return best;
};
export function initFocus() {
  document.addEventListener('keydown', (e) => {
    if (!/^Arrow/.test(e.key) || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const at = document.activeElement, typing = at?.matches?.('textarea,select,input:not([type=checkbox]):not([type=range])'), side = /Left|Right/.test(e.key);
    if ((typing && (side || at.matches('textarea,select'))) || (at?.type === 'range' && side)) return;
    const d = document.getElementById('dialog'), stage = document.querySelector('.stage'), full = document.querySelector('#player.full'), root = d.open ? d : stage || full || document.body;
    const boxes = [...root.querySelectorAll(SELECT)].filter((el) => el !== at && !el.closest('[inert]') && el.offsetParent !== null).map((el) => ({ el, rect: el.getBoundingClientRect() })).filter((b) => b.rect.width && b.rect.height);
    if (!boxes.length) return;
    const next = at && at !== document.body && root.contains(at) ? nearest(at.getBoundingClientRect(), boxes, e.key) : boxes[0];
    if (next) { e.preventDefault(); next.el.focus({ preventScroll: true }); next.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  });
}
