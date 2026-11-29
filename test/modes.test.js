const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
const K = E.parseKey;
const simple = (list, key) => list.map(c => E.simplifyChord(c, K(key)));
// extras and bass notes go; a seventh from the key is added only when it makes the chord easier
assert.deepStrictEqual(simple(['C#m7', 'Aadd9', 'E', 'Badd11', 'F#m11'], 'C#m'), ['C#m7', 'A', 'E', 'B7', 'F#m7']);
assert.deepStrictEqual(simple(['C', 'F', 'G7', 'Am7', 'Dm', 'Em7', 'C/E', 'Gsus4', 'Fmaj7'], 'C'), ['C', 'Fmaj7', 'G', 'Am', 'Dm', 'Em', 'C', 'Gsus4', 'Fmaj7']);
assert.deepStrictEqual(simple(['Bm', 'G', 'D', 'A', 'F#m', 'Em9'], 'D'), ['Bm7', 'G', 'D', 'A', 'F#m7', 'Em']);
assert.deepStrictEqual(simple(['E', 'B', 'A', 'C#m', 'D'], 'E'), ['E', 'B7', 'A', 'C#m7', 'D']);          // B is V so B7 is safe; D is outside the key so it stays
assert.deepStrictEqual(simple(['F', 'Bb', 'C'], 'Bb'), ['F', 'Bb', 'C']);                                 // F is V here, F7 is no easier
assert.deepStrictEqual(simple(['Bm7b5', 'Edim', 'Caug', 'G7#5', 'Am(maj7)', 'A5', 'Dsus2', 'A7sus4'], 'C'), ['Bm7b5', 'Edim', 'Caug', 'G7#5', 'Am', 'A5', 'Dsus2', 'Asus4']);
// simplifying never makes a chord harder
['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab', 'B', 'F#'].forEach(key => ['', 'm', '7', 'm7', 'maj7', 'add9', 'm11', '6', '9'].forEach(q => {
  for (let i = 0; i < 12; i++) { const name = E.spell(i, K(key)) + q; assert(E.difficulty(E.simplifyChord(name, K(key))) <= E.difficulty(name) + 1e-9, name + ' in ' + key); }
}));
assert.deepStrictEqual(['A', 'C#m7', 'F#m/E', 'Esus4', 'Dadd9', 'Bdim', 'Gaug', 'A5'].map(E.powerChord), ['A5', 'C#5', 'F#5', 'E5', 'D5', 'Bdim', 'Gaug', 'A5']);
// the sheet with a chord map keeps its columns
const body = '[Verse]\nBm          G/B     A/C#\nwords under the chords here';
const flat = map => E.render(body, 0, K('D'), map)[0].lines.map(l => (l.kind === 'chords' ? l.parts.map(p => p.t).join('') : l.text)).join('\n');
assert.strictEqual(flat(n => E.simplifyChord(n, K('D'))), 'Bm7         G       A\nwords under the chords here');
assert.strictEqual(flat(E.powerChord), 'B5          G5      A5\nwords under the chords here');
assert.strictEqual(flat(null), 'Bm          G/B     A/C#\nwords under the chords here');
// easiest-ways ranking counts the simple versions, and lists each chord once
const song = { key: 'D', capo: 0, tuning: 'standard', shapes: [], body: '[V]\nD  Bm  G  A  A/C#  Bm' };
const plain = E.playOptions(song, 0).find(o => o.capo === 0 && o.tuneDown === 0), easy = E.playOptions(song, 0, true).find(o => o.capo === 0 && o.tuneDown === 0);
assert.deepStrictEqual(plain.names.map(n => n.name), ['D', 'Bm', 'G', 'A', 'A/C#']); assert.strictEqual(plain.barre, 1);
assert.deepStrictEqual(easy.names.map(n => n.name), ['D', 'Bm7', 'G', 'A']); assert.strictEqual(easy.barre, 0);
console.log('MODE TESTS PASSED');
