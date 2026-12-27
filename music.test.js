// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./music.js');

const note = (clef, name) => ({ clef, step: M.toStep(name) });

test('note names and pitches', () => {
  assert.equal(M.toStep('C4'), 28);
  assert.equal(M.nameOf(M.toStep('B3')), 'B3');
  assert.equal(M.frequencyOf(M.toStep('A4')), 440);
  assert.ok(Math.abs(M.frequencyOf(M.toStep('C4')) - 261.63) < 0.01);
});

test('staff lines spell EGBDF and GBDFA', () => {
  const lines = (clef) => [0, 2, 4, 6, 8].map((i) => M.letterOf(M.CLEFS[clef].bottom + i)).join('');
  assert.equal(lines('treble'), 'EGBDF');
  assert.equal(lines('bass'), 'GBDFA');
});

test('ledger lines', () => {
  const count = (clef, name) => M.ledgerSteps(note(clef, name)).length;
  assert.equal(count('treble', 'C4'), 1);
  assert.equal(count('treble', 'D4'), 0);
  assert.equal(count('treble', 'A3'), 2);
  assert.equal(count('treble', 'G5'), 0);
  assert.equal(count('treble', 'C6'), 2);
  assert.equal(count('bass', 'C4'), 1);
  assert.equal(count('bass', 'C2'), 2);
});

test('hints count from the nearest landmark to the right answer', () => {
  assert.match(M.explain(note('treble', 'A4')), /Start from G.*up: G → A\.$/);
  assert.match(M.explain(note('treble', 'A3')), /middle C.*down: C → B → A\.$/);
  assert.match(M.explain(note('bass', 'F3')), /^F is a landmark/);
});

test('never repeats a note, and favours weak ones', () => {
  const pool = M.poolFor('treble', 1);
  const stats = {};
  for (const n of pool) stats[M.keyOf(n)] = { accuracy: 1, ms: 800 };
  stats['treble:F4'] = { accuracy: 0, ms: 4000 };
  const counts = {};
  let prev = null;
  for (let i = 0; i < 5000; i++) {
    const n = M.pickNote(pool, stats, prev);
    assert.notEqual(n.step, prev?.step);
    counts[M.nameOf(n.step)] = (counts[M.nameOf(n.step)] || 0) + 1;
    prev = n;
  }
  for (const name of ['C4', 'D4', 'E4', 'G4']) assert.ok(counts.F4 > counts[name] * 1.5);
});

test('"both" mixes the two clefs', () => {
  const clefs = new Set(M.poolFor('both', 0).map((n) => n.clef));
  assert.deepEqual([...clefs], ['treble', 'bass']);
});

test('sharps and flats: pitch, spelling, and no white-key spellings', () => {
  assert.equal(M.pitchClass(M.toStep('C4'), 1), M.pitchClass(M.toStep('D4'), -1));
  assert.ok(Math.abs(M.frequencyOf(M.toStep('B4'), -1) - 466.16) < 0.01);
  const altered = M.poolFor('both', 5).filter((n) => n.alter);
  assert.ok(altered.length > 0);
  for (const n of altered) assert.ok(M.isBlack(M.pitchClass(n.step, n.alter)), M.labelOf(n));
});

test('key signatures alter every matching letter, in both clefs', () => {
  const dMajor = M.LEVELS[6].keys.find((k) => k.name === 'D major');
  assert.deepEqual(dMajor.letters, ['F', 'C']);
  assert.deepEqual(dMajor.steps.bass.map((s) => M.nameOf(s)), ['F3', 'C3']);
  for (const n of M.poolFor('both', 6, dMajor)) {
    assert.equal(n.alter, 'FC'.includes(M.letterOf(n.step)) ? 1 : 0);
  }
  for (const level of [6, 7]) for (const key of M.LEVELS[level].keys) {
    for (const n of M.poolFor('both', level, key).filter((n) => n.alter)) {
      assert.ok(M.isBlack(M.pitchClass(n.step, n.alter)));
    }
  }
});

test('a natural sign cancels an earlier sharp in the same bar only', () => {
  const f = note('treble', 'F4');
  const notes = [{ ...f, alter: 1 }, note('treble', 'A4'), { ...f, alter: 0 }, note('treble', 'G4'), { ...f, alter: 0 }];
  assert.equal(M.printedSign(notes, 0, 0), 1);
  assert.equal(M.printedSign(notes, 0, 2), 0);
  assert.equal(M.printedSign(notes, 0, 4), null);
  assert.equal(M.printedSign(notes, 1, 2), null);
  assert.equal(M.printedSign([{ ...f, alter: 1, fromKey: true }], 0, 0), null);
});

test('hints focus on the sign when the letter was right', () => {
  const fSharp = { ...note('treble', 'F4'), alter: 1, fromKey: true };
  assert.match(M.explain(fSharp, 5), /^The key signature makes every F sharp/);
  assert.match(M.explain(fSharp, 9), /^Start from G.*every F sharp/);
  assert.match(M.explain(note('treble', 'F4'), 6), /^This is plain F/);
});

test('melodies: in range, right size of moves, and they come home', () => {
  for (const level of M.MELODIES) for (const key of level.keys) for (const clef of ['treble', 'bass', 'both']) {
    for (let n = 0; n < 40; n++) {
      const notes = M.makeMelody(level, clef, key);
      assert.equal(notes.length, 24);
      assert.equal(M.degreeOf(notes[23].step, key), 1);
      const biggest = Math.max(...Object.keys(level.moves).map(Number));
      notes.forEach((x, i) => {
        assert.ok(level[x.clef].includes(x.step));
        assert.equal(Boolean(x.fromKey), key.letters.includes(M.letterOf(x.step)));
        if (i % 8) {
          assert.equal(x.clef, notes[i - 1].clef);
          assert.ok(Math.abs(x.step - notes[i - 1].step) <= biggest);
        }
      });
    }
  }
});

test('melody hints count from the previous note when it is close', () => {
  const g = note('treble', 'G4');
  assert.match(M.explain(note('treble', 'B4'), 0, g), /up a 3rd from G: G → A → B/);
  assert.match(M.explain(g, 0, g), /G again/);
  assert.match(M.explain(note('bass', 'A2'), 0, g), /^Start from/);
});
