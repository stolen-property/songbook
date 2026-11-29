const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
// --- wrapping: pieces rebuild the original two lines exactly, and never split a word or a chord
const body = '[V]\n           C#m7\nIt\'s not a silly little moment\nBbmaj7  F\nI\'m going\nG   D/F#   Em7   (x2)';
const lines = E.render(body, 0, E.parseKey('E'))[0].lines;
const pair = (i, lyric) => E.segmentPair(lines[i].parts, lyric);
let segs = pair(0, lines[1].text);
assert.deepStrictEqual(segs.map(s => s.lyric), ["It's ", 'not ', 'a ', 'silly ', 'little ', 'moment']);
assert.deepStrictEqual(segs.map(s => s.chord.map(p => p.t).join('')), ['     ', '    ', '  ', 'C#m7  ', '       ', '      ']);
assert.strictEqual(segs[3].chord[0].c, true);
segs = pair(2, lines[3].text);                       // a chord wider than its word keeps the pair in one piece
assert.strictEqual(segs.length, 1); assert.strictEqual(segs[0].lyric, "I'm going");
segs = pair(4, null);                                // chords with no lyric under them: one piece per chord
assert.deepStrictEqual(segs.map(s => s.chord.map(p => p.t).join('')), ['G   ', 'D/F#   ', 'Em7   ', '(x2)']);
assert(segs.every(s => s.lyric === null));
[[0, lines[1].text], [2, lines[3].text], [4, null]].forEach(([i, lyric]) => {
  const sg = pair(i, lyric), top = lines[i].parts.map(p => p.t).join('');
  assert.strictEqual(sg.map(s => s.chord.map(p => p.t).join('')).join('').replace(/\s+$/, ''), top.replace(/\s+$/, ''));
  if (lyric != null) assert.strictEqual(sg.map(s => s.lyric).join('').replace(/\s+$/, ''), lyric);
});
// --- chord outline for the notes prompt carries no lyrics
const outline = E.chordOutline('[Verse 1]\nG   C\nsome private words\nD\nmore words\n\n[Chorus]\nEm  C', 0, E.parseKey('G'));
assert.strictEqual(outline, '[Verse 1] G C | D\n[Chorus] Em C');
// --- PDF text layout: positions become columns, big vertical gaps become blank lines
const cw = 6, at = (str, col, row) => ({ str, x: 50 + col * cw, y: 700 - row * 12, w: str.length * cw, h: 10 });
const text = E.layoutText([at('words under the chords', 0, 1), at('G', 6, 0), at('Am7', 16, 0), at('[Chorus]', 0, 4), at('C', 0, 5), at('second', 0, 6), at('line', 7, 6)]);
console.log(JSON.stringify(text));
assert.strictEqual(text, '      G         Am7\nwords under the chords\n\n[Chorus]\nC\nsecond line');
assert.strictEqual(E.layoutText([]), '');
// pieces of one word that touch are joined without a space; a real gap gets one
assert(/^Hello +there$/.test(E.layoutText([{ str: 'Hel', x: 0, y: 0, w: 15, h: 10 }, { str: 'lo', x: 15, y: 0, w: 9, h: 10 }, { str: 'there', x: 32, y: 0, w: 24, h: 10 }])));
assert.strictEqual(E.classify('G   D/F#   Em7   (x2)'), 'chords');
console.log('PLAY TESTS PASSED');
