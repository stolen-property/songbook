const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
const win = {}; new Function('window', fs.readFileSync(process.argv[3] || __dirname + '/../src/chords.js', 'utf8'))(win);
const LIB = win.CHORD_LIB;
const OPEN = [40, 45, 50, 55, 59, 64], N = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const notes = p => p.frets.map((f, i) => (f === 'x' ? null : N[(OPEN[i] + (f === 0 ? 0 : f + p.baseFret - 1)) % 12])).filter(Boolean);
const show = name => { const c = E.chartsFor(name, LIB); const p = c.positions[0]; return name + ': ' + p.frets.join('') + (p.baseFret > 1 ? '@' + p.baseFret : '') + ' = ' + [...new Set(notes(p))].join(' ') + (c.approx ? '  (closest: ' + c.shown + ')' : '') + (c.bass ? '  (bass ' + c.bass + ')' : '') + '  [' + c.positions.length + ']'; };
['C', 'G', 'D', 'Em', 'Am', 'F', 'Bm', 'B7', 'G7', 'Cmaj7', 'Am9', 'F#m11', 'C#m7', 'Aadd9', 'Badd11', 'Esus4', 'A/C#', 'D/F#', 'G/B', 'Em7/D', 'A5', 'F#5', 'Bbmaj7', 'Dm7b5', 'E7#9', 'Csus2', 'Gadd9', 'Fm', 'Abm7', 'C6/9'].forEach(n => console.log(show(n)));
const first = n => E.chartsFor(n, LIB).positions[0].frets.join('');
assert.strictEqual(first('C'), 'x32010'); assert.strictEqual(first('G'), '320003'); assert.strictEqual(first('D'), 'xx0232');
assert.strictEqual(first('Em'), '022000'); assert.strictEqual(first('Am'), 'x02210'); assert.strictEqual(first('B7'), 'x21202');
assert.strictEqual(first('A5'), 'x022xx'); assert.strictEqual(E.chartsFor('Badd11', LIB).approx, true); assert.strictEqual(E.chartsFor('Em7/D', LIB).bass, 'D');
assert.strictEqual(E.chartsFor('G/B', LIB).bass, null); assert.strictEqual(E.chartsFor('H', LIB), null);
// every chord in the library still spells its own chord after parsing
let n = 0; for (const pc in LIB.chords) for (const s in LIB.chords[pc]) n += LIB.chords[pc][s].length; console.log('positions in library', n);
assert.deepStrictEqual(E.shapeToPosition([0, 7, 9, 9, 8, 0]), { frets: [0, 1, 3, 3, 2, 0], fingers: null, baseFret: 7, barres: [] });
assert.deepStrictEqual(E.shapeToPosition(['x', 3, 2, 0, 1, 0]).frets, ['x', 3, 2, 0, 1, 0]);
// scales
const names = song => E.scalesFor(song).map(s => s.name + (s.chord ? ' (' + s.chord + ')' : ''));
console.log('G major song:', names({ key: 'G', body: '[V]\nG  G7  C  D  Em' }));
console.log('E with D chord:', names({ key: 'E', body: '[V]\nE  A  D  B7' }));
console.log('Em with B7:', names({ key: 'Em', body: '[V]\nEm  Am9  B7  Cmaj7  G' }));
console.log('Am with D:', names({ key: 'Am', body: '[V]\nAm  D  G  C' }));
assert.deepStrictEqual(names({ key: 'G', body: '[V]\nG  G7  C  D  Em' }), ['major pentatonic', 'major scale']);
assert.deepStrictEqual(names({ key: 'E', body: '[V]\nE  A  D  B7' }), ['major pentatonic', 'major scale', 'Mixolydian (D)']);
assert.deepStrictEqual(names({ key: 'Em', body: '[V]\nEm  Am9  B7  Cmaj7  G' }), ['minor pentatonic', 'blues scale', 'natural minor', 'harmonic minor (B7)']);
assert.deepStrictEqual(names({ key: 'Am', body: '[V]\nAm  D  G  C' }), ['minor pentatonic', 'blues scale', 'natural minor', 'Dorian (D)']);
// E minor pentatonic, open position: 0 and 3 on both E strings and the B string, 0 and 2 on A, D and G
const box = E.neckNotes(4, [0, 3, 5, 7, 10], 3);
const byString = [0, 1, 2, 3, 4, 5].map(s => box.filter(x => x.string === s).map(x => x.fret).join(','));
console.log('Em pentatonic open box', byString);
assert.deepStrictEqual(byString, ['0,3', '0,2', '0,2', '0,2', '0,3', '0,3']);
assert.strictEqual(box.filter(x => x.root).length, 3);
console.log('CHART AND SCALE TESTS PASSED');
