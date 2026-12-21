# Third-party material

`src/chords.js` holds guitar and ukulele chord fingerings trimmed from
[chords-db](https://github.com/tombatossals/chords-db) 0.5.1, MIT license.
The full license text is in the header of that file. `tools/build-chords.js`
regenerates the trimmed data and drops any fingering whose notes do not match its chord.

`src/pdf.min.js` and `src/pdf.worker.min.js` are [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174 by the
Mozilla Foundation, Apache License 2.0. The license notice is in the header of each file.

`src/alphatab.min.js` is [alphaTab](https://github.com/CoderLine/alphaTab) 1.9.0 by Daniel Kuschny and contributors, unmodified,
Mozilla Public License 2.0 (`licenses/alphaTab-MPL-2.0.txt`). Its source is at that address. The "alphaTab.net" credit it draws on
scores must not be removed, hidden or cropped: https://alphatab.net/docs/attribution

`src/bravura.woff2` is the Bravura music font by Steinberg Media Technologies, SIL Open Font License (`licenses/Bravura-OFL.txt`).
`src/sonivox.sf3` is the SONiVOX sound set, Copyright (c) 2004-2006 Sonic Network Inc., Apache License 2.0 (`licenses/sonivox-LICENSE.txt`).

`src/fflate.min.js` is [fflate](https://github.com/101arrowz/fflate) 0.8.2 by Arjun Barrett, MIT license.
It reads and writes the zip file used for backups.

The two example songs in `src/examples.json` and `test/visual/seeds.json` use public-domain lyrics
(Amazing Grace, 1779; Wayfaring Stranger, traditional).
