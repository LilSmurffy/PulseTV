// McLeod pitch method (normalised square difference). Runs locally on short microphone windows.
export const MIN_HZ = 70, MAX_HZ = 1100;
export const hzToMidi = (hz) => 69 + 12 * Math.log2(hz / 440);

export function level(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/** @returns {{hz:number, clarity:number, level:number}|null} null when nobody is singing a clear note */
export function detectPitch(samples, rate, { gate = 0.01, clarity = 0.82 } = {}) {
  const loud = level(samples);
  if (loud < gate) return null;
  const n = samples.length, lo = Math.floor(rate / MAX_HZ), hi = Math.min(Math.ceil(rate / MIN_HZ), n >> 1);
  const nsdf = new Float32Array(hi + 2);
  let energy = 0;
  for (let i = 0; i < n; i++) energy += 2 * samples[i] * samples[i];
  for (let tau = 0; tau <= hi + 1; tau++) {
    let acf = 0;
    for (let i = 0; i < n - tau; i++) acf += samples[i] * samples[i + tau];
    nsdf[tau] = energy > 0 ? (2 * acf) / energy : 0;
    energy -= samples[tau] * samples[tau] + samples[n - 1 - tau] * samples[n - 1 - tau];
  }
  // Collect the highest point of each positive region after the first dip.
  const peaks = [];
  let tau = 1;
  while (tau < hi && nsdf[tau] > 0) tau++;
  for (; tau < hi; tau++) {
    if (nsdf[tau] <= 0) continue;
    let best = tau;
    while (tau < hi && nsdf[tau] > 0) { if (nsdf[tau] > nsdf[best]) best = tau; tau++; }
    if (best >= lo && nsdf[best] >= nsdf[best - 1] && nsdf[best] >= nsdf[best + 1]) peaks.push(best);
  }
  if (!peaks.length) return null;
  const top = Math.max(...peaks.map((p) => nsdf[p]));
  if (top < clarity) return null;
  const pick = peaks.find((p) => nsdf[p] >= top * 0.93);
  const a = nsdf[pick - 1], b = nsdf[pick], c = nsdf[pick + 1], bend = a - 2 * b + c;
  const hz = rate / (pick + (bend ? (a - c) / (2 * bend) : 0));
  return hz >= MIN_HZ && hz <= MAX_HZ ? { hz, clarity: b, level: loud } : null;
}
