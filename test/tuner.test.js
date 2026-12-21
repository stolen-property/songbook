// The tuner: finding the pitch in a stretch of sound, the strings to tune to, and the words it uses.
const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
const cents = (a, b) => 1200 * Math.log2(a / b);
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
// A stretch of sound: partials with these strengths, each ringing down at its own rate, plus hiss.
function sound(freq, rate, parts, opt) {
  const o = opt || {}, n = o.n || 4096, buf = new Float32Array(n), ph = parts.map(() => rnd() * 6.28);
  for (let i = 0; i < n; i++) {
    let v = 0;
    parts.forEach((a, k) => { v += a * Math.exp(-(o.decay || 0) * (k + 1) * i / rate) * Math.sin(2 * Math.PI * freq * (k + 1) * (1 + (o.stiff || 0) * k * k) * i / rate + ph[k]); });
    buf[i] = (o.level || 0.2) * v + (o.hiss || 0) * rnd();
  }
  return buf;
}
const STRINGS = { E2: 82.41, A2: 110, D3: 146.83, G3: 196, B3: 246.94, E4: 329.63, D2: 73.42, C2: 65.41, 'uke C4': 261.63, 'uke A4': 440 };
// 1. a plain tone is found to within a cent or so, a little off the note as well as on it, at both common rates
let worst = 0;
[44100, 48000].forEach(rate => Object.keys(STRINGS).forEach(k => [-35, -6, 0, 6, 35].forEach(off => {
  const f = STRINGS[k] * Math.pow(2, off / 1200), p = E.detectPitch(sound(f, rate, [1]), rate);
  assert(p, k + ' heard'); worst = Math.max(worst, Math.abs(cents(p.freq, f)));
  assert(Math.abs(cents(p.freq, f)) < 1.5, k + ' ' + off + ' at ' + rate + ': ' + cents(p.freq, f).toFixed(2));
})));
// 2. a plucked string: strong overtones, a weak lowest partial, ringing down, with hiss. The note is the string, not its octave.
const PLUCKS = [[1, 0.8, 0.6, 0.4, 0.3, 0.2], [0.15, 1, 0.7, 0.5, 0.3, 0.2, 0.1], [0.05, 0.6, 1, 0.5, 0.4, 0.3], [0.5, 0.2, 0.9, 0.1, 0.4]];
[44100, 48000].forEach(rate => Object.keys(STRINGS).forEach(k => PLUCKS.forEach((parts, i) => {
  const f = STRINGS[k], p = E.detectPitch(sound(f, rate, parts, { decay: 0.8, hiss: 0.02, stiff: 0.00004 }), rate);
  assert(p, k + ' pluck ' + i + ' heard');
  assert(Math.abs(cents(p.freq, f)) < 6, k + ' pluck ' + i + ' at ' + rate + ' read as ' + p.freq.toFixed(2) + ' Hz');
})));
// 3. a quiet string still reads; silence, hiss and a click do not
assert(Math.abs(cents(E.detectPitch(sound(110, 48000, PLUCKS[1], { level: 0.01 }), 48000).freq, 110)) < 3);
assert.strictEqual(E.detectPitch(new Float32Array(4096), 48000), null);
assert.strictEqual(E.detectPitch(sound(110, 48000, [0], { hiss: 0.3 }), 48000), null);
const clickBuf = new Float32Array(4096); clickBuf[2000] = 1; clickBuf[2001] = -0.8;
assert.strictEqual(E.detectPitch(clickBuf, 48000), null);
assert.strictEqual(E.detectPitch(new Float32Array(0), 48000), null);
// 4. the strings to tune to
const names = s => s.map(x => x.name + ':' + x.number + ':' + x.freq.toFixed(1)).join(' ');
assert.strictEqual(names(E.tunerStrings('guitar', 'standard', '', 0)), 'E:6:82.4 A:5:110.0 D:4:146.8 G:3:196.0 B:2:246.9 E:1:329.6');
assert.strictEqual(names(E.tunerStrings('guitar', 'half', '', 1)), 'Eb:6:77.8 Ab:5:103.8 Db:4:138.6 Gb:3:185.0 Bb:2:233.1 Eb:1:311.1');
assert.strictEqual(names(E.tunerStrings('guitar', 'standard', '', 2)), 'D:6:73.4 G:5:98.0 C:4:130.8 F:3:174.6 A:2:220.0 D:1:293.7');
assert.strictEqual(names(E.tunerStrings('guitar', 'custom', 'D A D G B E', 0)), 'D:6:73.4 A:5:110.0 D:4:146.8 G:3:196.0 B:2:246.9 E:1:329.6');
assert.strictEqual(names(E.tunerStrings('guitar', 'custom', 'D A D G A D', 0)), 'D:6:73.4 A:5:110.0 D:4:146.8 G:3:196.0 A:2:220.0 D:1:293.7');
assert.strictEqual(names(E.tunerStrings('guitar', 'custom', 'D G D G B D', 0)), 'D:6:73.4 G:5:98.0 D:4:146.8 G:3:196.0 B:2:246.9 D:1:293.7');
assert.strictEqual(names(E.tunerStrings('guitar', 'custom', 'DADFGBE', 0)), names(E.tunerStrings('guitar', 'standard', '', 0)), 'a tuning that is not six notes falls back to standard');
assert.strictEqual(names(E.tunerStrings('ukulele', 'custom', 'D A D G B E', 2)), 'G:4:392.0 C:3:261.6 E:2:329.6 A:1:440.0');
// 5. reading a pitch against the strings
const std = E.tunerStrings('guitar', 'standard', '', 0), dropD = E.tunerStrings('guitar', 'custom', 'D A D G B E', 0), dadgad = E.tunerStrings('guitar', 'custom', 'D A D G A D', 0);
let r = E.tunerRead(82.41, std); assert.strictEqual(r.string, 0); assert(r.inTune); assert.strictEqual(E.tunerWords(r), 'In tune.');
r = E.tunerRead(82.41 * Math.pow(2, -12 / 1200), std); assert.strictEqual(E.tunerWords(r), '12 cents flat. Tune up.');
r = E.tunerRead(110 * Math.pow(2, 31 / 1200), std); assert.strictEqual(r.string, 1); assert.strictEqual(E.tunerWords(r), '31 cents sharp. Tune down.');
// a guitar still in standard, heard against another tuning: each string goes to the right target
r = E.tunerRead(82.41, dropD); assert.strictEqual(r.string, 0); assert.strictEqual(E.tunerWords(r), 'About 2 frets sharp. Tune down.');
assert.deepStrictEqual(std.map(x => E.tunerRead(x.freq, dadgad).string), [0, 1, 2, 3, 4, 5]);
assert.deepStrictEqual(std.map(x => E.tunerRead(x.freq, E.tunerStrings('guitar', 'custom', 'D G D G B D', 0)).string), [0, 1, 2, 3, 4, 5]);
assert.deepStrictEqual(std.map(x => E.tunerRead(x.freq, E.tunerStrings('guitar', 'standard', '', 2)).string), [0, 1, 2, 3, 4, 5]);
// a chosen string is kept, and the nearest one is reported so a wrong string can be called out
r = E.tunerRead(110, std, 0); assert.strictEqual(r.string, 0); assert.strictEqual(r.near, 1); assert(Math.abs(r.nearCents) < 1); assert.strictEqual(E.tunerWords(r), 'About 5 frets sharp. Tune down.');
r = E.tunerRead(100, std, 9); assert.strictEqual(r.string, 1, 'a string that is not there is ignored');
assert.strictEqual(E.tunerWords({ cents: -70 }), 'About 1 fret flat. Tune up.');
console.log('TUNER TESTS PASSED, worst plain-tone error ' + worst.toFixed(2) + ' cents');
