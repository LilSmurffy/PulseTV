// Small QR encoder: byte mode, error level M, versions 1–6. Enough for a local party link.
const SPEC = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]]; // data per block, ecc per block, blocks
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function ecc(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) gen = [...gen, 0].map((c, j) => c ^ (j ? mul(gen[j - 1], EXP[i]) : 0));
  const rem = new Array(n).fill(0);
  for (const byte of data) { const f = byte ^ rem.shift(); rem.push(0); for (let j = 0; j < n; j++) rem[j] ^= mul(gen[j + 1], f); }
  return rem;
}

const MASKS = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];

/** @returns {boolean[][]} rows of dark modules, without a quiet zone */
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const v = SPEC.findIndex((s) => s && bytes.length + 2 <= s[0] * s[2]);
  if (v < 1) throw Error('The link is too long for a code');
  const [per, ec, blocks] = SPEC[v], capacity = per * blocks, bits = [];
  const push = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  push(4, 4); push(bytes.length, 8); bytes.forEach((b) => push(b, 8)); push(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);
  const groups = Array.from({ length: blocks }, (_, i) => data.slice(i * per, (i + 1) * per)), codes = groups.map((g) => ecc(g, ec));
  const stream = [];
  for (let i = 0; i < per; i++) groups.forEach((g) => stream.push(g[i]));
  for (let i = 0; i < ec; i++) codes.forEach((g) => stream.push(g[i]));

  const size = 17 + 4 * v, grid = Array.from({ length: size }, () => new Array(size).fill(null));
  const put = (r, c, on) => { if (r >= 0 && c >= 0 && r < size && c < size) grid[r][c] = !!on; };
  for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      put(r0 + r, c0 + c, ring <= 3 && ring !== 2);
    }
  }
  if (v > 1) for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) put(size - 7 + r, size - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < size - 8; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  const format = (mask) => {
    let d = mask, x = d << 10;                       // level M is 00
    for (let i = 14; i >= 10; i--) if ((x >> i) & 1) x ^= 0x537 << (i - 10);
    x = ((d << 10) | x) ^ 0x5412;
    const bit = (i) => (x >> i) & 1;
    for (let i = 0; i < 6; i++) put(i, 8, bit(i));
    put(7, 8, bit(6)); put(8, 8, bit(7)); put(8, 7, bit(8));
    for (let i = 9; i < 15; i++) put(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) put(8, size - 1 - i, bit(i));
    for (let i = 8; i < 15; i++) put(size - 15 + i, 8, bit(i));
    put(size - 8, 8, 1);
  };
  format(0);
  const free = [];
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let k = 0; k < size; k++) for (const c of [right, right - 1]) { const r = up ? size - 1 - k : k; if (grid[r][c] === null) free.push([r, c]); }
  }
  const bitAt = (i) => (stream[i >> 3] >> (7 - (i & 7))) & 1;
  let best, bestCost = Infinity;
  MASKS.forEach((mask, m) => {
    free.forEach(([r, c], i) => { grid[r][c] = !!((i < stream.length * 8 ? bitAt(i) : 0) ^ mask(r, c)); });
    format(m);
    const cost = penalty(grid);
    if (cost < bestCost) { bestCost = cost; best = grid.map((row) => row.slice()); }
  });
  return best;
}

function penalty(g) {
  const n = g.length; let cost = 0, dark = 0;
  for (const at of [(i, j) => g[i][j], (i, j) => g[j][i]]) for (let i = 0; i < n; i++) {
    for (let j = 0, run = 0, last = null; j < n; j++) { const v = at(i, j); run = v === last ? run + 1 : 1; last = v; if (run === 5) cost += 3; else if (run > 5) cost++; }
    let row = ''; for (let j = 0; j < n; j++) row += at(i, j) ? 1 : 0;
    cost += 40 * ((row.match(/(?=10111010000)/g) || []).length + (row.match(/(?=00001011101)/g) || []).length);
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    dark += g[r][c];
    if (r && c && g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) cost += 3;
  }
  return cost + 10 * Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n));
}
