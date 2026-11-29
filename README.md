# Songbook

A guitar songbook in one web page. Paste a chord sheet from anywhere and it is cleaned up and saved.
Then change the key for your voice, set a capo, and the chords, chord charts and scales follow.

## Layout

| Path | What it is |
| --- | --- |
| `src/songbook.html` | The whole page: styles, markup, the song engine and the app code |
| `src/chords.js` | Chord fingering library, loaded by the page as `window.CHORD_LIB` |
| `tools/build-chords.js` | Rebuilds the chord library from chords-db |
| `test/*.test.js` | Engine tests: cleaning, site clutter, header reading, charts and scales, vault paths, chord styles |
| `test/visual/*.js` | Playwright runs with a stand-in runtime: vault save, autoscroll, the two views |

Inside `src/songbook.html` the code between `/*ENGINE-START*/` and `/*ENGINE-END*/` is the engine.
It is plain JavaScript with no browser dependencies, which is why the tests can load it in Node.
Everything that touches storage sits behind `putSong`, `removeSong` and `putMy` in the app code.

## Running the tests

```
npm test
```

No install is needed for the tests. `npm install` is only needed to rebuild the chord library
or take screenshots.

## Where it runs today

The page is published as a Claude artifact. Songs are stored in the artifact's database, and the page
falls back to browser storage when that is not available.

When the page is open in the Claude desktop app on a computer that runs the Obsidian MCP server, it also
writes each song as a note to `Guitar Chords/<Artist>/<Title> - <Artist>.md` in the vault. A path the page
has not written before is created only if nothing is there, so an existing note is never replaced without asking.

On a song, the floating control at the bottom right starts and pauses autoscroll (Space does the same) and
sets its speed, which is remembered per song. The screen is kept awake while a song is open, where the
device allows it.

## Acoustic and Electric views

Each song has two saved setups. The key is shared, because it follows the singer. Capo, tuning, chord
style and notes are kept per guitar: acoustic at the top level of the song's `my` object, electric under `my.el`.

- Acoustic: `Simple chords` swaps each chord for the easiest version that still fits. Extras and bass notes
  are dropped, and a seventh that belongs to the key is added when it turns a barre chord into an open one.
  It never makes a chord harder (`test/modes.test.js` checks this across keys).
- Electric: starts with no capo, puts movable shapes first in the chord charts, and `Power chords`
  rewrites the sheet as root-and-fifth chords.

## Planned

- A self-hosted build that runs from a home server, works offline, and keeps songs as files
- PDF and photo import
