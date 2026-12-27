// Pure music + tutoring logic. No DOM, so it can be tested in Node.
//
// Notes are stored as a "step": a count of white keys, octave * 7 + letter,
// where C = 0. Middle C (C4) is 28. One step is one line-or-space on the staff.
//
// A note is { clef, step, alter, fromKey }. alter is 1 for sharp, -1 for flat.
// fromKey means the key signature alters it, so no sign is printed beside it.
(function (root) {
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const SEMITONES = [0, 2, 4, 5, 7, 9, 11];

  const toStep = (name) => Number(name.slice(1)) * 7 + LETTERS.indexOf(name[0]);
  const letterOf = (step) => LETTERS[step % 7];
  const nameOf = (step, alter = 0) =>
    letterOf(step) + (alter > 0 ? '#' : alter < 0 ? 'b' : '') + Math.floor(step / 7);
  const labelOf = ({ step, alter = 0 }) =>
    letterOf(step) + (alter > 0 ? '♯' : alter < 0 ? '♭' : '');

  // Pitch class: which of the 12 piano keys in an octave, C = 0.
  const pitchClass = (step, alter = 0) => (SEMITONES[step % 7] + alter + 12) % 12;
  const PITCH_LABELS = ['C', 'C♯/D♭', 'D', 'D♯/E♭', 'E', 'F', 'F♯/G♭', 'G', 'G♯/A♭', 'A', 'A♯/B♭', 'B'];
  const isBlack = (pc) => !SEMITONES.includes(pc);

  const frequencyOf = (step, alter = 0) => {
    const midi = 12 * (Math.floor(step / 7) + 1) + SEMITONES[step % 7] + alter;
    return 440 * 2 ** ((midi - 69) / 12);
  };

  // bottom = the step on the staff's lowest line.
  // Landmarks are the notes worth memorising; everything else is counted from them.
  const CLEFS = {
    treble: {
      bottom: toStep('E4'),
      landmarks: [
        { step: toStep('C4'), where: 'the ledger line just below the staff' },
        { step: toStep('G4'), where: 'the line the treble clef curls around' },
        { step: toStep('C5'), where: 'the third space, just above the middle line' },
        { step: toStep('F5'), where: 'the top line' },
      ],
    },
    bass: {
      bottom: toStep('G2'),
      landmarks: [
        { step: toStep('G2'), where: 'the bottom line' },
        { step: toStep('C3'), where: 'the second space, just below the middle line' },
        { step: toStep('F3'), where: 'the line between the bass clef’s two dots' },
        { step: toStep('C4'), where: 'the ledger line just above the staff' },
      ],
    },
  };

  const range = (from, to) => {
    const steps = [];
    for (let s = toStep(from); s <= toStep(to); s++) steps.push(s);
    return steps;
  };

  // Key signatures. Sharps and flats are always written in the same order, at
  // these heights on the treble staff; the bass staff is 14 steps lower.
  const SIGNATURE_STEPS = {
    1: ['F5', 'C5', 'G5', 'D5', 'A4', 'E5', 'B4'].map(toStep),
    '-1': ['B4', 'E5', 'A4', 'D5', 'G4', 'C5', 'F4'].map(toStep),
  };
  const keySignature = (name, alter, count) => ({
    name,
    alter,
    letters: SIGNATURE_STEPS[alter].slice(0, count).map(letterOf),
    steps: {
      treble: SIGNATURE_STEPS[alter].slice(0, count),
      bass: SIGNATURE_STEPS[alter].slice(0, count).map((s) => s - 14),
    },
  });
  const C_MAJOR = keySignature('C major', 1, 0);
  const EASY_KEYS = [
    keySignature('G major', 1, 1), keySignature('D major', 1, 2),
    keySignature('F major', -1, 1), keySignature('B♭ major', -1, 2),
  ];
  const HARDER_KEYS = [
    keySignature('A major', 1, 3), keySignature('E major', 1, 4),
    keySignature('E♭ major', -1, 3), keySignature('A♭ major', -1, 4),
  ];

  const STAFF = { treble: range('C4', 'G5'), bass: range('F2', 'C4') };
  const LEVELS = [
    { name: 'Landmarks', treble: ['C4', 'G4', 'C5'].map(toStep), bass: ['C3', 'F3', 'C4'].map(toStep) },
    { name: 'Five notes', treble: range('C4', 'G4'), bass: range('F3', 'C4') },
    { name: 'One octave', treble: range('C4', 'C5'), bass: range('C3', 'C4') },
    { name: 'Whole staff', ...STAFF },
    { name: 'Ledger lines', treble: range('A3', 'C6'), bass: range('C2', 'E4') },
    { name: 'Sharps and flats', ...STAFF, accidentals: true },
    { name: 'Easy keys', ...STAFF, keys: EASY_KEYS },
    { name: 'Harder keys', ...STAFF, keys: HARDER_KEYS },
  ];

  // Melody levels. moves maps a distance in steps to how often it is chosen.
  const OCTAVE = { treble: range('C4', 'C5'), bass: range('C3', 'C4') };
  const LEAPS = { 0: 0.5, 1: 5, 2: 3, 3: 1.2, 4: 1.2 };
  const MELODIES = [
    { name: 'Steps', ...OCTAVE, keys: [C_MAJOR], moves: { 0: 0.5, 1: 5 } },
    { name: 'Steps and skips', ...STAFF, keys: [C_MAJOR, EASY_KEYS[0], EASY_KEYS[2]], moves: { 0: 0.5, 1: 5, 2: 3 } },
    { name: 'Leaps', ...STAFF, keys: [C_MAJOR, ...EASY_KEYS], moves: LEAPS },
    { name: 'Leaps in harder keys', ...STAFF, keys: HARDER_KEYS, moves: LEAPS },
  ];

  const usesBlackKeys = (level) =>
    Boolean(level.accidentals || level.keys?.some((k) => k.letters.length));

  const inKey = (clef, step, key) =>
    key?.letters.includes(letterOf(step))
      ? { clef, step, alter: key.alter, fromKey: true }
      : { clef, step, alter: 0 };

  // Position in the key's major scale, 1 to 7.
  const degreeOf = (step, key) => ((step - LETTERS.indexOf(key.name[0]) + 7) % 7) + 1;

  // Remembering a key signature is a different skill from reading a printed
  // sign, so the two are tracked separately.
  const keyOf = (note) =>
    `${note.clef}:${nameOf(note.step, note.alter)}${note.fromKey ? ':key' : ''}`;

  // Only spellings that land on a black key: no E♯, B♯, C♭ or F♭.
  const alterationsOf = (step) => [1, -1].filter((alter) => isBlack(pitchClass(step, alter)));

  function poolFor(clefChoice, level, key) {
    const clefs = clefChoice === 'both' ? ['treble', 'bass'] : [clefChoice];
    return clefs.flatMap((clef) =>
      LEVELS[level][clef].flatMap((step) => {
        if (key?.letters.includes(letterOf(step))) return [inKey(clef, step, key)];
        const alters = LEVELS[level].accidentals ? [0, ...alterationsOf(step)] : [0];
        return alters.map((alter) => ({ clef, step, alter }));
      })
    );
  }

  // Missed and slow notes come up more often. Unseen notes sit in between.
  const SLOW_MS = 4000;
  function weightOf(stat) {
    if (!stat) return 3;
    const slowness = Math.min(stat.ms / SLOW_MS, 1);
    return 1 + 5 * (1 - stat.accuracy) + 2 * slowness;
  }

  function pickNote(pool, stats, previous, random = Math.random) {
    const options = pool.filter(
      (n) => !previous || n.step !== previous.step || n.clef !== previous.clef
    );
    const weights = options.map(
      // The altered notes are the point of a key signature, so ask for them more.
      (n) => weightOf(stats[keyOf(n)]) * (n.fromKey ? 2.5 : 1)
    );
    let r = random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r < 0) return options[i];
    }
    return options[options.length - 1];
  }

  const pickFrom = (list, random) => list[Math.floor(random() * list.length)];

  function pickWeighted(weights, random) {
    const entries = Object.entries(weights);
    let r = random() * entries.reduce((sum, [, w]) => sum + w, 0);
    for (const [value, w] of entries) if ((r -= w) < 0) return Number(value);
    return Number(entries[entries.length - 1][0]);
  }

  const PHRASE_LENGTH = 8;

  // One phrase as a random walk along the scale, or null if it breaks a rule.
  function tryPhrase(steps, start, moves, random) {
    const phrase = [start];
    let last = 0;
    for (let i = 1; i < PHRASE_LENGTH; i++) {
      let move = pickWeighted(moves, random);
      if (move === 0 && last === 0) return null; // no note three times running
      if (Math.abs(last) >= 3) {
        // After a leap, melodies usually turn back by a step or a skip.
        if (move === 0 || move > 2) return null;
        move *= -Math.sign(last);
      } else if (random() < 0.5) move = -move;
      const step = phrase[i - 1] + move;
      if (!steps.includes(step)) return null;
      phrase.push(step);
      last = move;
    }
    // Skip phrases that just hover around one note.
    return Math.max(...phrase) - Math.min(...phrase) >= 3 ? phrase : null;
  }

  // Three phrases. The first two end on notes that sound unfinished; the last
  // comes home to the key note. With both clefs, the hands take turns.
  function makeMelody(level, clefChoice, key, random = Math.random) {
    const endings = [[2, 5], [3, 5], [1]];
    let clef = clefChoice === 'both' ? pickFrom(['treble', 'bass'], random) : clefChoice;
    const notes = [];
    for (const degrees of endings) {
      const steps = level[clef];
      const previous = notes[notes.length - 1];
      const starts = previous?.clef === clef
        ? steps.filter((s) => s !== previous.step && Math.abs(s - previous.step) <= 2)
        : steps.filter((s) => [1, 3, 5].includes(degreeOf(s, key)));
      let phrase = null;
      while (!phrase || !degrees.includes(degreeOf(phrase[PHRASE_LENGTH - 1], key))) {
        phrase = tryPhrase(steps, pickFrom(starts, random), level.moves, random);
      }
      notes.push(...phrase.map((step) => inKey(clef, step, key)));
      if (clefChoice === 'both') clef = clef === 'treble' ? 'bass' : 'treble';
    }
    return notes;
  }

  // Same idea as pickNote, for anything with a string id.
  function pickItem(items, idOf, stats, previous, random = Math.random) {
    const weights = {};
    items.forEach((item, i) => {
      if (item !== previous) weights[i] = weightOf(stats[idOf(item)]);
    });
    return items[pickWeighted(weights, random)];
  }

  // Moving averages, so recent practice counts more than old mistakes.
  // ms is null when the answer time shouldn't count (a miss, or a long pause).
  function updateStat(stat, correct, ms) {
    const hit = correct ? 1 : 0;
    if (!stat) return { accuracy: hit, ms: ms ?? SLOW_MS };
    return {
      accuracy: stat.accuracy * 0.7 + hit * 0.3,
      ms: ms == null ? stat.ms : stat.ms * 0.7 + ms * 0.3,
    };
  }

  // The sign to print beside notes[i]: 1, -1, 0 for a natural sign, or null for
  // nothing. A sharp or flat lasts until the bar line, so a plain note after it
  // on the same line or space needs a natural. barStart is the bar's first note.
  function printedSign(notes, barStart, i) {
    const note = notes[i];
    if (note.fromKey) return null;
    if (note.alter) return note.alter;
    for (let j = i - 1; j >= barStart; j--) {
      const earlier = notes[j];
      if (earlier.clef === note.clef && earlier.step === note.step) {
        return earlier.alter && !earlier.fromKey ? 0 : null;
      }
    }
    return null;
  }

  // What a tutor would say after a wrong answer. pressed is the pitch class they
  // chose, so someone who only missed the sharp isn't told how to find the letter.
  // In a melody, previous is the note before, and the hint counts from there.
  function explain(note, pressed = null, previous = null) {
    const near = previous?.clef === note.clef && Math.abs(previous.step - note.step) <= 4;
    const howToFind = near ? fromPrevious(previous, note) : findLetter(note);
    const letter = letterOf(note.step);
    const natural = pitchClass(note.step);
    if (!note.alter) {
      if (pressed != null && isBlack(pressed) && Math.abs(pressed - natural) === 1) {
        return `This is plain ${letter}: no sharp or flat applies to it here.`;
      }
      return howToFind;
    }
    const [word, side] = note.alter > 0 ? ['sharp', 'right'] : ['flat', 'left'];
    const reason = note.fromKey
      ? `The key signature makes every ${letter} ${word}`
      : `The ${note.alter > 0 ? '♯' : '♭'} beside it makes this ${letter} ${word}`;
    const alteration = `${reason}: the black key just ${side} of ${letter}.`;
    return pressed === natural ? alteration : `${howToFind} ${alteration}`;
  }

  const INTERVALS = ['unison', '2nd', '3rd', '4th', '5th', '6th', '7th', 'octave'];

  // Letter names from one step to another, both ends included.
  function lettersBetween(from, to) {
    const dir = to >= from ? 1 : -1;
    const path = [];
    for (let s = from; s !== to + dir; s += dir) path.push(letterOf(s));
    return path;
  }

  function fromPrevious(previous, note) {
    const distance = note.step - previous.step;
    const start = letterOf(previous.step);
    if (distance === 0) return `Same place as the note before, so it’s ${start} again.`;
    const interval = INTERVALS[Math.abs(distance)];
    return `It’s ${distance > 0 ? 'up' : 'down'} a ${interval} from ${start}: ${lettersBetween(previous.step, note.step).join(' → ')}.`;
  }

  // Count from the nearest landmark.
  function findLetter({ clef, step }) {
    const landmark = CLEFS[clef].landmarks.reduce((best, l) =>
      Math.abs(l.step - step) < Math.abs(best.step - step) ? l : best
    );
    const isMiddleC = landmark.step === toStep('C4');
    const letter = letterOf(landmark.step);
    if (landmark.step === step) return `${isMiddleC ? 'Middle C' : letter} is a landmark: ${landmark.where}.`;
    const path = lettersBetween(landmark.step, step);
    return `Start from ${isMiddleC ? 'middle C' : letter}, ${landmark.where}. Count ${step > landmark.step ? 'up' : 'down'}: ${path.join(' → ')}.`;
  }

  // Steps that need a ledger line drawn for this note.
  function ledgerSteps({ clef, step }) {
    const bottom = CLEFS[clef].bottom;
    const lines = [];
    for (let s = bottom - 2; s >= step; s -= 2) lines.push(s);
    for (let s = bottom + 10; s <= step; s += 2) lines.push(s);
    return lines;
  }

  function median(values) {
    if (!values.length) return null;
    const v = [...values].sort((a, b) => a - b);
    const mid = v.length >> 1;
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  }

  const Music = {
    LETTERS, SEMITONES, PITCH_LABELS, CLEFS, LEVELS, toStep, letterOf, nameOf, labelOf,
    pitchClass, isBlack, frequencyOf, keyOf, usesBlackKeys, printedSign,
    C_MAJOR, EASY_KEYS, HARDER_KEYS, MELODIES, keySignature, pickItem, PHRASE_LENGTH, INTERVALS,
    inKey, degreeOf, lettersBetween, makeMelody, pickFrom, poolFor, weightOf, pickNote, updateStat, explain, ledgerSteps, median,
  };
  if (typeof module !== 'undefined') module.exports = Music;
  else root.Music = Music;
})(globalThis);
