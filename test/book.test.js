// My Chords: reading a note edited by hand, adding and removing, and matching shapes to songs. Also which file goes with which note.
const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
const at = (t, name, inst, tuning) => E.bookCharts(E.readBook(t), name, inst || 'guitar', tuning || '').map(p => E.fretsOf(p).join(' '));
// 1. a note written by a person, in more than one style
const hand = ['# My Chords', 'Some words about G and 5 things.', '', '## Standard', 'G   3 2 0 0 3 3', '- Bb: x13331', 'Cadd9 = x-3-2-0-3-3', '', '## Drop D', 'G 5x0003', 'D/F# 4 0 0 2 3 2', '', '### Guitar, DADGAD tuning', 'G 5 2 0 0 2 0', '',
  '## Guitar, half step down', 'E 0 2 2 1 0 0', '', '## Uke', 'C 0003', '', 'High ones: Am 5 7 7 5 5 5', 'Bm 10 12 12 11 10 10', 'H 1 2 3 4 5 6', 'G 1 2 3'].join('\n');
assert.deepStrictEqual(at(hand, 'G'), ['3 2 0 0 3 3']); assert.deepStrictEqual(at(hand, 'G', 'guitar', 'D A D G B E'), ['5 x 0 0 0 3']); assert.deepStrictEqual(at(hand, 'G', 'guitar', 'D A D G A D'), ['5 2 0 0 2 0']);
assert.deepStrictEqual(at(hand, 'A#'), ['x 1 3 3 3 1'], 'Bb and A# are one chord'); assert.deepStrictEqual(at(hand, 'Cadd2'), ['x 3 2 0 3 3']);
assert.deepStrictEqual(at(hand, 'E'), ['0 2 2 1 0 0'], 'half step down uses standard shapes'); assert.deepStrictEqual(at(hand, 'C', 'ukulele'), ['0 0 0 3']); assert.deepStrictEqual(at(hand, 'C'), []);
assert.deepStrictEqual(at(hand, 'D/F#', 'guitar', 'D A D G B E'), ['4 0 0 2 3 2']); assert.deepStrictEqual(at(hand, 'D', 'guitar', 'D A D G B E'), [], 'a bass note makes it a different chord');
assert.deepStrictEqual(at(hand, 'Bm'), ['10 12 12 11 10 10']); assert.deepStrictEqual(at(hand, 'Am'), [], 'a sentence is not a shape');
// 2. adding: into the right section, once, with everything else untouched
let t = E.addToBook(hand, { inst: 'guitar', tuning: 'Drop D', name: 'Em', frets: '222000' });
assert.strictEqual(t.split('\n').length, hand.split('\n').length + 2); assert(hand.split('\n').every(l => t.includes(l)));
assert.deepStrictEqual(at(t, 'Emin', 'guitar', 'D A D G B E'), ['2 2 2 0 0 0']); assert.deepStrictEqual(at(t, 'Em'), []);
assert.strictEqual(E.addToBook(t, { inst: 'guitar', tuning: 'D A D G B E', name: 'Em', frets: [2, 2, 2, 0, 0, 0] }), t, 'the same shape is not added twice');
t = E.addToBook('', { inst: 'guitar', name: 'G', frets: '320033' }); assert(t.startsWith('---\ntitle: My Chords\n'));
const gone = E.removeFromBook(t, { inst: 'guitar', name: 'G', frets: '320033' }); assert.deepStrictEqual(E.readBook(gone), []);
assert.strictEqual(E.addToBook(gone, { inst: 'guitar', name: 'G', frets: '320033' }), t, 'an emptied section is used again');
// 3. what is turned away
[{ name: 'G', frets: '3 2 0' }, { name: 'G', frets: 'x x x x x x' }, { name: 'Nope', frets: '320003' }, { name: 'G', frets: '3 2 0 0 0 99' }, { name: 'G', frets: '320003', tuning: 'DADFGBE' }, { name: 'G\n# x', frets: '320003' }, null, 'G'].forEach(x => assert.strictEqual(E.tidyShape(x), null, JSON.stringify(x)));
// 4. the notes a shape plays, and slips
assert.deepStrictEqual(E.shapeNotes({ name: 'E7', frets: '020100' }), { notes: ['E', 'B', 'D', 'G#', 'B', 'E'], odd: [] });
assert.deepStrictEqual(E.shapeNotes({ name: 'G', frets: '320013' }).odd, ['C']); assert.deepStrictEqual(E.shapeNotes({ name: 'C/D', frets: 'x x 0 0 1 0' }).odd, []);
assert.deepStrictEqual(E.shapeNotes({ inst: 'guitar', tuning: 'D A D G B E', name: 'D', frets: '000232' }).notes, ['D', 'A', 'D', 'A', 'D', 'F#']);
// 5. files and notes
const notes = ['A/Song - A.md', 'A/Song (Live) - A.md', 'A/Song.md', 'B/Song - A.md'];
assert.deepStrictEqual(E.matchFiles(notes, ['A/Song - A.gp', 'A/Song - A (2).gp', 'A/Song - A.pdf', 'A/Song (Live) - A.gp5', 'A/Song (3).gp', 'A/Songs - A.gp', 'A/Song - A.txt', 'B/Song - A.mxl', 'C/Song - A.gp']),
  { 'A/Song - A.md': ['A/Song - A (2).gp', 'A/Song - A.gp', 'A/Song - A.pdf'], 'A/Song (Live) - A.md': ['A/Song (Live) - A.gp5'], 'A/Song.md': ['A/Song (3).gp'], 'B/Song - A.md': ['B/Song - A.mxl'] });
const b = x => Uint8Array.from(Buffer.from(x, 'latin1'));
[['x.pdf', '%PDF-1.7'], ['x.gp', 'PK\u0003\u0004'], ['x.gpx', 'BCFZ'], ['x.gp5', '\u0018FICHIER GUITAR PRO v5.10'], ['x.xml', '<?xml version="1.0"?>'], ['x.musicxml', '\u00ef\u00bb\u00bf<?xml']].forEach(f => assert(E.fileLooksRight(f[0], b(f[1])), f[0]));
[['x.pdf', 'PK'], ['x.gp', '%PDF'], ['x.gp5', 'PK'], ['x.xml', 'hello'], ['x.exe', 'MZ']].forEach(f => assert(!E.fileLooksRight(f[0], b(f[1])), f[0]));
console.log('MY CHORDS AND FILE TESTS PASSED');
