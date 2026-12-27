// Key signature lessons and their questions. No DOM.
//
// Each topic asks about items (weak ones come up more often). ask() returns
// { prompt, key, explain, done } plus either:
//   options + answer  – choose one button, or
//   find              – pitch classes to press on the piano, in any order.
// key is the signature to draw. done is said once the answer is right.
(function (root) {
  const M = typeof module !== 'undefined' ? require('./music.js') : root.Music;

  const KEYS = [M.C_MAJOR, ...M.EASY_KEYS, ...M.HARDER_KEYS];
  const byName = (name) => KEYS.find((k) => k.name === name);
  const tonicOf = (key) => key.name.split(' ')[0];
  const sign = (alter) => (alter > 0 ? '♯' : '♭');
  const word = (alter) => (alter > 0 ? 'sharp' : 'flat');
  const signsOf = (key) => key.letters.map((l) => l + sign(key.alter));
  const listOf = (items) => items.join(', ').replace(/, (?=[^,]*$)/, ' and ');
  const ORDER = {
    1: M.keySignature('', 1, 7).letters,
    '-1': M.keySignature('', -1, 7).letters,
  };
  const PHRASE = {
    1: 'Father Charles Goes Down And Ends Battle',
    '-1': 'Battle Ends And Down Goes Charles’ Father',
  };

  // How to work out what a key contains from its name.
  function recall(key) {
    const signs = signsOf(key);
    if (!signs.length) return 'C major has no sharps or flats.';
    if (key.name === 'F major') return 'F major is the one to memorize: one flat, B♭.';
    if (key.alter > 0) {
      const last = signs[signs.length - 1];
      return `The last sharp is a half step below ${tonicOf(key)}: ${last}. Say the sharps in order until you reach it: ${signs.join(', ')}.`;
    }
    return `Say the flats in order until you reach ${tonicOf(key)}, then add one more: ${signs.join(', ')}.`;
  }

  // How to name a key from its signature.
  function identify(key) {
    const signs = signsOf(key);
    if (!signs.length) return 'No sharps or flats is C major.';
    if (key.name === 'F major') return 'One flat is the one to memorize: F major.';
    return key.alter > 0
      ? `The last sharp is ${signs[signs.length - 1]}. Go up a half step: ${key.name}.`
      : `Look at the second-to-last flat, ${signs[signs.length - 2]}: ${key.name}.`;
  }

  const TOPICS = [
    {
      name: 'The order',
      lesson: [
        'Sharps and flats in a key signature always appear in the same order. Learn that one order and you never have to memorize each key separately.',
        `Sharps: F C G D A E B. “${PHRASE[1]}.”`,
        `Flats are the same list backwards: B E A D G C F. “${PHRASE[-1]}.”`,
        'So a key with two sharps always has F♯ and C♯. It can’t be any other pair.',
      ],
      example: { key: M.keySignature('', 1, 7), caption: 'All seven sharps, in order: F C G D A E B.' },
      typing: 'type the letter',
      items: [1, -1].flatMap((alter) => ORDER[alter].map((letter, i) => ({ id: `order:${alter}:${i}`, alter, i }))),
      ask({ alter, i }) {
        const answer = ORDER[alter][i];
        return {
          prompt: i === 0 ? `Which ${word(alter)} always comes first?` : `Which ${word(alter)} comes next?`,
          key: M.keySignature('', alter, i),
          options: M.LETTERS.map((l) => ({ label: l + sign(alter), key: l })),
          answer: answer + sign(alter),
          explain: `The order is ${ORDER[alter].join(' ')}: “${PHRASE[alter]}.”`,
          done: `Yes, ${answer}${sign(alter)}.`,
        };
      },
    },
    {
      name: 'What’s in the key',
      lesson: [
        'When you know the key, you should know which notes change before you play anything. You can work it out from the name.',
        'Sharp keys: the last sharp is a half step below the key note. For A major that’s G♯, so say the order until you get there: F♯, C♯, G♯.',
        'Flat keys have a flat in their name. Say the flats until you reach it, then add one more. For E♭ major: B♭, E♭, and one more, A♭.',
        'Two to memorize: C major has none, and F major has one flat, B♭.',
      ],
      example: { key: byName('A major'), caption: 'A major: F♯, C♯, G♯. The last one, G♯, is a half step below A.' },
      typing: 'type letters with Shift for sharp, Option or Alt for flat',
      items: KEYS.filter((k) => k.letters.length).map((key) => ({ id: `find:${key.name}`, key })),
      ask({ key }) {
        return {
          prompt: `${key.name}: press every black key it uses.`,
          key,
          find: key.letters.map((l) => M.pitchClass(M.LETTERS.indexOf(l), key.alter)),
          explain: recall(key),
          done: `Yes, ${key.name} has ${listOf(signsOf(key))}.`,
        };
      },
    },
    {
      name: 'Name the key',
      lesson: [
        'Now the other way round: you see the signature at the start of a line and name the key.',
        'Sharps: find the last sharp and go up a half step. If it’s C♯, the key is D major.',
        'Flats: the second-to-last flat is the key. B♭, E♭, A♭ is E♭ major. One flat is F major.',
        'Every signature is also shared with a minor key. These questions use the major name.',
      ],
      example: { key: byName('E♭ major'), caption: 'B♭, E♭, A♭. The second-to-last is E♭, so this is E♭ major.' },
      typing: 'type 1 to 9',
      items: KEYS.map((key) => ({ id: `name:${key.name}`, key })),
      ask({ key }) {
        return {
          prompt: 'Which major key is this?',
          key,
          options: KEYS.map((k, i) => ({ label: k.name, key: String(i + 1) })),
          answer: key.name,
          explain: identify(key),
          done: `Yes, ${key.name}.`,
        };
      },
    },
  ];

  const Keys = { KEYS, TOPICS, ORDER, signsOf, listOf, recall };
  if (typeof module !== 'undefined') module.exports = Keys;
  else root.Keys = Keys;
})(globalThis);
