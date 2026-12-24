// Heavy text parsing runs here so scrolling stays smooth.
import { parseM3u, dedupe } from '../parse/m3u.js';
import { parseXmltv } from '../parse/xmltv.js';

const jobs = {
  m3u: ({ text, options }) => { const r = parseM3u(text, options); return { ...r, channels: dedupe(r.channels) }; },
  xmltv: ({ text, channels }) => parseXmltv(text, channels),
};
self.onmessage = async ({ data }) => {
  try {
    let { text } = data;
    if (text instanceof Blob) {
      const zipped = new Uint8Array(await text.slice(0, 2).arrayBuffer());
      const stream = zipped[0] === 0x1f && zipped[1] === 0x8b ? text.stream().pipeThrough(new DecompressionStream('gzip')) : text.stream();
      const reader = stream.getReader(), decoder = new TextDecoder();
      let size = 0; text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((size += value.length) > 200e6) throw Error('The file is too large');
        text += decoder.decode(value, { stream: true });
      }
    }
    self.postMessage({ id: data.id, value: jobs[data.job]({ ...data, text }) });
  } catch (err) { self.postMessage({ id: data.id, error: err.message }); }
};
