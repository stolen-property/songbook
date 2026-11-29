const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const src = html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0];
const E = new Function(src + '\nreturn Engine;')();
const MESSY = /const MESSY_EXAMPLE = `([\s\S]*?)`;/.exec(html)[1];

// 1. the messy paste
const c = E.clean(MESSY);
console.log('META', JSON.stringify(c.meta));
console.log('FIXES', c.fixes.map(f => f.text));
console.log('SHAPES', JSON.stringify(c.shapes));
console.log('--- BODY ---\n' + c.body + '\n--- END ---');
assert.strictEqual(c.meta.title, 'Wayfaring Stranger');
assert.strictEqual(c.meta.artist, 'Traditional');
assert.strictEqual(c.meta.key, 'Em');
assert.strictEqual(c.meta.bpm, 76);
assert.strictEqual(c.meta.tuning, 'standard');
assert.strictEqual(c.shapes.length, 5);
assert(!/Page \d/.test(c.body), 'page markers gone');
assert(!/bpm/.test(c.body), 'bpm line gone');
assert(c.body.startsWith('[Intro]\nEm   Am9   Em   B7\n\n[Verse 1]\nEm\n'), 'tight sections');
assert(c.body.includes('[Chorus]') && c.body.includes('[Outro]'), 'headings tidied');

// 2. transpose down 2 keeps columns
const key = E.parseKey('Em');
const down = E.render(c.body, -2, E.shiftKey(key, -2));
const flat = down.map(s => (s.name ? '[' + s.name + ']\n' : '') + s.lines.map(l => l.kind === 'chords' ? l.parts.map(p => p.t).join('') : l.text).join('\n')).join('\n\n');
console.log('--- DOWN 2 (Dm) ---\n' + flat + '\n--- END ---');
assert(flat.includes('Dm   Gm9   Dm   A7'));
assert(flat.includes('    Bbmaj7         F'));
const origLine = '        Am9        B7         Em', newLine = '        Gm9        A7         Dm';
assert(c.body.includes(origLine) && flat.includes(newLine), 'columns kept');

// 3. a sharp-key sheet with open-string voicings up the neck
const sheet = ['Test Song Chords by Nobody', 'Tuning: E A D G B E', 'Key: C#m', '', 'Intro / Verse 67 bpm', '',
 'E        0  2  2  1  0  0', 'C#m7     9 11 11  9  0  0', 'Aadd9    5  7  7  6  0  0', 'Badd11   7  9  9  8  0  0', 'F#m11    2  4  4  2  0  0', '', '[Intro]', '',
 'C#m7    Aadd9  E', 'C#m7    Aadd9  E', '', '[Chorus]', '', '            Badd11', 'la la la la', '        C#m7            F#m11', 'la la la la la la la'].join('\n');
const s = E.clean(sheet);
assert.strictEqual(s.meta.key, 'C#m');
const song = Object.assign({}, s.meta, { body: s.body, shapes: s.shapes });
const names = n => E.collectChords(s.body).list.map(x => E.transposeChord(x.name, n, E.shiftKey(E.parseKey('C#m'), n)));
console.log('C#m ->', -2, names(-2), '| -1', names(-1), '| +1', names(1), '| +3', names(3), '| -4', names(-4));
assert.deepStrictEqual(names(-2), ['Bm7', 'Gadd9', 'D', 'Aadd11', 'Em11']);
assert.deepStrictEqual(names(-1), ['Cm7', 'Abadd9', 'Eb', 'Bbadd11', 'Fm11']);
assert(E.hasSpecialVoicings(song.shapes));
const opts = E.playOptions(song, -2).slice(0, 6).map(o => ({ capo: o.capo, td: o.tuneDown, score: +o.score.toFixed(2), barre: o.barre, keeps: o.keeps, ch: o.names.map(x => x.name).join(' ') }));
console.log('OPTIONS for -2', opts);
assert.deepStrictEqual(E.originalShapesOption(song, -2), { capo: 0, tuneDown: 2, cost: 4 });
assert.deepStrictEqual(E.originalShapesOption(song, 2), { capo: 2, tuneDown: 0, cost: 2 });
console.log('VOICINGS -2', JSON.stringify(E.voicings(song.shapes, -2, E.parseKey('Bm'))));
console.log('VOICINGS movable +2', JSON.stringify(E.voicings([{ name: 'F', frets: [1, 3, 3, 2, 1, 1] }, { name: 'Bm', frets: ['x', 2, 4, 4, 3, 2] }], 2, E.parseKey('G'))));

