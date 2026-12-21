const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
const junk = ['1,094,224 views36,657 saves36 comments', 'Speed', '0.2', 'Tr. 0', 'Official version created by professional UG guitarists'];
// as pasted: title line, the clutter, then the song
const a = E.clean(['Some Song Chords by Somebody', ...junk, '', '[Verse 1]', 'G        C      G', 'words go here today', '', '[Chorus]', 'D     G', 'more words'].join('\n'));
console.log(a.fixes.map(f => f.text));
console.log(a.body);
assert.strictEqual(a.body, '[Verse 1]\nG        C      G\nwords go here today\n\n[Chorus]\nD     G\nmore words');
assert.strictEqual(a.meta.title, 'Some Song'); assert.strictEqual(a.meta.artist, 'Somebody');
assert(a.fixes.some(f => f.text === 'Removed 5 lines of website clutter'));
// the already-saved shape: clutter first, no title line
const b = E.clean([...junk, '', '[Verse 1]', 'G   C', 'words'].join('\n'));
assert.strictEqual(b.body, '[Verse 1]\nG   C\nwords'); assert.strictEqual(b.meta.title, '');
// clutter at the bottom, and look-alike lyric lines inside the song are left alone
const c = E.clean(['[Verse 1]', 'G   C', 'Speed', 'G   D', '99', '', 'Autoscroll', 'Speed', '0.2', 'Tr. +2', 'Font', '-1', '+1'].join('\n'));
console.log(JSON.stringify(c.body));
assert.strictEqual(c.body, '[Verse 1]\nG   C\nSpeed\nG   D\n99');
// browser-title style line keeps its title
const d = E.clean('Wayfaring Stranger Chords by Traditional @ Ultimate-Guitar.Com\n\n[Verse]\nEm  Am\nwords');
assert.strictEqual(d.meta.title, 'Wayfaring Stranger'); assert.strictEqual(d.meta.artist, 'Traditional');
// Ultimate Guitar's toolbar buttons come along in the copy: Tempo and Transpose go, the song stays
const body = ['[Intro]', 'G5 G#5 G5 G#5', '', '[Verse 1]', 'D5', 'Hey (hey)'];
const e = E.clean(['Official Sad But True Chords by Metallica', '182,998 views25,826 saves72 comments', 'Tempo', 'Transpose', 'Tuning: D G C F A DKey: CCapo: No capo'].concat(body).join('\n'));
assert.strictEqual(e.body, body.join('\n')); assert.strictEqual(e.meta.bpm, null); assert.strictEqual(e.meta.tuning, 'whole');
assert(e.fixes.some(f => f.text === 'Removed 3 lines of website clutter'));
const toolbar = E.clean(['Some Song Chords by Somebody', 'Tempo', 'Backing track', 'Transpose', 'Metronome', 'Settings', 'Full screen'].concat(body).join('\n'));
assert.strictEqual(toolbar.body, body.join('\n'));
// a tempo that is written out is read, however it is written
[['Tempo', '87'], ['Tempo 87'], ['Tempo: 87'], ['Tempo = 87'], ['\u2669 = 87'], ['87 bpm'], ['Whole song 87 bpm']].forEach(lines => {
  const got = E.clean(['Some Song Chords by Somebody'].concat(lines, body).join('\n'));
  assert.strictEqual(got.meta.bpm, 87, lines.join(' / ')); assert.strictEqual(got.body, body.join('\n'), lines.join(' / '));
});
// inside the song, a lyric that is only "Tempo" is left alone
assert(E.clean(['[Verse]', 'G   C', 'Tempo', 'G   D', 'words'].join('\n')).body.includes('\nTempo\n'));
console.log('JUNK TESTS PASSED');
