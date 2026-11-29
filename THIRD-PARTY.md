# Third-party material

`src/chords.js` holds guitar chord fingerings trimmed from
[chords-db](https://github.com/tombatossals/chords-db) 0.5.1, MIT license.
The full license text is in the header of that file. `tools/build-chords.js`
regenerates the trimmed data and drops any fingering whose notes do not match its chord.

`src/pdf.min.js` and `src/pdf.worker.min.js` are [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174 by the
Mozilla Foundation, Apache License 2.0. The license notice is in the header of each file.

The two example songs in `test/visual/seeds.json` use public-domain lyrics
(Amazing Grace, 1779; Wayfaring Stranger, traditional).
