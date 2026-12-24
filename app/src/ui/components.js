import { h, icon, $, $$, fill } from './dom.js';
import { t } from '../core/i18n.js';
import { state, isFavourite, toggleFavourite } from '../core/state.js';
import { hashId } from '../core/util.js';
import { native } from '../core/native.js';
import { contacted } from '../core/net.js';

export const haptic = () => { if (state.prefs.haptics) { if (native.has('haptic')) native.tell('haptic'); else navigator.vibrate?.(8); } };

export const btn = (label, onclick, { icon: ic, kind = '', ...rest } = {}) => h('button', { class: 'btn ' + kind, type: 'button', onclick, ...rest }, ic && icon(ic), label);
export const iconBtn = (ic, label, onclick, cls = '', rest = {}) => h('button', { class: 'ib ' + cls, type: 'button', 'aria-label': label, title: label, onclick, ...rest }, icon(ic));

export function heart(item, cls = '') {
  const el = iconBtn('heart', '', async (e) => {
    e.stopPropagation(); haptic();
    const on = await toggleFavourite(item); paint(on);
    toast(on ? t('Saved to your library') : t('Removed from your library'));
  }, 'heart ' + cls);
  const paint = (on) => { el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); el.title = on ? t('Remove from library') : t('Save to library'); el.setAttribute('aria-label', el.title + ': ' + item.title); };
  paint(isFavourite(item.id));
  return el;
}

export const chips = (options, current, onpick, label) => {
  const row = h('div', { class: 'chips', role: 'group', 'aria-label': label });
  for (const o of options) {
    const [value, text] = Array.isArray(o) ? o : [o, o];
    row.append(h('button', { class: 'chip', type: 'button', 'aria-pressed': String(value === current), onclick: () => { haptic(); $$('.chip', row).forEach((c) => c.setAttribute('aria-pressed', 'false')); row.children[options.indexOf(o)].setAttribute('aria-pressed', 'true'); onpick(value); } }, text));
  }
  return row;
};

export const hue = (s) => parseInt(hashId(String(s)).slice(-4), 36) % 360;
export const externalArt = (url) => {
  if (!url) return '';
  if (/^(blob|data):/.test(url)) return url;
  if (state.prefs.localOnly || !state.prefs.externalArt) return '';
  try { const host = new URL(url).host; contacted.set(host, (contacted.get(host) || 0) + 1); } catch { return ''; }
  return url;
};

/** Artwork with a drawn fallback. shape: cover | poster | logo */
export function art(item, shape = 'cover') {
  const src = externalArt(item.art), box = h('span', { class: `art ${shape}`, style: { '--h': hue(item.album || item.title) } });
  const ic = { tv: 'tv', radio: 'radio', film: 'film', video: 'film', song: 'mic' }[item.kind] || 'music';
  box.append(shape === 'logo' && item.kind === 'tv' ? h('b', {}, initials(item.title)) : icon(ic));
  if (!src && item.server && item.cover && !state.prefs.localOnly) serverArt(item, box);
  if (src) box.append(h('img', { src, alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', onerror: (e) => e.target.remove(), onload: (e) => e.target.classList.add('in') }));
  return box;
}
async function serverArt(item, box) {
  const [{ serverCover }, { lib }] = await Promise.all([import('../providers/servers.js'), import('../core/library.js')]);
  const config = lib.servers.find((s) => s.id === item.server);
  const src = config && await serverCover(config, item.cover).catch(() => '');
  if (src) box.append(h('img', { src, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: (e) => e.target.remove(), onload: (e) => e.target.classList.add('in') }));
}
const initials = (s) => (s.length <= 4 ? s : s.split(/\s+/).map((w) => w[0]).join('').slice(0, 3)).toUpperCase();

/** A picture replaces the icon when `ic` names one: tv, film, music or radio, prefixed with 'pic:'. */
export const empty = (ic, title, text, ...actions) => h('div', { class: 'empty' }, ic.startsWith('pic:') ? h('div', { class: 'picture pic-' + ic.slice(4), 'aria-hidden': 'true' }) : icon(ic), h('h3', {}, title), h('p', {}, text), actions.length ? h('div', { class: 'row wrap center' }, actions) : null);

export const section = (title, content, action) => h('section', { class: 'sec' }, h('header', {}, h('h2', {}, title), action), content);
export const rail = (cards, label) => h('div', { class: 'rail', role: 'list', 'aria-label': label }, cards.map((c) => h('div', { role: 'listitem' }, c)));

export const searchBox = (placeholder, value, oninput) => {
  let timer;
  return h('label', { class: 'search' }, icon('search'), h('input', { type: 'search', placeholder, 'aria-label': placeholder, value: value || '', autocomplete: 'off', spellcheck: false,
    oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => oninput(e.target.value), 120); } }));
};

export const toggle = (label, hint, value, onchange, rest = {}) => h('label', { class: 'opt' }, h('span', { class: 'grow' }, h('b', {}, label), hint && h('small', {}, hint)),
  h('input', { type: 'checkbox', role: 'switch', checked: value, onchange: (e) => { haptic(); onchange(e.target.checked, e.target); }, ...rest }));

export const field = (label, props) => h('label', { class: 'field' }, h('span', {}, label), h(props.rows ? 'textarea' : 'input', { autocomplete: 'off', ...props }));

// ── Dialogs ──────────────────────────────────────────────────────────────────
let opener = null, closing = null;
export function dialog(title, content, { onclose, wide } = {}) {
  const d = $('#dialog');
  if (!d.open) opener = document.activeElement;
  closing?.(); closing = onclose || null;
  d.className = wide ? 'wide' : '';
  fill(d, h('header', {}, h('h2', { id: 'dialogTitle' }, title), iconBtn('close', t('Close'), closeDialog)), h('div', { class: 'body' }, content));
  if (!d.open) d.showModal();
  return d;
}
export function closeDialog() {
  const d = $('#dialog'), done = closing; closing = null;
  if (d.open) d.close();
  done?.();
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}
export function initDialog() {
  const d = $('#dialog');
  d.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(); });
  d.addEventListener('click', (e) => { if (e.target === d) closeDialog(); });
}
export const confirm = (title, text, label, action) => dialog(title, [h('p', {}, text), h('div', { class: 'row end' }, btn(t('Cancel'), closeDialog), btn(label, async () => { closeDialog(); await action(); }, { kind: 'danger' }))]);
export const menu = (title, entries) => dialog(title, h('div', { class: 'menu' }, entries.filter(Boolean).map(([ic, label, fn, note]) => h('button', { type: 'button', onclick: () => { closeDialog(); fn(); } }, icon(ic), h('span', { class: 'grow' }, label, note && h('small', {}, note))))));

