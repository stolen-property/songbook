# Songbook

A guitar songbook in one web page. Paste a chord sheet from anywhere and it is cleaned up and saved.
Then change the key for your voice, set a capo, and the chords, chord charts and scales follow.

## Layout

| Path | What it is |
| --- | --- |
| `src/songbook.html` | The whole page: styles, markup, the song engine and the app code |
| `src/chords.js` | Chord fingering library, loaded by the page as `window.CHORD_LIB` |
| `src/pdf.min.js`, `src/pdf.worker.min.js` | pdf.js 3.11.174, loaded only when a PDF is opened |
| `server/server.js` | Self-hosted server: page, notes API, play settings |
| `Dockerfile`, `docker-compose.yml`, `unraid/` | Container build and the Unraid template |
| `server/shell.js` | Wraps the page as a whole document, for the server and the static site |
| `tools/build-site.js` | Builds the standalone site into `dist/` |
| `.github/workflows/pages.yml` | Tests, builds and publishes the site to GitHub Pages |
| `tools/build-chords.js` | Rebuilds the chord library from chords-db |
| `test/*.test.js` | Engine tests: cleaning, site clutter, header reading, charts and scales, vault paths, chord styles, wrapping and PDF layout |
| `test/visual/*.js` | Playwright runs: the Claude-hosted page with a stand-in runtime, the server, and the standalone site end to end |

Inside `src/songbook.html` the code between `/*ENGINE-START*/` and `/*ENGINE-END*/` is the engine.
It is plain JavaScript with no browser dependencies, which is why the tests can load it in Node.
Everything that touches storage sits behind `putSong`, `removeSong` and `putMy` in the app code.
Behind them are four stores: the artifact's database, the server's API, the device's own database, and plain
browser storage as the last resort.

## Running the tests

```
npm test
```

No install is needed for the tests. `npm install` is only needed to rebuild the chord library
or take screenshots.

## Three ways it runs

| | Where songs live | For |
|---|---|---|
| Standalone site | On each person's own device, with Back up and Restore | Friends and family. See [docs/standalone.md](docs/standalone.md) and the guide for them, [docs/family.md](docs/family.md) |
| Self-hosted server | Notes in an Obsidian vault | A household, on its own network. See [docs/unraid.md](docs/unraid.md) |
| Claude artifact | The page's database on claude.ai | Use inside Claude |

All three are the same page. The build puts one line in front of it to say where it is running.

## Standalone site

`node tools/build-site.js` writes `dist/`: the page, its libraries, a service worker and the icons. There is no
server. Songs are kept in the browser's database on the device, the whole thing works offline once opened, and
a backup is a zip of ordinary notes. Pushing to `main` tests, builds and publishes it to GitHub Pages.

## Self-hosted on Unraid

`server/server.js` is a small Node server with no dependencies. It serves the page and keeps every song as a
Markdown note in a folder, normally the `Guitar Chords` folder of an Obsidian vault, so the vault is the
library and there is no database. Play settings live in `state.json` in its config folder. The page detects the
server through `window.SONGBOOK_API` and uses its API instead of the artifact database. A service worker keeps
an offline copy when the page is served over HTTPS.

A wrong folder mapping or owner is reported on the page, in the server log and by `/api/health`, which the
container's health check reads. Notes are written whole or not at all, and a deleted song is moved to the
config folder, never erased.

Run it locally with `SONGS_DIR=./notes CONFIG_DIR=./config npm start`. Deployment steps are in
[docs/unraid.md](docs/unraid.md).

## Where it also runs

The page is published as a Claude artifact. Songs are stored in the artifact's database, and the page
falls back to browser storage when that is not available.

When the page is open in the Claude desktop app on a computer that runs the Obsidian MCP server, it also
writes each song as a note to `Guitar Chords/<Artist>/<Title> - <Artist>.md` in the vault. A path the page
has not written before is created only if nothing is there, so an existing note is never replaced without asking.

On a song, the floating control at the bottom right starts and pauses autoscroll (Space does the same) and
sets its speed, which is remembered per song. The screen is kept awake while a song is open, where the
device allows it.

## Acoustic, Electric, Ukulele and Piano views

Each song has a saved setup per instrument. The key is shared, because it follows the singer. Capo, tuning, chord
style and notes are kept apart: acoustic at the top level of the song's `my` object, electric under `my.el`,
ukulele under `my.uk` and piano under `my.pn`.

- Acoustic: `Simple chords` swaps each chord for the easiest version that still fits. Extras and bass notes
  are dropped, and a seventh that belongs to the key is added when it turns a barre chord into an open one.
  It never makes a chord harder (`test/modes.test.js` checks this across keys).
