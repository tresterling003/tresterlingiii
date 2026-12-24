// Voice Booth sound processing (js/core/voicedsp.js). Run from gridiron-vr/:  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findLines, levelClip, encodeWav, makeZip, crc32, resample, clipShare } from '../js/core/voicedsp.js';
import { clipName } from '../js/core/voicestore.js';

const RATE = 24000;
// a fake recording: room hiss, with "lines" (a buzzy tone) at the given [start, end] seconds
function take(lines, len, loud = 0.5) {
  const x = new Float32Array(Math.round(len * RATE));
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let i = 0; i < x.length; i++) x[i] = rnd() * 0.004;
  for (const [a, b] of lines) for (let i = Math.round(a * RATE); i < Math.round(b * RATE); i++) x[i] += loud * Math.sin(i * 0.11) * (0.6 + 0.4 * Math.sin(i * 0.0013));
  return x;
}

test('a memo with pauses between lines is cut into one clip per line', () => {
  const x = take([[0.5, 1.6], [2.8, 3.5], [4.6, 6.0]], 7);
  const L = findLines(x, RATE);
  assert.equal(L.length, 3);
  // each clip starts a little before its line and ends a little after
  assert.ok(Math.abs(L[0][0] / RATE - 0.41) < 0.05 && Math.abs(L[0][1] / RATE - 1.69) < 0.05);
  assert.ok(L[2][1] / RATE > 5.95);
});

test('a short breath inside a line does not split it; a chant stays in one piece', () => {
  const x = take([[0.4, 1.0], [1.3, 2.2], [3.5, 4.0]], 5);
  assert.equal(findLines(x, RATE).length, 2, 'the 0.3 s gap is the same line');
  assert.equal(findLines(x, RATE, { split: false }).length, 1);
});

test('silence and tiny clicks make no clips', () => {
  assert.equal(findLines(take([], 3), RATE).length, 0);
  assert.equal(findLines(take([[1, 1.05]], 3), RATE).length, 0, 'a 50 ms click is not a line');
});

test('quiet and loud takes come out equally loud, without clicks at the ends', () => {
  for (const loud of [0.05, 0.9]) {
    const y = levelClip(take([[0, 1]], 1, loud), RATE);
    let peak = 0; for (const v of y) peak = Math.max(peak, Math.abs(v));
    assert.ok(Math.abs(peak - 0.9) < 0.02, `peak ${peak}`);
    assert.ok(Math.abs(y[0]) < 1e-9 && Math.abs(y[y.length - 1]) < 1e-9, "fades to silence at both ends");
  }
  assert.ok(clipShare(take([[0, 1]], 1, 2)) > 0.1, 'an overloaded take is spotted');
});

test('WAV files have a valid header and length', () => {
  const x = resample(take([[0, 0.5]], 0.5), RATE, 16000);
  assert.equal(x.length, 8000);
  const v = new DataView(encodeWav(x, 16000));
  assert.equal(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3)), 'RIFF');
  assert.equal(v.getUint32(24, true), 16000);
  assert.equal(v.getUint32(40, true), 16000, '8000 samples x 2 bytes');
  assert.equal(v.byteLength, 44 + 16000);
});

test('the download is a valid ZIP named for the voice tools', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const z = makeZip([{ name: 'a.wav', data: new Uint8Array([1, 2, 3]) }, { name: 'b.wav', data: new Uint8Array(0) }]);
  const v = new DataView(z.buffer);
  assert.equal(v.getUint32(0, true), 0x04034b50);
  const end = z.length - 22;
  assert.equal(v.getUint32(end, true), 0x06054b50);
  assert.equal(v.getUint16(end + 10, true), 2);
  assert.equal(clipName({ group: 'sideline', sub: 'trash' }, 3), 'sideline_trash_03.wav');
  assert.equal(clipName({ group: 'field', idx: 1, sub: 'tackle' }, 1), 'field2_tackle_01.wav');
  assert.equal(clipName({ group: 'ref' }, 12), 'ref_12.wav');
});
