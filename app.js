(function () {
  const M = window.Music;
  const K = window.Keys;
  const L = window.Learn;
  const $ = (id) => document.getElementById(id);

  const NOTES_PER_ROUND = 24;
  const QUESTIONS_PER_ROUND = 12;
  const PAUSE_MS = 15000; // longer than this means they stepped away; don't time it
  const READY = { accuracy: 0.9, ms: 3000 }; // when to suggest the next level
  const BEAT_S = 0.5; // playback speed for melodies

  const LEVELS = { learn: L.UNITS, notes: M.LEVELS, keys: K.TOPICS, melodies: M.MELODIES };

  // ---------- Saved state ----------
  const STORE = 'sight-reading';
  const saved = { mode: 'learn', clef: 'treble', levels: {}, sound: true, stats: {}, finished: [] };
  try {
    const old = JSON.parse(localStorage.getItem(STORE)) ?? {};
    // Before there were modes, there was a single level, for notes.
    if ('level' in old) old.levels = { notes: old.level };
    delete old.level;
    // Point people from before the guided path at it once.
    if (old.levels && !('learn' in old.levels)) old.mode = 'learn';
    Object.assign(saved, old);
  } catch { /* unreadable or unavailable: start fresh */ }
  saved.levels = { learn: 0, notes: 0, keys: 0, melodies: 0, ...saved.levels };
  const save = () => {
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* private mode */ }
  };
  const levelIndex = () => saved.levels[saved.mode];
  const level = () => LEVELS[saved.mode][levelIndex()];

  // ---------- Sound ----------
  let audio;
  function sound({ step, alter }, output, at) {
    const out = audio.createGain();
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(0.25, at + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
    out.connect(output);
    [1, 0.4, 0.15].forEach((loudness, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = M.frequencyOf(step, alter) * (i + 1);
      gain.gain.value = loudness;
      osc.connect(gain).connect(out);
      osc.start(at);
      osc.stop(at + 1.5);
    });
  }
  function wakeAudio() {
    audio ??= new AudioContext();
    audio.resume();
  }
  function play(note) {
    if (!saved.sound) return;
    wakeAudio();
    sound(note, audio.destination, audio.currentTime);
  }

  // Plays a melody and lights up each note on the staff in time with it.
  let stopPlayback = () => {};
  function playMelody(notes, staff, button) {
    stopPlayback();
    wakeAudio();
    const bus = audio.createGain();
    bus.gain.value = 0.8;
    bus.connect(audio.destination);
    const begin = audio.currentTime + 0.1;
    const columns = staff.querySelectorAll('.column');
    const mark = (i) => columns.forEach((c, n) => c.classList.toggle('playing', n === i));
    notes.forEach((note, i) => sound(note, bus, begin + i * BEAT_S));
    const timers = notes.map((_, i) => setTimeout(() => mark(i), 100 + i * BEAT_S * 1000));
    timers.push(setTimeout(() => stopPlayback(), 100 + notes.length * BEAT_S * 1000 + 800));
    button.textContent = 'Stop';
    stopPlayback = () => {
      timers.forEach(clearTimeout);
      bus.disconnect();
      mark(-1);
      button.textContent = button.dataset.label;
      stopPlayback = () => {};
    };
  }

  // ---------- Moving between screens ----------
  let round;

  function show(id) {
    stopPlayback();
    for (const section of ['lesson', 'practice', 'summary']) $(section).hidden = section !== id;
  }

  function open() {
    round = null;
    renderControls();
    if (level().lesson) showLesson();
    else startRound();
  }

  function showLesson() {
    const { name, lesson, example } = level();
    const notes = example.notes?.(clefsShown()[0]) ?? [];
    $('lesson-title').textContent = name;
    $('lesson-text').replaceChildren(...lesson.map((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    }));
    $('lesson-staff').innerHTML = Staff.draw({
      clefs: clefsShown(),
      key: example.key,
      columns: notes.map((note, i) => ({ notes: [note], label: example.labels[i] })),
      slots: Math.max(4, notes.length),
      title: example.caption,
    });
    $('lesson-caption').textContent = example.caption;
    show('lesson');
    $('hear').hidden = !notes.length;
    $('hear').onclick = () => togglePlayback(notes, $('lesson-staff'), $('hear'));
  }

  // ---------- A round ----------
  // Every round is a list of steps: read a note, or answer a question. Notes and
  // Melodies are all notes, Keys is all questions, and Learn weaves the two.
  function startRound() {
    round = { results: [], marks: [], missed: false };
    if (saved.mode === 'keys') {
      round.steps = Array.from({ length: QUESTIONS_PER_ROUND }, () => ({ ask: askAboutKeys }));
    } else {
      round.key = pickKey();
      round.notes = makeNotes(round.key);
      round.steps = saved.mode === 'learn'
        ? L.stepsFor(level(), round.key, round.notes, saved.stats)
        : round.notes.map((_, i) => ({ note: i }));
    }
    show('practice');
    clearKeys();
    beginStep();
    setFeedback(round.question ? `Click an answer, or ${round.question.typing}.` : introFor(round.key));
  }

  // One key per round, different from the last one where there's a choice.
  let lastKey;
  function pickKey() {
    const { keys } = level();
    if (!keys) return undefined;
    const others = keys.filter((k) => k !== lastKey);
    lastKey = M.pickFrom(others.length ? others : keys, Math.random);
    return lastKey;
  }

  function makeNotes(key) {
    if (saved.mode !== 'notes') return M.makeMelody(level(), saved.clef, key);
    const pool = M.poolFor(saved.clef, levelIndex(), key);
    const notes = [];
    while (notes.length < NOTES_PER_ROUND) {
      notes.push(M.pickNote(pool, saved.stats, notes[notes.length - 1]));
    }
    return notes;
  }

  function askAboutKeys() {
    round.item = M.pickItem(level().items, (i) => i.id, saved.stats, round.item);
    return { ...level().ask(round.item), id: round.item.id, typing: level().typing };
  }

  const currentStep = () => round.steps[round.results.length];

  function beginStep() {
    const step = currentStep();
    round.question = step.ask?.() ?? null;
    round.found = [];
    round.missed = false;
    round.shownAt = performance.now();

    const usesPiano = !round.question || Boolean(round.question.find);
    $('keys').hidden = !usesPiano;
    $('options').hidden = usesPiano;
    const blackKeys = usesBlackKeys();
    $('keys').querySelectorAll('.black').forEach((b) => { b.disabled = !blackKeys; });
    $('prompt').hidden = !round.question && saved.mode !== 'learn';
    $('prompt').textContent = round.question?.prompt ??
      `Phrase ${Math.floor(step.note / M.PHRASE_LENGTH) + 1} of ${round.notes.length / M.PHRASE_LENGTH}: read each note`;
    if (round.question?.options) renderOptions(round.question.options);
    $('bar').style.width = `${(round.results.length / round.steps.length) * 100}%`;
    renderStep();
  }

  const usesBlackKeys = () => Boolean(round.question?.find) || M.usesBlackKeys(level());

  function finishStep(id, reviewText) {
    const elapsed = performance.now() - round.shownAt;
    const correct = !round.missed;
    const ms = round.missed || elapsed > PAUSE_MS ? null : elapsed;
    saved.stats[id] = M.updateStat(saved.stats[id], correct, ms);
    save();
    round.results.push({ correct, ms, id, reviewText, isNote: !round.question });
    if (round.results.length === round.steps.length) showSummary();
    else beginStep();
  }

  // ---------- Drawing ----------
  const clefsShown = () => (saved.clef === 'both' ? ['treble', 'bass'] : [saved.clef]);
  const notesPerLine = () => (window.innerWidth < 600 ? 4 : 8);

  function drawLine(start, slots, active, title) {
    return Staff.draw({
      clefs: clefsShown(),
      key: round.key,
      slots,
      active,
      barEvery: saved.mode === 'notes' ? undefined : 4,
      title,
      columns: round.notes.slice(start, start + slots).map((note, i) => {
        const correct = round.marks[start + i];
        const answered = correct !== undefined;
        return {
          notes: [note],
          signs: [M.printedSign(round.notes, start, start + i)],
          state: !answered ? '' : correct ? 'good' : 'missed',
          label: answered ? M.labelOf(note) : '',
        };
      }),
    });
  }

  function renderStep() {
    const focus = round.question ? round.question.focus : [currentStep().note];
    if (!focus) {
      $('staff').innerHTML = drawSignature(round.question);
      return;
    }
    const slots = notesPerLine();
    const start = Math.floor(focus[0] / slots) * slots;
    const title = `Sheet music, note ${focus.map((i) => i + 1).join(' and ')} of ${round.notes.length}`;
    $('staff').innerHTML = drawLine(start, slots, focus.map((i) => i - start), title);
  }

  // When recalling a key, its signature fills in as the notes are found.
  function drawSignature({ key, find }) {
    const keep = (list) => (find ? list.filter((_, i) => round.found.includes(find[i])) : list);
    const known = {
      ...key,
      letters: keep(key.letters),
      steps: { treble: keep(key.steps.treble), bass: keep(key.steps.bass) },
    };
    return Staff.draw({
      clefs: clefsShown(), key: known, columns: [], slots: 4,
      title: `Key signature with ${known.letters.length} ${key.alter > 0 ? 'sharps' : 'flats'}`,
    });
  }

  function renderOptions(options) {
    // Reuse the buttons so keyboard focus survives from question to question.
    while ($('options').children.length > options.length) $('options').lastChild.remove();
    while ($('options').children.length < options.length) {
      const b = document.createElement('button');
      b.type = 'button';
      $('options').append(b);
    }
    options.forEach((o, i) => {
      $('options').children[i].textContent = o.label;
      $('options').children[i].dataset.label = o.label;
    });
  }

  function introFor(key) {
    const blackKeys = usesBlackKeys();
    const typing = blackKeys
      ? 'Typing? Hold Shift for sharp, Option or Alt for flat.'
      : 'Use the keys below, or type A–G.';
    if (key) {
      const changes = key.letters.length
        ? `every ${K.listOf(key.letters)} is ${key.alter > 0 ? 'sharp' : 'flat'}`
        : 'no sharps or flats';
      return `${key.name}: ${changes}. ${typing}`;
    }
    return blackKeys ? `The black keys count now. ${typing}` : `Name the highlighted note. ${typing}`;
  }

  // ---------- Answers ----------
  // Answers are pitch classes, so C♯ and D♭ are the same key, as on a piano.
  function answerNote(pc, pressed) {
    const index = currentStep().note;
    const note = round.notes[index];
    clearKeys();

    if (M.pitchClass(note.step, note.alter) !== pc) {
      round.missed = true;
      pressed.forEach((k) => k.classList.add('wrong'));
      const previous = saved.mode === 'notes' ? null : round.notes[index - 1];
      setFeedback(`Not ${M.PITCH_LABELS[pc]}. ${M.explain(note, pc, previous)}`, 'bad');
      return;
    }
    play(note);
    flash(pressed);
    setFeedback(round.missed ? `Yes, that’s ${M.labelOf(note)}.` : '');
    round.marks[index] = !round.missed;
    finishStep(M.keyOf(note), `${M.labelOf(note)} (${note.clef}): ${M.explain(note)}`);
  }

  function finishQuestion() {
    const { id, done, prompt, explain } = round.question;
    setFeedback(done);
    finishStep(id, `${prompt.replace(/^(Look ahead: |Quick review\. )/, '')} ${explain}`);
  }

  function answerOption(label) {
    const button = [...$('options').children].find((b) => b.dataset.label === label);
    clearKeys();
    if (label !== round.question.answer) {
      round.missed = true;
      button.classList.add('wrong');
      const sentence = /same|step/i.test(label) ? 'Not quite.' : `Not ${label}.`;
      setFeedback(`${sentence} ${round.question.explain}`, 'bad');
      return;
    }
    flash([button]);
    finishQuestion();
  }

  function answerFind(pc, pressed) {
    const { find, key, explain } = round.question;
    if (round.found.includes(pc)) return;
    clearKeys('wrong');
    if (!find.includes(pc)) {
      round.missed = true;
      pressed.forEach((k) => k.classList.add('wrong'));
      setFeedback(`${M.PITCH_LABELS[pc]} isn’t in the signature. ${explain}`, 'bad');
      return;
    }
    round.found.push(pc);
    const letter = key.letters[find.indexOf(pc)];
    play({ step: M.toStep(`${letter}4`), alter: key.alter });
    if (round.found.length === find.length) {
      clearKeys();
      flash(pressed);
      finishQuestion();
      return;
    }
    keysFor(pc).forEach((k) => k.classList.add('right'));
    setFeedback(`Yes, ${letter}${key.alter > 0 ? '♯' : '♭'}. There’s more.`);
    renderStep();
  }

  // ---------- Summary ----------
  function showSummary() {
    const right = round.results.filter((r) => r.correct).length;
    const accuracy = right / round.steps.length;
    const quiz = saved.mode === 'keys';
    const learn = saved.mode === 'learn';
    const melody = learn || saved.mode === 'melodies';
    const timed = round.results.filter((r) => r.ms != null && (quiz || r.isNote));
    const ms = M.median(timed.map((r) => r.ms));
    const accurate = accuracy >= READY.accuracy;
    // Theory takes thought, so only pure reading is judged on speed.
    const ready = accurate && (quiz || learn || (ms != null && ms <= READY.ms));
    const next = LEVELS[saved.mode][levelIndex() + 1];
    if (learn && ready && !saved.finished.includes(level().name)) {
      saved.finished.push(level().name);
      save();
      renderControls();
    }

    $('summary-title').textContent = `${level().name}: round finished`;
    $('accuracy').textContent = `${right} of ${round.steps.length}`;
    $('speed-label').textContent = quiz ? 'Typical time per question' : 'Typical time per note';
    $('speed').textContent = ms == null ? '–' : `${(ms / 1000).toFixed(1)} s`;

    const missed = new Map(round.results.filter((r) => !r.correct).map((r) => [r.id, r.reviewText]));
    let advice;
    if (ready && next) advice = 'You’ve got this one. Time to move up.';
    else if (ready && learn) advice = 'You’ve finished the path. Revisit any lesson, or mix it up in Notes and Melodies.';
    else if (ready && quiz) advice = 'You know your key signatures. Put them to work in Learn, or in Melodies.';
    else if (ready) advice = 'You’re reading the hardest level comfortably. Keep it fresh with a round a day.';
    else if (accurate) advice = 'Accurate. Now aim to recognize each note without counting to it.';
    else advice = 'Take your time and get each one right first; speed follows. These will come up more often:';
    if (melody && !accurate) {
      advice = 'Try reading the distance from one note to the next instead of naming each from scratch. These are worth another look:';
    }
    $('advice').textContent = advice;
    $('review').replaceChildren(...[...missed.values()].slice(0, 4).map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));

    $('next').hidden = !next;
    if (next) $('next').textContent = `Next: ${next.name}`;
    $('again').classList.toggle('primary', !(ready && next));
    $('next').classList.toggle('primary', ready);
    $('reread').hidden = !level().lesson;

    show('summary');
    $('score-section').hidden = !melody;
    if (melody) renderScore();
    $('summary-title').focus();
  }

  function renderScore() {
    const slots = notesPerLine();
    let html = '';
    for (let start = 0; start < round.notes.length; start += slots) {
      html += drawLine(start, slots, [], `Melody, from note ${start + 1}`);
    }
    $('score').innerHTML = html;
  }

  // ---------- Controls ----------
  const keysFor = (pc) => [...$('keys').querySelectorAll(`[data-pc="${pc}"]`)];

  function clearKeys(...classes) {
    const remove = classes.length ? classes : ['right', 'wrong'];
    for (const b of [...$('keys').children, ...$('options').children]) b.classList.remove(...remove);
  }

  function flash(buttons) {
    buttons.forEach((b) => b.classList.add('right'));
    setTimeout(() => buttons.forEach((b) => b.classList.remove('right')), 250);
  }

  function setFeedback(text, cls = '') {
    $('feedback').textContent = text;
    $('feedback').className = cls;
  }

  function renderControls() {
    for (const setting of ['mode', 'clef']) {
      $(setting).querySelectorAll('button').forEach((b) =>
        b.setAttribute('aria-pressed', b.dataset.value === saved[setting])
      );
    }
    $('level').replaceChildren(
      ...LEVELS[saved.mode].map((l, i) => new Option(`${i + 1}. ${l.name}${saved.mode === 'learn' && saved.finished.includes(l.name) ? ' ✓' : ''}`, i))
    );
    $('level').value = levelIndex();
    renderSound();
  }
  const renderSound = () => { $('sound').textContent = saved.sound ? 'Sound on' : 'Sound off'; };

  function goToLevel(index) {
    saved.levels[saved.mode] = index;
    save();
    open();
  }

  // Two octaves. Either one counts: the exercise is naming the note.
  function addKey(pc, whiteIndex) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.pc = pc;
    b.className = M.isBlack(pc) ? 'black' : 'white';
    if (whiteIndex >= 7) b.classList.add('upper');
    b.style.setProperty('--i', whiteIndex + 1); // black keys sit on this boundary
    for (const name of M.PITCH_LABELS[pc].split('/')) {
      const span = document.createElement('span');
      span.textContent = name;
      b.append(span);
    }
    b.setAttribute('aria-label', M.PITCH_LABELS[pc].replace('/', ' or ').replace('♯', ' sharp').replace('♭', ' flat'));
    $('keys').append(b);
  }
  for (let i = 0; i < 14; i++) {
    const pc = M.SEMITONES[i % 7];
    addKey(pc, i);
    if (M.isBlack((pc + 1) % 12)) addKey(pc + 1, i);
  }

  // pressed = the key that was clicked. When typing there isn't one, so the
  // answer lights up in both octaves.
  function pressPiano(pc, pressed = keysFor(pc)) {
    if (round.question) answerFind(pc, pressed);
    else answerNote(pc, pressed);
  }

  $('keys').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) pressPiano(Number(b.dataset.pc), [b]);
  });
  $('options').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) answerOption(b.dataset.label);
  });
  for (const setting of ['mode', 'clef']) {
    $(setting).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      saved[setting] = b.dataset.value;
      save();
      open();
    });
  }
  $('level').addEventListener('change', (e) => {
    goToLevel(Number(e.target.value));
    e.target.blur(); // so typing A–G answers notes instead of searching the menu
  });
  $('sound').addEventListener('click', () => {
    saved.sound = !saved.sound;
    save();
    renderSound();
  });
  $('start').addEventListener('click', startRound);
  $('again').addEventListener('click', startRound);
  $('reread').addEventListener('click', showLesson);
  $('next').addEventListener('click', () => goToLevel(levelIndex() + 1));
  function togglePlayback(notes, staff, button) {
    if (button.textContent === 'Stop') stopPlayback();
    else playMelody(notes, staff, button);
  }
  $('listen').addEventListener('click', () => togglePlayback(round.notes, $('score'), $('listen')));

  document.addEventListener('keydown', (e) => {
    if ($('practice').hidden) return;
    if (e.metaKey || e.ctrlKey || e.repeat || e.target.tagName === 'SELECT') return;
    if (round.question?.options) {
      const option = round.question.options.find((o) => o.key === e.key.toUpperCase());
      if (option && !e.altKey) answerOption(option.label);
      return;
    }
    const blackKeys = usesBlackKeys();
    if (e.altKey && !blackKeys) return;
    // Option+letter types a symbol on a Mac, so read the physical key instead.
    const letter = e.altKey ? e.code.replace('Key', '') : e.key.toUpperCase();
    if (!M.LETTERS.includes(letter)) return;
    if (e.altKey) e.preventDefault();
    const alter = !blackKeys ? 0 : e.altKey ? -1 : e.shiftKey ? 1 : 0;
    pressPiano(M.pitchClass(M.LETTERS.indexOf(letter), alter));
  });
  // Redraw only when the number of notes per line changes. Phones also fire
  // resize while scrolling, which shouldn't interrupt a melody.
  let slotsDrawn = notesPerLine();
  window.addEventListener('resize', () => {
    if (!round || notesPerLine() === slotsDrawn) return;
    slotsDrawn = notesPerLine();
    if (!$('practice').hidden) renderStep();
    else if (!$('score-section').hidden && !$('summary').hidden) {
      stopPlayback();
      renderScore();
    }
  });

  for (const [id, label] of [['listen', 'Listen to the melody'], ['hear', 'Hear the example']]) {
    $(id).dataset.label = label;
    $(id).textContent = label;
  }
  open();
})();