let toastTimer;
export function toast(text, action) {
  const el = $('#toast');
  fill(el, h('span', {}, text), action && h('button', { type: 'button', onclick: () => { el.classList.remove('on'); action.run(); } }, action.label));
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), action ? 7000 : 3200);
}

/** Opens the system file picker. Access is limited to what the person chooses. */
export function pickFiles({ accept, multiple = true }) {
  return new Promise((resolve) => {
    const el = h('input', { type: 'file', multiple, accept, hidden: true, onchange: () => { resolve([...el.files]); el.remove(); }, oncancel: () => { resolve([]); el.remove(); } });
    document.body.append(el); el.click();
  });
}
export function saveFile(name, content, type = 'application/json') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  if (native.has('saveFile')) {
    const r = new FileReader();
    r.onload = () => native.ask('saveFile', { name, mime: blob.type || type, data: r.result.split(',')[1] }, 600000).then((ok) => { if (ok) toast(t('Saved')); }).catch((e) => toast(e.message));
    r.readAsDataURL(blob);
    return;
  }
  const url = URL.createObjectURL(blob), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Renders only the rows on screen. Works for tens of thousands of items. */
export function virtualList({ items, rowHeight, render, scroller = $('#main'), label, columns = () => 1 }) {
  const box = h('div', { class: 'vlist', role: 'list', 'aria-label': label });
  const shown = new Map();
  let cols = 1, top = 0;
  const measure = () => {
    cols = Math.max(1, columns(box.clientWidth || 360));
    box.style.height = Math.ceil(items.length / cols) * rowHeight + 'px';
    top = box.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    for (const el of shown.values()) el.remove();
    shown.clear(); paint();
  };
  const paint = () => {
    if (!box.isConnected) { stop(); return; }
    const from = Math.max(0, Math.floor((scroller.scrollTop - top) / rowHeight) - 6) * cols;
    const to = Math.min(items.length, (Math.ceil((scroller.scrollTop - top + scroller.clientHeight) / rowHeight) + 6) * cols);
    for (const [i, el] of shown) if ((i < from || i >= to) && !el.contains(document.activeElement)) { el.remove(); shown.delete(i); }
    const fresh = document.createDocumentFragment();
    for (let i = from; i < to; i++) if (!shown.has(i)) {
      const el = render(items[i], i);
      el.setAttribute('role', 'listitem'); el.setAttribute('aria-posinset', i + 1); el.setAttribute('aria-setsize', items.length);
      el.style.cssText += `;position:absolute;height:${rowHeight}px;width:${100 / cols}%;left:${(i % cols) * 100 / cols}%;transform:translateY(${Math.floor(i / cols) * rowHeight}px)`;
      shown.set(i, el); fresh.append(el);
    }
    box.append(fresh);
  };
  let frame = 0;
  const onscroll = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(); }); };
  const resize = new ResizeObserver(() => { if (box.isConnected) measure(); });
  const stop = () => { scroller.removeEventListener('scroll', onscroll); resize.disconnect(); };
  scroller.addEventListener('scroll', onscroll, { passive: true });
  requestAnimationFrame(() => { measure(); resize.observe(box); });
  box.refresh = () => { for (const el of shown.values()) el.remove(); shown.clear(); paint(); };
  return box;
}

export const skeleton = (n = 6) => h('div', { class: 'skeleton', role: 'status', 'aria-label': t('Loading') }, Array.from({ length: n }, () => h('i')));
