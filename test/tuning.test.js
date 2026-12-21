// Reading, typing, saving and showing a tuning, and the key that comes with it.
const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
const DROP_D = { tuning: 'custom', text: 'D A D G B E' };
// 1. one tuning, however it is typed
['D A D G B E', 'DADGBE', 'dadgbe', 'DADGBe', 'D-A-D-G-B-E', 'D, A, D, G, B, E', 'Drop D', 'drop d tuning', 'Drop-D', 'Drop D (D A D G B E)', 'DADGBE (Drop D)', 'D2 A2 D3 G3 B3 E4']
  .forEach(x => assert.deepStrictEqual(E.parseTuning(x), DROP_D, x));
assert.strictEqual(E.parseTuning('DADF#AD').text, 'D A D F# A D');
assert.strictEqual(E.parseTuning('D A D F♯ A D').text, 'D A D F# A D');
assert.strictEqual(E.parseTuning('DADGAD').text, 'D A D G A D');
// 2. the three the app already knew stay as they were
['E A D G B E', 'EADGBE', 'eadgbe', 'EADGBe', 'Standard'].forEach(x => assert.deepStrictEqual(E.parseTuning(x), { tuning: 'standard', text: '' }, x));
['Eb Ab Db Gb Bb Eb', 'EbAbDbGbBbEb', 'D# G# C# F# A# D#', 'half step down'].forEach(x => assert.deepStrictEqual(E.parseTuning(x), { tuning: 'half', text: '' }, x));
['D G C F A D', 'DGCFAD', 'D standard'].forEach(x => assert.deepStrictEqual(E.parseTuning(x), { tuning: 'whole', text: '' }, x));
// 3. anything that is not six notes is kept as typed
assert.deepStrictEqual(E.parseTuning('DADFGBE'), { tuning: 'custom', text: 'DADFGBE' });
assert.strictEqual(E.noteList('DADFGBE').length, 7);
assert.deepStrictEqual(E.parseTuning('Nashville'), { tuning: 'custom', text: 'Nashville' });
assert.strictEqual(E.tuningNotes('Nashville'), null); assert.strictEqual(E.noteList('Nashville'), null);
assert.deepStrictEqual(E.parseTuning('custom tuning'), { tuning: 'custom', text: '' });
// 4. every named tuning reads back as itself and shows its name
E.NAMED_TUNINGS.forEach(n => {
  assert.deepStrictEqual(E.parseTuning(n[0]), { tuning: 'custom', text: n[1] }, n[0]);
  assert.strictEqual(E.tuningTitle('custom', n[1]), n[0] + ' (' + n[1] + ')');
  assert.strictEqual(E.parseTuning(E.tuningTitle('custom', n[1])).text, n[1]);
});
assert.strictEqual(E.tuningTitle('custom', 'D A D F A D'), 'D A D F A D');
assert.strictEqual(E.tuningTitle('half', ''), 'half step down');
// 5. a pasted header: tuning, sounding key and capo run together. The chords are in D, the song sounds in F.
const body = ['[Intro]', 'Dsus2        Asus2        Dsus2', '    words words words', '', '[Verse 1]', 'Dsus2               G', 'words words words', '       Asus2     Dsus2', 'words words'];
let c = E.clean(['Some Song Chords by Somebody', 'Transpose', 'Tuning: D A D G B EKey: FCapo: 3rd fret'].concat(body).join('\n'));
assert.strictEqual(c.meta.key, 'D'); assert.strictEqual(c.meta.headerKey, 'F'); assert.strictEqual(c.meta.capo, 3); assert.strictEqual(c.meta.tuningText, 'D A D G B E');
assert(c.fixes.some(f => /are in D$/.test(f.text)), 'says which key the chords are in');
// no extra line when the header key is the chord key
c = E.clean(['Some Song Chords by Somebody', 'Key: D'].concat(body).join('\n'));
assert(!c.fixes.some(f => /chord names on this sheet/.test(f.text)));
// 6. other ways a key is written above a song
['Original Key: F', 'Original key F', 'Song key: F', 'Key of F', 'Key F', 'Key = F', 'Key - F'].forEach(k => {
  const got = E.clean(['Some Song Chords by Somebody', k, 'Capo: 3rd fret'].concat(body).join('\n'));
  assert.strictEqual(got.meta.headerKey, 'F', k); assert.strictEqual(got.meta.key, 'D', k);
});
assert.strictEqual(E.clean(['Some Song Chords by Somebody', 'Key of Bbm'].concat(body).join('\n')).meta.headerKey, 'Bbm');
c = E.clean(['Key to my heart', 'Key and a door'].concat(body).join('\n'));
assert.strictEqual(c.meta.headerKey, '', 'a title or lyric that starts with Key is not a key');
// 7. through a note and back
const song = { title: 'Some Song', artist: 'Somebody', key: 'D', capo: 3, tuning: 'custom', tuningText: 'D A D G B E', body: body.join('\n'), shapes: [], pasteShift: 0 };
const md = E.toMarkdown(song);
assert(md.includes('\ntuning: D A D G B E\n'), md);
assert.strictEqual(E.songFromNote(md, 'x.md').tuningText, 'D A D G B E');
assert.strictEqual(E.songFromNote(E.toMarkdown(Object.assign({}, song, { tuningText: 'DADFGBE' })), 'x.md').tuningText, 'DADFGBE');
// 8. scales land on the real strings: open low string is D in drop D, E in standard
const open = t => E.neckNotes(2, [0, 2, 4, 7, 9], 0, t).filter(n => n.string === 0).map(n => n.pc);
assert.deepStrictEqual(open('D A D G B E'), [2]); assert.deepStrictEqual(open(''), [4]);
assert.deepStrictEqual(E.neckNotes(2, [0, 4, 7], 12, 'Nashville'), E.neckNotes(2, [0, 4, 7], 12));
console.log('TUNING TESTS PASSED');
