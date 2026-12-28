import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RouteMoves } from '../js/actors/routemoves.js';

const D = Math.PI / 180, dt = 1 / 72;
// run for `t` seconds wanting `want` (deg) while moving along `vel` (deg); velocity turns toward
// the want at `turn` deg/s (feet lag the stick). Returns the events fired.
function run(m, t, want, st, speed = 7, turn = 150) {
  const evs = [];
  for (let k = 0; k < Math.round(t / dt); k++) {
    const e = m.update(dt, speed, st.vel * D, want * D, true);
    if (e) evs.push(e);
    const d = want - st.vel;
    st.vel += Math.sign(d) * Math.min(Math.abs(d), turn * dt);
  }
  return evs;
}

test('a sold stem then a hard cut: a cut with the burst', () => {
  const m = new RouteMoves(), st = { vel: 0 };
  assert.equal(run(m, 0.8, 0, st).length, 0);
  const e = run(m, 0.6, -90, st); // 90° to the right
  assert.equal(e.length, 1);
  assert.equal(e[0].dir, 1);
  assert.equal(e[0].stem, true);
  assert.equal(e[0].sold, false);
});

test('a cut straight off the line has no stem to sell', () => {
  const m = new RouteMoves(), st = { vel: 0 };
  run(m, 0.1, 0, st);
  const e = run(m, 0.5, 90, st);
  assert.equal(e.length, 1);
  assert.equal(e[0].stem, false);
});

test('small drifts are not cuts', () => {
  const m = new RouteMoves(), st = { vel: 0 };
  assert.equal(run(m, 1, 25, st).length + run(m, 1, -10, st).length, 0);
});

test('flick the stick right, then break left: sold', () => {
  const m = new RouteMoves(), st = { vel: 0 };
  run(m, 0.6, 0, st);
  assert.equal(run(m, 0.06, -80, st).length, 0); // too short to be a cut: a fake
  const e = run(m, 0.5, 80, st);
  assert.equal(e.length, 1);
  assert.equal(e[0].dir, -1);
  assert.equal(e[0].sold, true);
});

test('a jab step then a cut the other way is sold; the same way is not', () => {
  const m = new RouteMoves(), st = { vel: 0 };
  run(m, 0.5, 0, st);
  m.fake(-1);
  assert.equal(run(m, 0.5, -90, st)[0].sold, true);
  const m2 = new RouteMoves(), st2 = { vel: 0 };
  run(m2, 0.5, 0, st2);
  m2.fake(1);
  assert.equal(run(m2, 0.5, -90, st2)[0].sold, false);
});

test('one cut per break: the feet coming around is not a second cut or a fake', () => {
  const m = new RouteMoves(), st = { vel: 0 };
  run(m, 0.6, 0, st);
  const e = run(m, 1.5, -90, st, 7, 60); // slow feet: way off the line for a long time
  assert.equal(e.length, 1);
  assert.notEqual(m.fakeDir, 1);
  const back = run(m, 0.8, 0, st); // and now back upfield: a cut, not sold
  assert.equal(back.length, 1);
  assert.equal(back[0].sold, false);
});
