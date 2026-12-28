// VR run direction (rundir.js): looking back over your shoulder doesn't steer you.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RunDir } from '../js/actors/rundir.js';
import { angleWrap } from '../js/core/util.js';

const D = Math.PI / 180, dt = 1 / 72;
const off = (a, b) => Math.abs(angleWrap(a - b)) / D;
// run for `sec` seconds with the head following head(t)
function run(r, sec, head, t0 = 0) { let y = r.yaw; for (let t = 0; t < sec; t += dt) y = r.update(dt, head(t0 + t), true); return y; }

test('a quick look back over the shoulder keeps the line (fade, watching the QB)', () => {
  const r = new RunDir(); r.reset(0);
  run(r, 1, () => 0);
  // head swings 150° in 0.3 s, then stays on the QB for 2 s
  const y = run(r, 2.3, (t) => Math.min(150, t / 0.3 * 150) * D);
  assert.ok(off(y, 0) < 3, `drifted ${off(y, 0).toFixed(1)}°`);
  assert.equal(r.locked, true);
  // look forward again: steering by head comes back
  run(r, 0.3, () => 0);
  assert.equal(r.locked, false);
  const y2 = run(r, 1, () => 20 * D);
  assert.ok(off(y2, 20 * D) < 3);
});

test('a glance to the side and back barely moves you', () => {
  const r = new RunDir(); r.reset(0);
  const y = run(r, 0.6, (t) => (t < 0.15 ? t / 0.15 * 70 : t < 0.35 ? 70 : Math.max(0, 70 - (t - 0.35) / 0.15 * 70)) * D);
  assert.ok(off(y, 0) < 12, `moved ${off(y, 0).toFixed(1)}°`);
});

test('a real cut (turn your head and keep it there) still turns you', () => {
  const r = new RunDir(); r.reset(0);
  run(r, 0.5, () => 0);
  const y = run(r, 1.2, (t) => Math.min(80, t / 0.2 * 80) * D);
  assert.ok(off(y, 80 * D) < 8, `only got to ${(y / D).toFixed(1)}°`);
});

test('easy looks steer like before', () => {
  const r = new RunDir(); r.reset(0);
  const y = run(r, 1, () => 35 * D);
  assert.ok(off(y, 35 * D) < 3);
});

test('stopping resets to where you look; turning the rig turns the line', () => {
  const r = new RunDir(); r.reset(0);
  run(r, 0.5, () => 0);
  run(r, 0.5, (t) => Math.min(160, t / 0.25 * 160) * D);
  assert.equal(r.locked, true);
  r.rotate(30 * D);
  assert.ok(off(r.yaw, 30 * D) < 3);
  assert.ok(off(r.update(dt, 120 * D, false), 120 * D) < 0.01);
  assert.equal(r.locked, false);
});

test('a look back right after a cut keeps the new line', () => {
  const r = new RunDir(); r.reset(0);
  run(r, 0.5, () => 0);
  run(r, 1.2, (t) => Math.min(80, t / 0.2 * 80) * D); // cut to 80°
  const y = run(r, 1.5, (t) => (80 + Math.min(100, t / 0.25 * 100)) * D); // then whip around to 180°
  assert.ok(off(y, 80 * D) < 10, `pulled to ${(y / D).toFixed(1)}°`);
});
