// The guided path: each unit teaches one idea, then uses it to read a melody.
// Theory questions are placed inside the melody, about its own notes. No DOM.
(function (root) {
  const node = typeof module !== 'undefined';
  const M = node ? require('./music.js') : root.Music;
  const K = node ? require('./keys.js') : root.Keys;

  const range = (from, to) => {
    const steps = [];
    for (let s = M.toStep(from); s <= M.toStep(to); s++) steps.push(s);
    return steps;
  };
  const OCTAVE = { treble: range('C4', 'C5'), bass: range('C3', 'C4') };
  const FULL = { treble: M.LEVELS[3].treble, bass: M.LEVELS[3].bass };
  const LETTER_COUNT = ['no', 'one', 'two', 'three', 'four'];
  const keyNamed = (name) => K.KEYS.find((k) => k.name === name);
  const C = M.C_MAJOR;
  const G = keyNamed('G major');
  const F = keyNamed('F major');

  // One octave of a key's scale, placed to sit on the staff.
  function scale(clef, key) {
    const letter = M.LETTERS.indexOf(key.name[0]);
    const tonic = M.toStep('C4') + letter - (clef === 'treble' ? 0 : letter < 2 ? 7 : 14);
    return Array.from({ length: 8 }, (_, i) => M.inKey(clef, tonic + i, key));
  }
  const fromScale = (key, picks, labels, caption) => ({
    key, labels, caption, notes: (clef) => picks.map((i) => scale(clef, key)[i]),
  });

  function keyUnit(name) {
    const key = keyNamed(name);
    const signs = K.signsOf(key);
    const sharp = key.alter > 0;
    const count = signs.length;
    return {
      name,
      ...FULL,
      keys: [key],
      moves: { 0: 0.5, 1: 5, 2: 3, 3: 1, 4: 1 },
      opening: true,
      after: 'degree',
      lesson: [
        `${name} has ${LETTER_COUNT[count]} ${sharp ? 'sharp' : 'flat'}${count > 1 ? 's' : ''}: ${K.listOf(signs)}. Nothing is printed beside the notes, so it’s up to you to remember that every ${K.listOf(key.letters)} on the page is ${sharp ? 'sharp' : 'flat'}.`,
        `You don’t have to memorize it cold. ${K.recall(key)}`,
        `${sharp ? 'Sharps' : 'Flats'} always arrive in the same order: ${K.ORDER[key.alter].join(' ')}.`,
        `Why these notes? They keep the major scale’s shape. Whatever note you start on, 3 to 4 and 7 to 1 are half steps, and the rest are whole steps.`,
      ],
      example: fromScale(key, [0, 1, 2, 3, 4, 5, 6, 7], ['1', '2', '3', '4', '5', '6', '7', '1'], `The ${name} scale, numbered from its home note.`),
    };
  }

  const UNITS = [
    {
      name: 'Steps',
      ...OCTAVE,
      keys: [C],
      moves: { 0: 0.8, 1: 5 },
      before: 'direction',
      lesson: [
        'Most melodies move by step: from a line to the very next space, or a space to the next line. On the piano, that’s the next white key.',
        'So you don’t need to name every note from scratch. Find the first one, then follow the shape: up a step, down a step, or the same again.',
        'Before each phrase, you’ll look ahead and say which way it moves.',
      ],
      example: fromScale(C, [0, 1, 2, 2, 1], ['C', 'up', 'up', 'same', 'down'], 'Only the first note needs naming. The shape gives you the rest.'),
    },
    {
      name: 'Skips',
      ...FULL,
      keys: [C],
      moves: { 0: 0.4, 1: 4, 2: 4 },
      before: 'interval',
      lesson: [
        'The distance between two notes is called an interval. Count both ends: C to D is two letters, so a step is a 2nd. C to E covers C, D, E, so it’s a 3rd.',
        'You can see a 3rd without counting. It goes from a line to the next line, or a space to the next space, skipping one letter.',
        'Before each phrase, you’ll spot an interval, then play it.',
      ],
      example: fromScale(C, [0, 1, 0, 2], ['C', '2nd', 'C', '3rd'], 'Line to space is a 2nd. Line to next line is a 3rd.'),
    },
    {
      name: 'The home note',
      ...FULL,
      keys: [C],
      moves: { 0: 0.5, 1: 5, 2: 3 },
      after: 'degree',
      lesson: [
        'Number the notes of a scale from 1 to 7, starting from the key note. In C major, C is 1, D is 2, and G is 5. These are scale degrees.',
        '1 is home. A phrase that ends there sounds finished. End on 2 or 5 and it feels like a question waiting for an answer.',
        'After each phrase, you’ll say which degree it landed on. Then listen to the whole melody and hear it come home.',
      ],
      example: fromScale(C, [0, 2, 4, 1, 0], ['1', '3', '5', '2', '1'], 'Leaves home, pauses on 2, and comes back to 1.'),
    },
    keyUnit('G major'),
    keyUnit('F major'),
    {
      name: 'Leaps',
      ...FULL,
      keys: [C, G, F],
      moves: { 0: 0.3, 1: 4, 2: 2, 3: 2.5, 4: 2.5 },
      before: 'interval',
      widest: true,
      lesson: [
        'Leaps are wider than a 3rd. The most common are the 4th and the 5th.',
        'Use what you already know. Line to line, or space to space, is an odd number: a 3rd or 5th. Line to space is even: a 2nd or 4th.',
        'A 5th looks like two 3rds stacked up: line, skip a line, line. A 4th is one step smaller. After a leap, melodies usually turn back the other way.',
      ],
      example: fromScale(C, [0, 3, 0, 4], ['C', '4th', 'C', '5th'], 'A 4th goes from line to space. A 5th goes from line to line.'),
    },
    ...['D major', 'B♭ major', 'A major', 'E♭ major', 'E major', 'A♭ major'].map(keyUnit),
  ];

  // ---------- Questions about the melody ----------
  // focus = indexes of the notes being asked about.
  const DIRECTIONS = ['Down a step', 'Same note', 'Up a step'];
  const numbered = (labels) => labels.map((label, i) => ({ label, key: String(i + 1) }));

  function askDirection(notes, i) {
    const distance = notes[i + 1].step - notes[i].step;
    const answer = DIRECTIONS[Math.sign(distance) + 1];
    return {
      id: `direction:${Math.sign(distance)}`,
      prompt: 'Look ahead: which way does the melody move here?',
      focus: [i, i + 1],
      options: numbered(DIRECTIONS),
      typing: 'type 1 to 3',
      answer,
      explain: distance === 0
        ? 'Both notes sit in the same place, so it’s the same note.'
        : `The second note is one place ${distance > 0 ? 'higher' : 'lower'} on the staff.`,
      done: `Yes: ${answer.toLowerCase()}. Now read the phrase.`,
    };
  }

  const INTERVAL_LABELS = ['Same note', '2nd', '3rd', '4th', '5th'];
  function askInterval(notes, i) {
    const distance = notes[i + 1].step - notes[i].step;
    const size = Math.abs(distance);
    const answer = INTERVAL_LABELS[size];
    const parity = size % 2
      ? 'One is on a line and the other in a space, so it’s a 2nd or a 4th.'
      : 'Both are on lines, or both in spaces, so it’s a 3rd or a 5th.';
    return {
      id: `interval:${size}`,
      prompt: 'Look ahead: how far apart are these two notes?',
      focus: [i, i + 1],
      options: numbered(INTERVAL_LABELS),
      typing: 'type 1 to 5',
      answer,
      explain: size === 0
        ? 'Both notes sit in the same place.'
        : `${parity} Count the lines and spaces, including both ends: ${size + 1}.`,
      done: size === 0 ? 'Yes, the same note. Now read the phrase.' : `Yes, ${distance > 0 ? 'up' : 'down'} a ${answer}. Now read the phrase.`,
    };
  }

  function askDegree(notes, i, key) {
    const note = notes[i];
    const degree = M.degreeOf(note.step, key);
    const path = [];
    for (let s = note.step - degree + 1; s <= note.step; s++) path.push(M.labelOf(M.inKey(note.clef, s, key)));
    return {
      id: `degree:${key.name}:${degree}`,
      prompt: `In ${key.name}, which scale degree did that phrase end on?`,
      focus: [i],
      options: numbered(['1', '2', '3', '4', '5', '6', '7']),
      typing: 'type 1 to 7',
      answer: String(degree),
      explain: degree === 1
        ? `${path[0]} is the key note itself, so it’s 1.`
        : `Count up from the home note: ${path.join(', ')}.`,
      done: degree === 1
        ? 'Yes, 1. That’s home, so it sounds finished.'
        : `Yes, ${degree}. It isn’t home yet, so the melody wants to go on.`,
    };
  }

  // Which pair of notes to ask about. It stays in the phrase's first bar, so both
  // notes are on the same line even on a phone.
  function pickPair(notes, start, widest, random) {
    const pairs = [start, start + 1, start + 2];
    if (!widest) return M.pickFrom(pairs, random);
    const size = (i) => Math.abs(notes[i + 1].step - notes[i].step);
    return pairs.reduce((best, i) => (size(i) > size(best) ? i : best));
  }

  // The order of a round: { note: index } or { ask: () => question }.
  function stepsFor(unit, key, notes, stats, random = Math.random) {
    const steps = [];
    if (unit.opening) {
      // Bring back a key from an earlier unit, then recall this one.
      const [, find, name] = K.TOPICS;
      const learned = UNITS.slice(0, UNITS.indexOf(unit)).flatMap((u) => u.keys);
      const review = M.pickItem(name.items.filter((i) => learned.includes(i.key)), (i) => i.id, stats, null, random);
      const current = find.items.find((i) => i.key === key);
      const question = (topic, item, lead) => {
        const q = topic.ask(item);
        return { ...q, id: item.id, typing: topic.typing, prompt: lead + q.prompt };
      };
      steps.push({ ask: () => question(name, review, 'Quick review. ') });
      steps.push({ ask: () => question(find, current, '') });
    }
    for (let start = 0; start < notes.length; start += M.PHRASE_LENGTH) {
      const end = start + M.PHRASE_LENGTH - 1;
      if (unit.before) {
        const ask = unit.before === 'direction' ? askDirection : askInterval;
        const pair = pickPair(notes, start, unit.widest, random);
        steps.push({ ask: () => ask(notes, pair) });
      }
      for (let i = start; i <= end; i++) steps.push({ note: i });
      if (unit.after) steps.push({ ask: () => askDegree(notes, end, key) });
    }
    return steps;
  }

  const Learn = { UNITS, stepsFor };
  if (node) module.exports = Learn;
  else root.Learn = Learn;
})(globalThis);
