// MD5 is required by the Subsonic sign-in protocol. It is not used for anything else.
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);

export function md5(text) {
  const src = new TextEncoder().encode(text), n = ((src.length + 8) >> 6) + 1, view = new DataView(new ArrayBuffer(n * 64));
  src.forEach((b, i) => view.setUint8(i, b));
  view.setUint8(src.length, 0x80);
  view.setUint32(n * 64 - 8, src.length * 8, true);
  let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let block = 0; block < n; block++) {
    let [a, b, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      const [f, g] = r === 0 ? [(b & c) | (~b & d), i] : r === 1 ? [(d & b) | (~d & c), (5 * i + 1) % 16] : r === 2 ? [b ^ c ^ d, (3 * i + 5) % 16] : [c ^ (b | ~d), (7 * i) % 16];
      const x = (a + f + K[i] + view.getUint32(block * 64 + g * 4, true)) | 0, s = S[r * 4 + (i % 4)];
      a = d; d = c; c = b; b = (b + ((x << s) | (x >>> (32 - s)))) | 0;
    }
    h = [h[0] + a, h[1] + b, h[2] + c, h[3] + d].map((v) => v | 0);
  }
  const out = new DataView(new ArrayBuffer(16));
  h.forEach((v, i) => out.setInt32(i * 4, v, true));
  return Array.from(new Uint8Array(out.buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}
