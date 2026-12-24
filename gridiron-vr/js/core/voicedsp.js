// Sound processing for the Voice Booth (js/ui/voicebooth.js): find the spoken lines in a recording,
// even out their loudness, and pack them as WAV files (and a ZIP to download). Plain functions on
// Float32Array samples, no Web Audio, so they also run under Node for the tests.

const WIN = 0.02; // seconds per loudness window

// loudness (RMS) of each 20 ms window
export function windowLevels(x, rate) {
  const n = Math.max(1, Math.round(rate * WIN)), out = new Float32Array(Math.ceil(x.length / n));
  for (let w = 0; w < out.length; w++) {
    let s = 0; const a = w * n, b = Math.min(x.length, a + n);
    for (let i = a; i < b; i++) s += x[i] * x[i];
    out[w] = Math.sqrt(s / Math.max(1, b - a));
  }
  return out;
}

// The spoken parts of a recording as [start, end] sample ranges. Loud windows (well above the
// room's own noise) are speech; a pause of at least minGap seconds starts a new line. With
// split = false the whole thing from the first sound to the last is one clip (a chant).
export function findLines(x, rate, { split = true, minGap = 0.65, minLen = 0.22, pad = 0.09 } = {}) {
  const lv = windowLevels(x, rate);
  if (!lv.length) return [];
  const sorted = Float32Array.from(lv).sort();
  const floor = sorted[Math.floor(sorted.length * 0.2)], peak = sorted[sorted.length - 1];
  const thr = Math.max(floor * 3.2, peak * 0.12, 0.006);
  if (peak < 0.012) return []; // nothing but room noise
  const runs = [];
  for (let w = 0; w < lv.length; w++) {
    if (lv[w] < thr) continue;
    const last = runs[runs.length - 1];
    if (last && (!split || (w - last[1]) * WIN < minGap)) last[1] = w + 1; else runs.push([w, w + 1]);
  }
  const n = rate * WIN, p = Math.round(pad * rate);
  return runs.filter(([a, b]) => (b - a) * WIN >= minLen)
    .map(([a, b]) => [Math.max(0, Math.round(a * n) - p), Math.min(x.length, Math.round(b * n) + p)]);
}

// Make a clip about as loud as every other one: its peak at `target`, without boosting room noise
// more than maxGain times. Short fades at both ends so it never clicks.
export function levelClip(x, rate, { target = 0.9, maxGain = 24, fade = 0.012 } = {}) {
  let peak = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; }
  const g = peak > 0 ? Math.min(maxGain, target / peak) : 1, f = Math.max(1, Math.round(fade * rate));
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const e = Math.min(1, i / f, (x.length - 1 - i) / f);
    y[i] = x[i] * g * e;
  }
  return y;
}

// share of samples at the very top (the mic was overloaded: "step back from the phone")
export function clipShare(x) {
  let c = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.985) c++;
  return c / Math.max(1, x.length);
}

export function mixToMono(channels) {
  if (channels.length === 1) return Float32Array.from(channels[0]);
  const n = channels[0].length, y = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) y[i] += c[i] / channels.length;
  return y;
}

// linear resampling (voices only: 24 kHz keeps them clear and small)
export function resample(x, from, to) {
  if (from === to) return x;
  const n = Math.max(1, Math.round(x.length * to / from)), y = new Float32Array(n), k = from / to;
  for (let i = 0; i < n; i++) {
    const t = i * k, a = Math.floor(t), b = Math.min(x.length - 1, a + 1), f = t - a;
    y[i] = x[Math.min(a, x.length - 1)] * (1 - f) + x[b] * f;
  }
  return y;
}

// 16-bit mono WAV: every browser (and the Quest) decodes it
export function encodeWav(x, rate) {
  const buf = new ArrayBuffer(44 + x.length * 2), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) { const s = Math.max(-1, Math.min(1, x[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return buf;
}

// ---- ZIP (stored, no compression: WAV hardly shrinks anyway) ----
let CRC = null;
export function crc32(bytes) {
  if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// files: [{ name, data: Uint8Array }] -> Uint8Array of a .zip
export function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true);
    h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); // 1980-01-01 00:00
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
    c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true);
    c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + size;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let o = 0; for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}
