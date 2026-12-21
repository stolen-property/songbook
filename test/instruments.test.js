// Chords in any tuning, on ukulele and on piano. Every shape is checked note by note against a separate table.
const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
const win = {}; new Function('window', fs.readFileSync(__dirname + '/../src/chords.js', 'utf8'))(win);
const LIB = win.CHORD_LIB, mod = (n, m) => ((n % m) + m) % m;
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
// 1. what each chord is made of, written out by hand
const SPELL = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], dim: [0, 3, 6], dim7: [0, 3, 6, 9], aug: [0, 4, 8], '+': [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], sus: [0, 5, 7], '7sus4': [0, 5, 7, 10],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], '6/9': [0, 2, 4, 7, 9], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11], mmaj7: [0, 3, 7, 11], 'm(maj7)': [0, 3, 7, 11],
  9: [0, 2, 4, 7, 10], m9: [0, 2, 3, 7, 10], maj9: [0, 2, 4, 7, 11], 11: [0, 2, 4, 5, 7, 10], m11: [0, 2, 3, 5, 7, 10], 13: [0, 2, 4, 7, 9, 10], add9: [0, 2, 4, 7], add2: [0, 2, 4, 7], 2: [0, 2, 4, 7],
  madd9: [0, 2, 3, 7], add11: [0, 4, 5, 7], m7b5: [0, 3, 6, 10], 'm7(b5)': [0, 3, 6, 10], 'ø': [0, 3, 6, 10], '7b5': [0, 4, 6, 10], '7#5': [0, 4, 8, 10], aug7: [0, 4, 8, 10], '7+': [0, 4, 8, 10],
  '7b9': [0, 1, 4, 7, 10], '7#9': [0, 3, 4, 7, 10], 'maj7#11': [0, 4, 6, 7, 11], '9sus4': [0, 2, 5, 7, 10], 'sus2add11': [0, 2, 5, 7] };
Object.keys(SPELL).forEach(q => {
  const t = E.chordTones('C' + q);
  assert(t, 'reads C' + q);
  assert.deepStrictEqual([...new Set(t.tones.map(x => mod(x.iv, 12)))].sort((a, b) => a - b), SPELL[q], 'C' + q);
});
const spelled = n => { const t = E.chordTones(n); return t.tones.map(x => E.chordNoteName(t, x)).join(' '); };
assert.strictEqual(spelled('E7'), 'E G# B D'); assert.strictEqual(spelled('Bbm'), 'Bb Db F'); assert.strictEqual(spelled('F#m7b5'), 'F# A C E'); assert.strictEqual(spelled('D'), 'D F# A');
// 2. every shape, in many tunings, holds only the chord's notes, keeps the ones that name it, and fits a hand
const abs = p => p.frets.map(f => (f === 'x' || f === 0 ? f : f + p.baseFret - 1));
const need = q => SPELL[q].filter(iv => (q === '11' || q === '13' || q === 'm11') ? (iv === 10) : iv !== 0 && iv !== 7).concat(q === '5' ? [0, 7] : []);
let shapes = 0, empty = [];
function check(name, pc, q, bass, open, list, where) {
  list.forEach(p => {
    const a = abs(p), notes = a.map((f, i) => (f === 'x' ? null : open[i] + f)).filter(x => x != null), pcs = new Set(notes.map(n => mod(n - pc, 12)));
    const allowed = SPELL[q].concat(bass == null ? [] : [mod(bass - pc, 12)]);
    assert([...pcs].every(x => allowed.includes(x)), where + ' ' + name + ' ' + a + ' has a wrong note');
    if (p.cost != null) assert(need(q).every(x => pcs.has(x)), where + ' ' + name + ' ' + a + ' is missing a note');
    if (bass != null) assert.strictEqual(mod(Math.min(...notes), 12), bass, where + ' ' + name + ' ' + a + ' bass');
    const down = a.filter(f => f !== 'x' && f > 0);
    if (down.length) assert(Math.max(...down) - Math.min(...down) <= 4, where + ' ' + name + ' ' + a + ' reach');
    assert(p.frets.every(f => f === 'x' || f <= 5), where + ' ' + name + ' fits the chart');
    if (p.fingers) assert(new Set(p.fingers.filter(Boolean)).size <= 4 && p.fingers.length === open.length);
    shapes++;
  });
  if (!list.length) empty.push(where + ' ' + name);
}
const TUNINGS = E.NAMED_TUNINGS.map(x => x[1]).concat(['D A D F A D', 'C G D G B D', 'E A D G C F']);
TUNINGS.forEach(t => { const open = E.tuningMidi(t); assert(open.every((m, i) => Math.abs(m - E.STD_MIDI[i]) <= 6));
  const step = process.env.ALL_TUNINGS || t === 'D A D G B E' ? 1 : 5;   // ALL_TUNINGS=1 checks every root in every tuning
  Object.keys(SPELL).forEach(q => { for (let pc = 0; pc < 12; pc += step) check(NAMES[pc] + q, pc, q, null, open, E.guitarCharts(NAMES[pc] + q, LIB, t), t); }); });
