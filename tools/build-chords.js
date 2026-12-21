// Builds src/chords.js (guitar and ukulele) from chords-db, dropping any fingering whose notes do not match the chord.
// Usage: node tools/build-chords.js <chords-db/lib folder> <chords.js to write>
const fs = require('fs');
const path = require('path');
const read = name => JSON.parse(fs.readFileSync(path.join(process.argv[2], name + '.json'), 'utf8'));
const IV = {
  major: [0, 4, 7], minor: [0, 3, 7], dim: [0, 3, 6], dim7: [0, 3, 6, 9], sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10],
  aug: [0, 4, 8], '6': [0, 4, 7, 9], '69': [0, 4, 7, 9, 2], '7': [0, 4, 7, 10], '7b5': [0, 4, 6, 10], aug7: [0, 4, 8, 10],
  '9': [0, 4, 7, 10, 2], '7b9': [0, 4, 7, 10, 1], '7#9': [0, 4, 7, 10, 3], '11': [0, 4, 7, 10, 2, 5], '13': [0, 4, 7, 10, 2, 9],
  maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 2], m6: [0, 3, 7, 9], m69: [0, 3, 7, 9, 2], m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10],
  m9: [0, 3, 7, 10, 2], m11: [0, 3, 7, 10, 2, 5], mmaj7: [0, 3, 7, 11], add9: [0, 4, 7, 2], madd9: [0, 3, 7, 2]
};
const NEED = { sus2: [2], sus4: [5], '7sus4': [5, 10], dim: [3, 6], dim7: [3, 6], aug: [4, 8], '6': [9], '69': [9], '7': [10], '7b5': [6, 10], aug7: [8, 10],
  '9': [10, 2], '7b9': [10, 1], '7#9': [10, 3], '11': [10, 5], '13': [10, 9], maj7: [11], maj9: [11, 2], m6: [3, 9], m69: [3, 9], m7: [3, 10], m7b5: [3, 6, 10],
  m9: [3, 10, 2], m11: [3, 10, 5], mmaj7: [3, 11], add9: [4, 2], madd9: [3, 2], major: [4], minor: [3] };
const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, Bb: 10, B: 11 };
function build(g, OPEN, isUke) {
  const out = {}; let kept = 0, dropped = 0;
  const keyed = isUke ? Object.keys(g.chords).map(k => [NOTE[k], g.chords[k]]) : g.keys.map((k, pc) => [pc, g.chords[k.replace('#', 'sharp')]]);
  keyed.sort((a, b) => a[0] - b[0]).forEach(([pc, list]) => {
    out[pc] = {};
    list.forEach(ch => {
      let suffix = ch.suffix, allowed, need, bass = null;
      const slash = /^(m?)\/(.+)$/.exec(suffix);
      if (slash) { const base = slash[1] ? 'minor' : 'major'; bass = NOTE[slash[2]]; allowed = IV[base].concat([(bass - pc + 12) % 12]); need = NEED[base]; suffix = (slash[1] ? 'm' : '') + '/' + bass; }
      else { allowed = IV[suffix]; need = NEED[suffix]; }
      if (!allowed || (isUke && slash)) return;   // suffixes the app does not map; a ukulele has no bass string
      const good = [];
      ch.positions.forEach(p => {
        const abs = p.frets.map(f => (f < 0 ? -1 : f === 0 ? 0 : f + p.baseFret - 1));
        const pitches = abs.map((f, i) => (f < 0 ? null : OPEN[i] + f)).filter(x => x != null);
        const pcs = new Set(pitches.map(x => ((x - pc) % 12 + 12) % 12));
        let ok = [...pcs].every(x => allowed.includes(x)) && need.every(x => pcs.has(x)) && pcs.size >= Math.min(3, allowed.length) && Math.max(...p.frets) <= 5;
        if (ok && bass != null) ok = (Math.min(...pitches) % 12) === bass;
        if (ok && bass == null && suffix !== 'dim7' && suffix !== 'aug' && !(isUke && allowed.length > 4)) ok = pcs.has(0);
        if (!ok) { dropped++; return; }
        if (good.length < 3) { good.push(p.frets.map(f => (f < 0 ? 'x' : f)).join('') + ':' + p.fingers.join('') + ':' + p.baseFret + ':' + (p.barres || []).join(',')); kept++; }
      });
      if (good.length) out[pc][suffix] = good;
    });
  });
  console.log(isUke ? 'ukulele' : 'guitar', 'positions kept', kept, 'dropped by the note check', dropped);
  return out;
}
const file = { source: 'chords-db 0.5.1 by tombatossals, MIT license', chords: build(read('guitar'), [40, 45, 50, 55, 59, 64], false), ukulele: build(read('ukulele'), [67, 60, 64, 69], true) };
const old = fs.readFileSync(process.argv[3], 'utf8'), head = old.slice(0, old.indexOf('window.CHORD_LIB'));   // the license header stays
fs.writeFileSync(process.argv[3], head + 'window.CHORD_LIB = ' + JSON.stringify(file) + ';\n');
console.log('bytes', fs.statSync(process.argv[3]).size);
