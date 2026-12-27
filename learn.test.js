const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./music.js');
const L = require('./learn.js');

test('every unit makes a full, answerable round about its own melody', () => {
  for (const unit of L.UNITS) for (const clef of ['treble', 'bass', 'both']) for (let n = 0; n < 15; n++) {
    const key = M.pickFrom(unit.keys, Math.random);
    const notes = M.makeMelody(unit, clef, key);
    const steps = L.stepsFor(unit, key, notes, {});
    assert.deepEqual(steps.filter((s) => 'note' in s).map((s) => s.note), notes.map((_, i) => i));
    const questions = steps.filter((s) => s.ask).map((s) => s.ask());
    assert.equal(questions.length, unit.opening ? 5 : 3, unit.name);
    for (const q of questions) {
      assert.ok(q.id && q.typing);
      assert.ok(!/undefined|NaN/.test(q.prompt + q.explain + q.done), q.explain);
      if (q.options) assert.equal(q.options.filter((o) => o.label === q.answer).length, 1, unit.name);
      if (q.focus) assert.equal(new Set(q.focus.map((i) => Math.floor(i / 4))).size, 1);
    }
    if (unit.after) assert.equal(questions.at(-1).answer, '1');
    for (const c of ['treble', 'bass']) assert.equal(unit.example.notes(c).length, unit.example.labels.length);
    assert.ok(!/undefined|NaN/.test(unit.lesson.join()));
  }
});

test('interval questions match the notes', () => {
  const unit = L.UNITS.find((u) => u.name === 'Leaps');
  for (let n = 0; n < 200; n++) {
    const notes = M.makeMelody(unit, 'treble', unit.keys[0]);
    const q = L.stepsFor(unit, unit.keys[0], notes, {})[0].ask();
    const size = Math.abs(notes[q.focus[0]].step - notes[q.focus[1]].step) + 1;
    assert.equal(q.answer, size === 1 ? 'Same note' : `${size}${['', '', 'nd', 'rd', 'th', 'th'][size]}`);
  }
});