- Electric: starts with no capo, puts movable shapes first in the chord charts, and `Power chords`
  rewrites the sheet as root-and-fifth chords.
- Ukulele and Piano: the sheet shows the chords as they sound, with the guitar capo and tuning worked in, and the
  capo, tuning and guitar-shape controls are put away. Chord charts and scales are drawn for that instrument.
  Ukulele shapes come from chords-db; piano charts show the chord and its inversions, worked out from its notes.

## Tunings

`Tuning on the sheet` lists the usual tunings and has an `Other` choice with a box to type any tuning, lowest string
first. `D A D G B E`, `DADGBE`, `dadgbe` and `Drop D` all read the same way. The note stores the six notes
(`tuning: D A D G B E`) and the name is looked up for display. Scale diagrams follow a typed tuning. The chord
library only covers standard shapes, so for any other tuning the shapes are worked out from the notes
(`fingerings` in the engine): familiar shapes go first where they still work, then the easiest to hold.
`test/instruments.test.js` checks each one note by note.

## My Chords

The star on a chord chart saves that shape, and `Add your own shape` takes one typed in, with its notes checked as you
type. Saved shapes come up first in every song that uses the chord on the same strings. They are kept in one note,
`Guitar Chords/_My Chords.md`, that can be edited by hand: a heading names the tuning, then one shape to a line
(`G  5 x 0 0 0 3`). Names are matched by their notes, so `Bb` and `A#` are the same chord.

## Tabs and sheet music

A song can carry Guitar Pro (`.gp`, `.gp3` to `.gp5`, `.gpx`), MusicXML (`.musicxml`, `.mxl`, `.xml`), Capella (`.capx`) and PDF files.
`Attach a tab or PDF` on a song adds one, and opening one on the Add a song page starts a new song from it. Files sit beside the
note under the same name, move with it when it is renamed, and go to the deleted folder with it. The `Tab` button
shows only on songs that have a file.

Tabs are drawn and played by [alphaTab](https://alphatab.net), loaded the first time one is opened. Its small
"alphaTab.net" credit on longer scores has to stay visible under its terms. PDFs are shown page by page with pdf.js.

## Tuner

`Tuner` on a song shows the open strings for that song: its typed tuning, half or whole step down, or a ukulele's
G C E A. A string button plays its note, to tune by ear. On an https page, `Listen` uses the microphone: `detectPitch`
in the engine (the YIN method) finds the note, the nearest string is picked unless one is chosen, and the meter shows
how many cents flat or sharp it is. Browsers only allow the microphone on https pages and on localhost, so at a plain
`http://` address the tuner plays notes and cannot listen. Sound is analysed in the page; nothing is stored or sent.

## Finding a song and Send to Songbook

On the Add page of the self-hosted and standalone copies, `Find it online` opens the typed song or artist on
Ultimate Guitar, Songsterr or a web search, each in a new tab. A search of your own songs that finds nothing offers
the same links. The songbook does not fetch anything from those sites: it only opens their own search page, without
passing along its own address.

`Send to Songbook` is a bookmark you drag to the browser's bookmarks bar from the Add page. Pressed on a chord or tab
page, it reads what that page already shows (the text you have selected, or else the sheet in the page's
preformatted block, plus the title and the tuning, key, capo and tempo printed above it) and opens the songbook's Add
page with it filled in and cleaned. Nothing is saved until you press Save. What it found travels in the part of the
address after `#`, which browsers do not send to any server, and the songbook removes it from the address at once.
A page that only draws its music in a player has no sheet to read, and the songbook says so and leaves the box
empty. The bookmark holds the address of the songbook it was dragged from, so drag it from the address you use.
It needs a mouse and a bookmarks bar, so on a phone the steps are not shown and pasting stays the way in.

A song added this way keeps a link back to its page: `source:` in the note's properties, shown on the song as
`from <site>`. Only plain `http` and `https` addresses are kept.

## Playing aids

- Long lines wrap on a narrow screen. A chord line and its lyric are cut into pieces at word gaps and wrap together,
  so chords stay over their syllables (`segmentPair` in the engine).
- The floating control also holds a metronome that clicks at the song's stored tempo. `Hear this key` under the key
  plays the key's chord, for checking a key against your voice.
- Songs can be marked as favorites and the song list can be filtered to them.
- `Suggest notes` asks Claude for a short strumming or tone note. Only the title, key, tempo and chords are sent,
  never the lyrics, and the result is labelled as a suggestion.
- Text PDFs can be opened on the Add a song page. Text positions become columns (`layoutText`), then the usual
  cleaner runs. Scanned PDFs and photos are not supported.

## Planned

- Setlists
