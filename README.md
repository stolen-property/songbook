# Songbook

A guitar songbook in one web page. Paste a chord sheet from anywhere and it is cleaned up and saved.
Then change the key for your voice, set a capo, and the chords, chord charts and scales follow.

## Layout

| Path | What it is |
| --- | --- |
| `src/songbook.html` | The whole page: styles, markup, the song engine and the app code |
| `src/chords.js` | Chord fingering library, loaded by the page as `window.CHORD_LIB` |
| `tools/build-chords.js` | Rebuilds the chord library from chords-db |
| `test/*.test.js` | Engine tests: cleaning, site clutter, header reading, charts and scales |
| `test/visual/screens.js` | Playwright screenshots at desktop and phone size |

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

## Planned

- Acoustic and electric views of the same song
- A self-hosted build that runs from a home server, works offline, and keeps songs as files
- PDF and photo import
