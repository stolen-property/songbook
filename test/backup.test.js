// Backups: the library as a folder of notes plus one settings file, and reading it back.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'songbook.html'), 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();

const song = (over) => Object.assign({ title: 'Shenandoah', artist: 'Traditional', key: 'D', capo: 2, tuning: 'standard', tuningText: '', bpm: 72, pasteShift: 0,
  body: '[Verse 1]\nD                  G         D\nOh Shenandoah, I long to hear you', shapes: [], rev: 3, createdAt: 1000, updatedAt: 2000,
  my: { shift: -2, capo: 0, tuneDown: 0, notes: 'slow' }, fav: true, myAt: 2500 }, over || {});

// ---- what goes into a backup ----
let files = E.backupOf([['a', song()], ['eg', song({ title: 'Amazing Grace', artist: 'John Newton', example: true })]], 9000);
assert.deepStrictEqual(files.map(f => f.path), ['Guitar Chords/Traditional/Shenandoah - Traditional.md', 'songbook-settings.json'], 'examples are left out, settings come last');
const settings = JSON.parse(files[1].text);
assert.strictEqual(settings.app, 'songbook'); assert.strictEqual(settings.version, 1); assert.strictEqual(settings.exportedAt, 9000);
assert.deepStrictEqual(settings.songs['Guitar Chords/Traditional/Shenandoah - Traditional.md'], { my: { shift: -2, capo: 0, tuneDown: 0, notes: 'slow' }, fav: true, createdAt: 1000, updatedAt: 2000, myAt: 2500 });
assert(/^---\ntitle: Shenandoah\n/.test(files[0].text) && files[0].text.indexOf('```chords') > 0, 'each song is an ordinary note');

// two songs that would land on the same file name both survive
files = E.backupOf([['a', song()], ['b', song({ body: '[Verse 1]\nG\nAnother arrangement' })], ['c', song({ title: 'SHENANDOAH' })]], 1);
assert.deepStrictEqual(files.map(f => f.path), ['Guitar Chords/Traditional/Shenandoah - Traditional.md', 'Guitar Chords/Traditional/Shenandoah - Traditional (2).md',
  'Guitar Chords/Traditional/SHENANDOAH - Traditional (3).md', 'songbook-settings.json']);
assert.strictEqual(new Set(files.map(f => f.path.toLowerCase())).size, files.length, 'no two files share a name, whatever the letter case');

// ---- round trip: nothing a player set is lost ----
files = E.backupOf([['a', song()]], 9000);
let back = E.restoreOf(files);
assert.strictEqual(back.length, 1);
const got = back[0];
['title', 'artist', 'key', 'capo', 'tuning', 'bpm', 'pasteShift'].forEach(k => assert.strictEqual(got.song[k], song()[k], k));
assert.strictEqual(E.toMarkdown(Object.assign({}, song(), got.song)), E.toMarkdown(song()), 'the note reads back to the same note');
assert.deepStrictEqual(got.my, song().my); assert.strictEqual(got.fav, true); assert.strictEqual(got.updatedAt, 2000); assert.strictEqual(got.myAt, 2500);

// ---- a backup that was unpacked and zipped again, with a folder added on top or the top folder removed ----
back = E.restoreOf(files.map(f => ({ path: 'songbook-backup-2026-11-30/' + f.path, text: f.text })));
assert.strictEqual(back.length, 1); assert.deepStrictEqual(back[0].my, song().my, 'settings still found under an extra top folder');
back = E.restoreOf(files.map(f => ({ path: f.path.replace(/^Guitar Chords\//, ''), text: f.text })));
assert.strictEqual(back.length, 1); assert.deepStrictEqual(back[0].my, song().my, 'settings still found with the top folder gone');
back = E.restoreOf(files.map(f => ({ path: f.path.replace(/\//g, '\\'), text: f.text })));
assert.strictEqual(back.length, 1); assert.deepStrictEqual(back[0].my, song().my, 'Windows-style paths are understood');

// ---- loose notes with no settings file, and files that are not songs ----
back = E.restoreOf([
  { path: 'Guitar Chords/Traditional/Shenandoah - Traditional.md', text: files[0].text },
  { path: 'Pete Seeger/Untitled tune.md', text: '```\nG      C\nla la la\n```\n' },
  { path: '__MACOSX/Guitar Chords/._Shenandoah - Traditional.md', text: 'junk' },
  { path: 'Guitar Chords/.hidden.md', text: 'junk' }, { path: '_draft.md', text: 'G C\nla' }, { path: 'empty.md', text: '' },
  { path: 'photo.json', text: '{}' }, { path: 'songbook-settings.json', text: 'not json' }
]);
assert.deepStrictEqual(back.map(x => x.song.title + '|' + x.song.artist), ['Shenandoah|Traditional', 'Untitled tune|Pete Seeger'], 'folder stands in for a missing artist; junk is skipped');
assert.strictEqual(back[0].my, null); assert.strictEqual(back[0].fav, false); assert.strictEqual(back[0].updatedAt, null);
assert.strictEqual(E.restoreOf([{ path: 'Guitar Chords/Song.md', text: '```\nG C\nla\n```\n' }])[0].song.artist, '', 'the top folder is not taken for an artist');
assert.deepStrictEqual(E.restoreOf([]), []);

console.log('BACKUP TESTS PASSED');
