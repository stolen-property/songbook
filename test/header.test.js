const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
// chords in A, as on the saved sheet; placeholder words instead of lyrics
const songA = ['[Intro]', 'A C#m F#m E', 'A C#m', '', '[Verse 1]', 'F#m E           A                  C#m        F#m E', '    words words words words words words', '            A                  C#m          F#m E', 'words words words words words', '', '[Chorus]', 'D       A/C# Esus4 E', ' words words words', 'D      A/C# Esus4 E          A', ' words words words words'];
const songC = songA.map(l => /^[\[ ]|^$/.test(l) && !/^ *[A-G]/.test(l) ? l : l); // same sheet, used below after shifting by hand
const check = (name, lines, want) => {
  const c = E.clean(lines.join('\n'));
  const m = c.meta;
  console.log(name, JSON.stringify({ key: m.key, capo: m.capo, moved: m.pasteShift, header: m.headerKey, tuning: m.tuning, title: m.title }), '\n   ', c.fixes.map(f => f.text).join(' | '));
  assert.strictEqual(c.body.split('\n')[0], '[Intro]', name + ': body starts at the intro');
  Object.keys(want).forEach(k => assert.deepStrictEqual(m[k], want[k], name + ': ' + k));
  const song = Object.assign({}, m, { body: c.body, shapes: c.shapes });
  return { c, song };
};
const junk = ['2,345,678 views9,876 saves12 comments', 'Speed', '0.2'];
// 1. header run together on one line, site transpose shown
let r = check('run-together + Tr', ['Fix It Chords by Somebody', ...junk, 'Tr. -3', 'Official version created by professional UG guitarists', 'Difficulty: noviceTuning: E A D G B EKey: EbCapo: 3rd fret', '', ...songA],
  { key: 'A', capo: 3, pasteShift: -3, headerKey: 'Eb', tuning: 'standard', title: 'Fix It' });
assert.strictEqual(E.keyName(E.shiftKey(E.parseKey(r.song.key), E.sourceOffset(r.song))), 'Eb', 'original key');
assert.deepStrictEqual(E.defaultMy(r.song), { shift: -3, capo: 3, tuneDown: 0 });
const my = E.defaultMy(r.song);
assert.strictEqual(E.sourceOffset(r.song) + my.shift - my.capo + my.tuneDown, 0, 'opens showing the chords as pasted');
// 2. same, site says Tr. 0 or says nothing: worked out from the chords
check('run-together, Tr. 0', ['Fix It Chords by Somebody', ...junk, 'Tr. 0', 'Difficulty: noviceTuning: E A D G B EKey: EbCapo: 3rd fret', '', ...songA], { key: 'A', capo: 3, pasteShift: -3, headerKey: 'Eb' });
check('one per line', ['Fix It Chords by Somebody', 'Difficulty: novice', 'Tuning: E A D G B E', 'Key: Eb', 'Capo: 3rd fret', '', ...songA], { key: 'A', capo: 3, pasteShift: -3 });
// 3. label and value on separate lines
check('label above value', ['Fix It Chords by Somebody', 'Difficulty:', 'novice', 'Tuning:', 'E A D G B E', 'Key:', 'Eb', 'Capo:', '3rd fret', '', ...songA], { key: 'A', capo: 3, pasteShift: -3, tuning: 'standard' });
// 4. not transposed: C shapes, capo 3, key Eb
const inC = ['[Intro]', 'C Em Am G', 'C Em', '', '[Verse 1]', 'Am G           C                  Em        Am G', '    words words words', '', '[Chorus]', 'F       C/E Gsus4 G', ' words words', 'F      C/E Gsus4 G          C', ' words'];
r = check('untouched sheet', ['Fix It Chords by Somebody', 'Difficulty: noviceTuning: E A D G B EKey: EbCapo: 3rd fret', '', ...inC], { key: 'C', capo: 3, pasteShift: 0, headerKey: 'Eb' });
assert.strictEqual(E.keyName(E.shiftKey(E.parseKey(r.song.key), E.sourceOffset(r.song))), 'Eb');
// 5. a bare label with nothing under it does not swallow the section heading
let c = E.clean(['Capo:', '[Intro]', 'G C', '', '[Verse 1]', 'G  D', 'words'].join('\n'));
assert.strictEqual(c.body, '[Intro]\nG C\n\n[Verse 1]\nG  D\nwords'); assert.strictEqual(c.meta.capo, 0);
// 6. note round trip keeps the setup
const full = Object.assign({}, E.clean(['Fix It Chords by Somebody', 'Tr. -3', 'Difficulty: noviceTuning: E A D G B EKey: EbCapo: 3rd fret', '', ...songA].join('\n')));
const song = Object.assign({}, full.meta, { body: full.body, shapes: full.shapes });
const back = E.clean(E.toMarkdown(song));
console.log('round trip', JSON.stringify({ key: back.meta.key, capo: back.meta.capo, moved: back.meta.pasteShift }));
assert.strictEqual(back.meta.key, 'A'); assert.strictEqual(back.meta.capo, 3); assert.strictEqual(back.meta.pasteShift, -3); assert.strictEqual(back.body, full.body);
// 7. playing it: back to the original key with the capo on 3 gives the C shapes
const names = E.collectChords(song.body).list.map(x => E.transposeChord(x.name, E.sourceOffset(song) + 0 - 3 + 0, E.parseKey('C')));
console.log('original key, capo 3 ->', names.join(' '));
assert.deepStrictEqual(names.slice(0, 4), ['C', 'Em', 'Am', 'G']);
console.log('HEADER TESTS PASSED');