Object.keys(SPELL).forEach(q => { for (let pc = 0; pc < 12; pc++) {
  check(NAMES[pc] + q, pc, q, null, E.STD_MIDI, E.guitarCharts(NAMES[pc] + q, LIB, null).filter(p => !p.sub), 'standard');
  check(NAMES[pc] + q, pc, q, null, E.UKE_MIDI, E.ukuleleCharts(NAMES[pc] + q, LIB).filter(p => !p.sub), 'ukulele');
} });
['', 'm'].forEach(q => { for (let pc = 0; pc < 12; pc++) for (const iv of [2, 4 - (q ? 1 : 0), 5, 7, 10]) { const b = mod(pc + iv, 12), n = NAMES[pc] + q + '/' + NAMES[b];
  check(n, pc, q, b, E.STD_MIDI, E.guitarCharts(n, LIB, null).filter(p => !p.sub), 'standard'); check(n, pc, q, b, E.tuningMidi('D A D G B E'), E.guitarCharts(n, LIB, 'D A D G B E'), 'drop D'); } });
console.log('shapes checked note by note:', shapes, ' chords with no shape:', empty.length, empty.slice(0, 12).join(', '));
assert(empty.length <= 2);
// 3. the first shape is the one people know
const first = (n, t) => abs(E.guitarCharts(n, LIB, t)[0]).join('');
const uke = n => abs(E.ukuleleCharts(n, LIB)[0]).join('');
assert.deepStrictEqual(['D', 'A', 'Em', 'Dsus2', 'Asus2', 'D5', 'E5', 'C', 'Bm', 'G'].map(n => first(n, 'D A D G B E')), ['000232', 'x02220', '222000', '000230', 'x02200', '000xxx', '222xxx', 'x32010', 'x24432', '520003']);
assert.deepStrictEqual(['G', 'C', 'A', 'D5'].map(n => first(n, 'D G D G B D')), ['x00000', 'x55555', 'x22222', '020xxx']);
assert.deepStrictEqual(['C', 'G', 'F', 'Am', 'D', 'A', 'Em', 'G7', 'C7', 'Bm'].map(uke), ['0003', '0232', '2010', '2000', '2220', '2100', '0432', '0212', '0001', '4222']);
assert.strictEqual(first('C', null), 'x32010'); assert.strictEqual(first('Em7/D', null), 'xx0000'); assert.strictEqual(E.ukuleleCharts('C/G', LIB)[0].sub, 'without the G bass');
// worked-out shapes agree with the book for the open chords
const book = { C: 'x32010', G: '320003', D: 'xx0232', A: 'x02220', E: '022100', Am: 'x02210', Em: '022000', Dm: 'xx0231', F: '133211', B7: 'x21202', G7: '320001', C7: 'x32310', D7: 'xx0212', A7: 'x02020', E7: '020100', Dsus4: 'xx0233', Asus2: 'x02200', Am7: 'x02010', Em7: '020000', Cmaj7: 'x32000' };
Object.keys(book).forEach(n => assert.strictEqual(abs(E.fingerings(n, E.STD_MIDI)[0]).join(''), book[n], n));
assert.deepStrictEqual(E.guitarCharts('G', LIB, 'DADFGBE'), []);
// 4. piano
for (const q of Object.keys(SPELL)) for (let pc = 0; pc < 12; pc++) E.pianoChord(NAMES[pc] + q).forEach(v => {
  assert.deepStrictEqual([...new Set(v.keys.map(k => mod(k.at - pc, 12)))].sort((a, b) => a - b), SPELL[q], NAMES[pc] + q + ' ' + v.sub);
  assert(v.keys.every((k, i) => k.at >= 0 && k.at < 24 && (!i || k.at > v.keys[i - 1].at)), NAMES[pc] + q + ' stays on the keyboard');
});
const keys = n => E.pianoChord(n).map(v => v.keys.map(k => k.name).join(' '));
assert.deepStrictEqual(keys('D'), ['D F# A', 'F# A D', 'A D F#']); assert.deepStrictEqual(keys('G/B'), ['B D G']); assert.deepStrictEqual(keys('C/D'), ['D E G C']);
assert.deepStrictEqual(E.pianoScale(0, [0, 2, 4, 5, 7, 9, 11]).map(k => k.at), [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23]);
assert.strictEqual(E.pianoChord('Hm'), null);
assert.deepStrictEqual(['G7', 'Am7', 'C/E', 'Dsus4', 'F#m7b5', 'Bbmaj7', 'Gadd9', 'E5', 'Caug'].map(E.plainChord), ['G', 'Am', 'C', 'Dsus4', 'F#dim', 'Bb', 'G', 'E5', 'Caug']);
// 5. scales on four strings
const box = E.neckNotes(0, [0, 2, 4, 7, 9], 3, E.UKE_MIDI);
assert.deepStrictEqual([0, 1, 2, 3].map(s => box.filter(x => x.string === s).map(x => x.fret).join()), ['0,2', '0,2', '0,3', '0,3']);
// 6. garbled text
const fix = x => E.repairText(x).text;
assert.strictEqual(fix('I ne\u00e2\u0080\u0099er'), 'I ne\u2019er'); assert.strictEqual(fix('you\u00e2\u20ac\u2122ll'), 'you\u2019ll'); assert.strictEqual(fix('caf\u00c3\u00a9'), 'caf\u00e9');
['déjà vu', 'château', 'señor', 'Â', 'â la carte', '“plain” — text…', 'Ça va'].forEach(x => assert.strictEqual(fix(x), x, x));
const c = E.clean('[Verse]\nG       D\nI ne\u00e2\u0080\u0099er will');
assert(c.body.endsWith('ne\u2019er will')); assert(c.fixes.some(f => f.text === 'Repaired 1 garbled character'));
console.log('INSTRUMENT TESTS PASSED');