// 4. markdown round trip
const full = Object.assign({ title: s.meta.title, artist: s.meta.artist }, song);
const md = E.toMarkdown(full);
console.log('--- MD HEAD ---\n' + md.split('\n').slice(0, 18).join('\n'));
const back = E.clean(md);
assert.strictEqual(back.body, s.body, 'round trip body');
assert.deepStrictEqual(back.shapes, s.shapes, 'round trip shapes');
assert.strictEqual(back.meta.title, 'Test Song'); assert.strictEqual(back.meta.key, 'C#m'); assert.strictEqual(back.meta.bpm, 67);
assert.strictEqual(E.clean(E.toPlain(full)).body, s.body, 'plain round trip');

// 5. inline chords, bare headings, capo sheet whose header gives the sounding key
const inl = E.clean('{title: Inline Test}\n{artist: Me}\nVerse 1:\n[G]Hello there [D/F#]my old [Em7]friend\nChorus: G D Em C\n');
console.log('INLINE', JSON.stringify(inl.meta.title), '\n' + inl.body);
assert(inl.body.includes('[Verse 1]\nG           D/F#   Em7\nHello there my old friend'));
assert(inl.body.includes('[Chorus]\nG D Em C'));
const cap = E.clean('Capo Song Chords by X\nCapo: 2nd fret\nKey: A\n\n[Verse]\nG       C     D      G\nwords and more words\nEm    C    D    G\n');
console.log('CAPO', JSON.stringify(cap.meta));
assert.strictEqual(cap.meta.capo, 2); assert.strictEqual(cap.meta.key, 'G');
const capSong = Object.assign({}, cap.meta, { body: cap.body, shapes: [] });
assert.strictEqual(E.keyName(E.shiftKey(E.parseKey(capSong.key), E.sourceOffset(capSong))), 'A');
assert.deepStrictEqual(E.defaultMy(capSong), { shift: 0, capo: 2, tuneDown: 0 });

// 6. odds and ends
assert.strictEqual(E.classify('Am I the only one'), 'text');
assert.strictEqual(E.classify('| G | D/F# | Em7 | Cadd9 |  x2'), 'chords');
assert.strictEqual(E.classify('G  D  (let ring)'), 'chords');
assert.strictEqual(E.classify('e|---0---2---3---|'), 'tab');
assert.strictEqual(E.transposeChord('F#m7b5/A', 1, E.parseKey('Ab')), 'Gm7b5/Bb');
assert.strictEqual(E.transposeChord('C6/9', 2, E.parseKey('D')), 'D6/9');
assert.strictEqual(E.keyName(E.parseKey('f# minor')), 'F#m');
assert.strictEqual(E.parseKey('Em7'), null);
assert.strictEqual(E.clean('Tuning: Eb Ab Db Gb Bb Eb\n[Verse]\nE A B\n').meta.tuning, 'half');
assert.strictEqual(E.clean('Tuning: D A D G A D\n[Verse]\nD G A\n').meta.tuning, 'custom');
assert.strictEqual(E.slug("Don't Stop Believin' Journey"), 'don-t-stop-believin-journey');
console.log('ALL PASSED');

// seeds
const grace = `Amazing Grace Chords by John Newton
Key: G
Tempo: 80 bpm

[Verse 1]
G              G7       C         G
Amazing grace, how sweet the sound
                    Em       D
That saved a wretch like me
G             G7         C       G
I once was lost, but now am found
    Em        D       G
Was blind but now I see

[Verse 2]
G                 G7        C           G
'Twas grace that taught my heart to fear
                   Em       D
And grace my fears relieved
G             G7        C           G
How precious did that grace appear
    Em     D       G
The hour I first believed

[Verse 3]
G                G7       C          G
Through many dangers, toils and snares
               Em   D
I have already come
G                 G7          C         G
'Tis grace hath brought me safe thus far
    Em         D       G
And grace will lead me home
`;
function doc(text) {
  const k = E.clean(text), now = Date.now();
  const d = { title: k.meta.title, artist: k.meta.artist, key: k.meta.key, capo: k.meta.capo, tuning: k.meta.tuning, tuningText: k.meta.tuningText,
    bpm: k.meta.bpm, body: k.body, shapes: k.shapes, example: true, rev: 1, createdAt: now, updatedAt: now };
  d.my = E.defaultMy(d);
  return d;
}
const seeds = { 'amazing-grace-john-newton': doc(grace), 'wayfaring-stranger-traditional': doc(MESSY) };
console.log('GRACE', JSON.stringify(E.clean(grace).meta), E.clean(grace).fixes.map(f => f.text));
if (process.argv.includes('--write-seeds')) fs.writeFileSync(__dirname + '/visual/seeds.json', JSON.stringify(seeds, null, 1));
