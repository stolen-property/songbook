# Third-party material

`src/chords.js` holds guitar and ukulele chord fingerings trimmed from
[chords-db](https://github.com/tombatossals/chords-db) 0.5.1, MIT license.
The full license text is in the header of that file. `tools/build-chords.js`
regenerates the trimmed data and drops any fingering whose notes do not match its chord.

`src/pdf.min.js` and `src/pdf.worker.min.js` are [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174 by the
Mozilla Foundation, Apache License 2.0. The license notice is in the header of each file.

`src/fflate.min.js` is [fflate](https://github.com/101arrowz/fflate) 0.8.2 by Arjun Barrett, MIT license.
It reads and writes the zip file used for backups.

The two example songs in `src/examples.json` and `test/visual/seeds.json` use public-domain lyrics
(Amazing Grace, 1779; Wayfaring Stranger, traditional).
