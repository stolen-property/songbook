const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
assert.strictEqual(E.vaultPath({ title: 'Slow Dancing In A Burning Room', artist: 'John Mayer' }), 'Guitar Chords/John Mayer/Slow Dancing In A Burning Room - John Mayer.md');
assert.strictEqual(E.vaultPath({ title: 'What Is This?', artist: 'AC/DC' }), 'Guitar Chords/ACDC/What Is This - ACDC.md');
assert.strictEqual(E.vaultPath({ title: '  ', artist: '' }), 'Guitar Chords/Unknown artist/Untitled.md');
assert.strictEqual(E.vaultPath({ title: 'Song #1 [live]...', artist: 'R.E.M.' }), 'Guitar Chords/R.E.M/Song 1 live - R.E.M.md');
console.log('VAULT PATH TESTS PASSED');
