// Play grades (grade.js) and the scouting report (scout.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeSnap, letter, gameBucket, filmScore } from '../js/game/grade.js';
import { Scout } from '../js/game/scout.js';

const D = (o) => ({ def: true, role: 'DEF', type: 'tackle', gained: 4, tkl: 0, sacks: 0, ints: 0, pbu: 0, missed: 0, ...o });

test('letters cover the scale', () => {
  assert.equal(letter(100), 'A+'); assert.equal(letter(93), 'A'); assert.equal(letter(85), 'B');
  assert.equal(letter(77), 'C+'); assert.equal(letter(61), 'D-'); assert.equal(letter(40), 'F');
  assert.equal(gameBucket(95), 'A+'); assert.equal(gameBucket(81), 'B'); assert.equal(gameBucket(60), 'D');
});

test('defense: big plays grade high, mistakes grade low', () => {
  assert.ok(gradeSnap(D({ type: 'sack', gained: -7, sacks: 1, tkl: 1 })).score >= 97);
  assert.ok(gradeSnap(D({ type: 'int', ints: 1 })).score >= 97);
  assert.equal(gradeSnap(D({ tkl: 1, gained: -2 })).why, 'Tackle for a loss');
  const miss = gradeSnap(D({ missed: 1, gained: 12 }));
  assert.ok(miss.score < 70 && miss.why === 'Missed tackle');
  const burnt = gradeSnap(D({ type: 'td', gained: 40, cover: { caught: true, sep: 5, td: true, zone: false } }));
  assert.ok(burnt.score < 60, `burnt ${burnt.score}`);
  const blitzed = gradeSnap(D({ gained: 18, cover: { caught: true, sep: 6, td: false, zone: false, blitzed: true } }));
  assert.equal(blitzed.why, 'Blitzed and left your man open');
});

test('defense: doing your job without the ball still counts', () => {
  const locked = gradeSnap(D({ type: 'incomplete', gained: 0, thrown: true, manSep: 1 }));
  assert.ok(locked.score >= 80 && locked.score < 90, `locked ${locked.score}`);
  const quiet = gradeSnap(D({ type: 'tackle', gained: 6 }));
  assert.ok(quiet.score >= 73 && quiet.score <= 80, `quiet ${quiet.score}`);
});

test('offense: catches, drops, getting open, runs', () => {
  const O = (o) => ({ def: false, role: 'WR', type: 'tackle', gained: 0, ...o });
  assert.ok(gradeSnap(O({ targeted: true, caught: true, gained: 25 })).score >= 97);
  assert.equal(gradeSnap(O({ type: 'incomplete', targeted: true, drop: true })).why, 'Dropped it');
  assert.ok(gradeSnap(O({ type: 'incomplete', thrown: true, sepAtThrow: 4 })).score > gradeSnap(O({ type: 'incomplete', thrown: true, sepAtThrow: 0.5 })).score);
  const R = (o) => ({ def: false, role: 'RB', carried: true, type: 'tackle', ...o });
  assert.ok(gradeSnap(R({ gained: 16 })).score > gradeSnap(R({ gained: 2 })).score);
  assert.equal(gradeSnap(R({ gained: -2 })).why, 'Stuffed');
  assert.equal(gradeSnap(R({ gained: 3, fumbleLost: true, type: 'int' })).why, 'Fumbled it away');
  assert.equal(gradeSnap({ def: false, role: 'QB', type: 'int', ints: 1, att: 1 }).why, 'Threw an interception');
});

test('scout: picks up a blitz habit and a go-to receiver', () => {
  const s = new Scout();
  assert.equal(s.offenseRead().blitzWatch, false);
  s.note(D({ blitz: true })); s.note(D({ blitz: true }));
  assert.equal(s.offenseRead().blitzWatch, true);
  s.note(D({})); s.note(D({})); s.note(D({})); s.note(D({}));
  assert.equal(s.offenseRead().blitzWatch, false);
  for (let i = 0; i < 3; i++) s.note({ def: false, targeted: true, caught: true, gained: 12 });
  assert.equal(s.defenseRead().rollTo, true);
  const first = s.noteFor({ rollTo: true }, () => 0.99), second = s.noteFor({ rollTo: true }, () => 0.99), third = s.noteFor({ rollTo: true }, () => 0.99);
  assert.ok(first && second && !third, 'told twice, then only now and then');
});

test('film score: big games grade high even with lots of quiet snaps', () => {
  const quiet = Array(40).fill(77);
  const sum = (L) => L.reduce((a, b) => a + b, 0);
  const monster = [...quiet, ...Array(8).fill(100), 57];
  assert.ok(filmScore(sum(monster), monster.length) >= 87, `monster ${filmScore(sum(monster), monster.length)}`);
  assert.equal(Math.round(filmScore(sum(quiet), quiet.length)), 77);
  const rough = [...quiet, 57, 57, 57, 57, 100];
  assert.ok(filmScore(sum(rough), rough.length) < 73);
  assert.equal(filmScore(0, 0), null);
});
