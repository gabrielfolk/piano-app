const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./music.js');
const K = require('./keys.js');

test('every key signature gives a major scale on its key note', () => {
  for (const key of K.KEYS) {
    const tonic = 28 + M.LETTERS.indexOf(key.name[0]);
    const pcs = Array.from({ length: 8 }, (_, i) => M.inKey('treble', tonic + i, key))
      .map((n) => M.pitchClass(n.step, n.alter));
    assert.deepEqual(pcs.slice(1).map((p, i) => (p - pcs[i] + 12) % 12), [2, 2, 1, 2, 2, 2, 1], key.name);
    assert.ok(M.PITCH_LABELS[pcs[0]].split('/').includes(key.name.split(' ')[0]), key.name);
  }
});

test('questions are well formed', () => {
  for (const topic of K.TOPICS) {
    assert.equal(new Set(topic.items.map((i) => i.id)).size, topic.items.length);
    for (const item of topic.items) {
      const q = topic.ask(item);
      assert.ok(!/undefined|NaN/.test(q.prompt + q.explain + q.done));
      if (q.find) assert.ok(q.find.length && q.find.every(M.isBlack));
      else assert.equal(q.options.filter((o) => o.label === q.answer).length, 1);
    }
  }
});

test('the rules taught match the keys', () => {
  const ask = (t, id) => K.TOPICS[t].ask(K.TOPICS[t].items.find((i) => i.id === id));
  assert.match(ask(1, 'find:E major').explain, /half step below E: D♯.*F♯, C♯, G♯, D♯\.$/);
  assert.match(ask(1, 'find:A♭ major').explain, /reach A♭, then add one more: B♭, E♭, A♭, D♭\.$/);
  for (const key of K.KEYS) {
    const pcOf = (l, a) => M.pitchClass(M.LETTERS.indexOf(l), a);
    const n = key.letters.length;
    if (key.alter > 0 && n) assert.equal((pcOf(key.letters[n - 1], 1) + 1) % 12, pcOf(key.name[0], 0));
    if (key.alter < 0 && n > 1) assert.equal(key.letters[n - 2] + '♭', key.name.split(' ')[0]);
  }
});
