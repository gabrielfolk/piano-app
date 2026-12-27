// Draws sheet music as an SVG string. No state.
(function (root) {
  const M = typeof module !== 'undefined' ? require('./music.js') : root.Music;

  const GAP = 14; // distance between staff lines
  const COLUMN_W = 78;
  const SIGN_W = 14; // width of one sharp or flat in a key signature
  const TOP = 62; // room above the first staff for ledger lines

  // Glyphs from the SMuFL standard, which the Bravura font implements.
  // The font is designed so that 1em = 4 staff spaces.
  const GLYPH = { treble: '\uE050', bass: '\uE062', notehead: '\uE0A4', brace: '\uE000' };
  const SIGN = { 1: '\uE262', 0: '\uE261', '-1': '\uE260' };
  const CLEF_LINE = { treble: M.toStep('G4'), bass: M.toStep('F3') };
  const HEAD_W = 1.18 * GAP;

  const line = (cls, x1, y1, x2, y2) =>
    `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const glyph = (char, x, y, size = GAP * 4) =>
    `<text class="glyph" x="${x}" y="${y}" font-size="${size}">${char}</text>`;

  // columns: [{ notes, signs, state, label }]. Notes in one column share a clef
  //   and a stem. signs[i] is the sign beside notes[i], or null.
  // slots: how many columns wide to draw. active: indexes of the highlighted ones.
  // barEvery: draw a bar line after this many columns.
  function draw({ clefs, key, columns, slots, active = [], barEvery, title }) {
    const both = clefs.length > 1;
    const top = { [clefs[0]]: TOP };
    if (both) top[clefs[1]] = TOP + GAP * 11;
    const lastBottom = top[clefs[clefs.length - 1]] + GAP * 4;
    const height = lastBottom + 76;
    const x0 = both ? 18 : 4;
    const signatureX = x0 + 54;
    const left = Math.max(84, signatureX + (key ? key.letters.length : 0) * SIGN_W + 6);
    const width = left + slots * COLUMN_W + 6;
    const yOf = (clef, step) => top[clef] + GAP * 4 - ((step - M.CLEFS[clef].bottom) * GAP) / 2;

    let svg = '';
    for (const i of active) {
      svg += `<rect class="band" x="${left + i * COLUMN_W + 6}" y="4" width="${COLUMN_W - 12}" height="${height - 8}" rx="8"/>`;
    }
    for (const clef of clefs) {
      for (let i = 0; i < 5; i++) {
        svg += line('staff-line', x0, top[clef] + i * GAP, width - 4, top[clef] + i * GAP);
      }
      svg += glyph(GLYPH[clef], x0 + 8, yOf(clef, CLEF_LINE[clef]));
      key?.steps[clef].forEach((step, i) => {
        svg += glyph(SIGN[key.alter], signatureX + i * SIGN_W, yOf(clef, step));
      });
    }
    // Bar lines, joined across both staves of a grand staff.
    const bar = (x) => line('staff-line', x, TOP, x, lastBottom);
    svg += bar(width - 4);
    for (let i = barEvery; i < slots; i += barEvery) svg += bar(left + i * COLUMN_W);
    if (both) svg += bar(x0) + glyph(GLYPH.brace, 4, lastBottom, lastBottom - TOP);

    columns.forEach(({ notes, signs = [], state = '', label = '' }, i) => {
      const cx = left + i * COLUMN_W + COLUMN_W / 2;
      const clef = notes[0].clef;
      const steps = notes.map((n) => n.step);
      const low = Math.min(...steps);
      const high = Math.max(...steps);
      const middle = M.CLEFS[clef].bottom + 4;
      const up = (low + high) / 2 < middle;
      // Stems are an octave long, but always reach at least the middle line.
      const stemX = up ? cx + HEAD_W / 2 - 0.9 : cx - HEAD_W / 2 + 0.9;
      const stemStart = up ? yOf(clef, low) - 2 : yOf(clef, high) + 2;
      const stemEnd = up
        ? Math.min(yOf(clef, high) - GAP * 3.5, yOf(clef, middle))
        : Math.max(yOf(clef, low) + GAP * 3.5, yOf(clef, middle));

      svg += `<g class="column ${state}">`;
      const ledgers = new Set(notes.flatMap(M.ledgerSteps));
      for (const s of ledgers) {
        svg += line('ledger', cx - HEAD_W * 0.9, yOf(clef, s), cx + HEAD_W * 0.9, yOf(clef, s));
      }
      svg += line('stem', stemX, stemStart, stemX, stemEnd);
      notes.forEach((note, n) => {
        const y = yOf(clef, note.step);
        if (signs[n] != null) svg += glyph(SIGN[signs[n]], cx - 31, y);
        svg += glyph(GLYPH.notehead, cx - HEAD_W / 2, y);
      });
      svg += `<text class="name" x="${cx}" y="${height - 16}">${label}</text></g>`;
    });

    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}">${svg}</svg>`;
  }

  const Staff = { draw };
  if (typeof module !== 'undefined') module.exports = Staff;
  else root.Staff = Staff;
})(globalThis);
