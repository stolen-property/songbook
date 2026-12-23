// Finding a song online and the Send to Songbook bookmark: the links, what the bookmark reads off a page,
// what arrives in the songbook, and the link back to the page that is kept with the song.
const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../src/songbook.html', 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();

// 1. search links: one per site, the words safely inside the address, nothing for an empty box
assert.deepStrictEqual(E.findLinks(''), []);
assert.deepStrictEqual(E.findLinks('   \n '), []);
const links = E.findLinks('  Sad   But True ');
assert.deepStrictEqual(links.map(l => l.name), ['Ultimate Guitar', 'Songsterr', 'Web search']);
assert.strictEqual(links[0].url, 'https://www.ultimate-guitar.com/search.php?search_type=title&value=Sad%20But%20True');
assert.strictEqual(links[1].url, 'https://www.songsterr.com/?pattern=Sad%20But%20True');
assert.strictEqual(links[2].url, 'https://www.google.com/search?q=Sad%20But%20True%20chords');
['AC/DC & "T.N.T." #1?', "Don't Stop Believin'", 'Für Elise', '100% $& $1 <b>', 'a'.repeat(400)].forEach(q => {
  E.findLinks(q).forEach(l => {
    const u = new URL(l.url);
    assert(/^(www\.ultimate-guitar\.com|www\.songsterr\.com|www\.google\.com)$/.test(u.hostname), 'stays on the site: ' + l.url);
    assert(!/[\s"<>]/.test(l.url), 'no raw specials: ' + l.url);
    const back = u.searchParams.get('value') || u.searchParams.get('pattern') || u.searchParams.get('q');
    assert.strictEqual(back.replace(/ chords$/, ''), q.replace(/\s+/g, ' ').trim().slice(0, 120), 'the words come back out whole');
    assert.strictEqual(Array.from(u.searchParams.keys()).length, l.id === 'ug' ? 2 : 1, 'no extra fields slipped in');
  });
});

// 2. only plain web addresses are kept as a source
['https://tabs.ultimate-guitar.com/tab/a/b-chords-1', 'http://example.com/x?y=1', 'HTTPS://Example.com/'].forEach(u => assert.strictEqual(E.webAddress(u), u));
['javascript:alert(1)', ' javascript:alert(1)', 'data:text/html,<b>', 'ftp://x/y', 'https://a b', 'https://a"b', "https://a'b", 'https://a<b', 'https://', '', null, undefined, 42,
  'https://x/' + 'a'.repeat(500), 'https://x/`y`', 'https://x\\y', 'vbscript:x', '//example.com'].forEach(u => assert.strictEqual(E.webAddress(u), '', 'refused: ' + u));
assert.strictEqual(E.sourceHost('https://www.Ultimate-Guitar.com/a'), 'ultimate-guitar.com');
assert.strictEqual(E.sourceHost('https://tabs.ultimate-guitar.com:8443/a?b#c'), 'tabs.ultimate-guitar.com');
assert.strictEqual(E.sourceHost('javascript:alert(1)'), '');

// 3. the title a page gives itself
const T = [
  ['(1) WAGON WHEEL CHORDS by Darius Rucker @ Ultimate-Guitar.Com', 'tabs.ultimate-guitar.com', 'Wagon Wheel Chords by Darius Rucker'],
  ['Wagon Wheel Chords by Darius Rucker', 'tabs.ultimate-guitar.com', 'Wagon Wheel Chords by Darius Rucker'],
  ['Sad But True Tab by Metallica | Songsterr Tabs with Rhythm', 'www.songsterr.com', 'Sad But True Tab by Metallica'],
  ['Plain Song - Some Band | Chord Place', 'www.chordplace.example', 'Plain Song - Some Band'],
  ['Chord Place | Plain Song - Some Band', 'chordplace.example', 'Plain Song - Some Band'],
  ['Plain Song - Some Band - ChordPlace', 'www.chordplace.example', 'Plain Song - Some Band'],
  ['(1) OFFICIAL WAGON WHEEL CHORDS & TABS by Darius Rucker @ Ultimate-Guitar.Com', 'tabs.ultimate-guitar.com', 'Wagon Wheel Chords & Tabs by Darius Rucker'],
  ['Official Wagon Wheel Chords by Darius Rucker', 'tabs.ultimate-guitar.com', 'Wagon Wheel Chords by Darius Rucker'],
  ['Official Business - Some Band', 'x.example', 'Official Business - Some Band'],
  ['T.N.T.', 'x.example', 'T.N.T.'],
  ['YMCA', 'x.example', 'YMCA'],
  ['  Mixed   Case  Stays ', 'x.example', 'Mixed Case Stays'],
  ['', 'x.example', '']
];
T.forEach(([t, host, want]) => assert.strictEqual(E.pageTitle(t, host), want, t));

// 4. a page laid out like a tab site: the title line, header details run together, the capo on the next line
const SHEET = '[Intro]\r\nG  D  Em  C\r\nG  D  C\r\n\r\n[Verse 1]\r\nG                 D\r\nFirst line of made up words\r\nEm                C\r\nSecond line of made up words\r\n\r\n[Chorus]\r\nG          D\r\nSing it out\r\nEm         C\r\nSing it loud\r\n';
const sent = { v: 1, u: 'https://tabs.ultimate-guitar.com/tab/some-band/plain-song-chords-123', t: 'Plain Song Chords by Some Band',
  h: ['Tuning: E A D G B EKey: ACapo:', '2nd fret', '148 bpm'], s: SHEET, k: 'pre' };
const hash = '#grab=' + encodeURIComponent(JSON.stringify(sent));
const got = E.readGrab(hash);
assert.strictEqual(got.source, sent.u);
assert.strictEqual(got.how, 'pre');
const c = E.clean(got.text);
assert.strictEqual(c.meta.title, 'Plain Song');
assert.strictEqual(c.meta.artist, 'Some Band');
assert.strictEqual(c.meta.capo, 2);
assert.strictEqual(c.meta.bpm, 148);
assert.strictEqual(c.meta.tuning, 'standard');
assert.strictEqual(c.meta.key, 'G', 'header says A with a capo on 2, so the chord names are in G');
assert.strictEqual(c.body.split('\n')[0], '[Intro]');
assert(!/Tuning|Capo|bpm|Plain Song|2nd fret/.test(c.body), 'no header line is left in the song');
assert.strictEqual(c.body.split('\n').filter(l => /made up words/.test(l)).length, 2);
assert(E.looksLikeSheet(c.body));
// a chord line still sits straight above its words: no blank line crept between them
const bl = c.body.split('\n');
assert.strictEqual(bl[bl.indexOf('First line of made up words') - 1].trim(), 'G                 D');

// 5. titles the cleaner would not know are a title are labelled as one, and "Song - Artist" is left for it to split
assert.strictEqual(E.clean(E.grabText({ t: 'Plain Song', s: SHEET, u: 'https://x.example/a' })).meta.title, 'Plain Song');
const two = E.clean(E.grabText({ t: 'Plain Song - Some Band | Chord Place', s: SHEET, u: 'https://www.chordplace.example/a' })).meta;
assert.deepStrictEqual([two.title, two.artist], ['Plain Song', 'Some Band']);
const caps = E.clean(E.grabText({ t: '(3) PLAIN SONG CHORDS (ver 2) by Some Band @ Ultimate-Guitar.Com', s: SHEET, u: 'https://tabs.ultimate-guitar.com/a' })).meta;
assert.deepStrictEqual([caps.title, caps.artist], ['Plain Song', 'Some Band']);
// no sheet came across: nothing is made up to fill the box
assert.strictEqual(E.grabText({ t: 'Plain Song Tab by Some Band', h: ['Tuning: E A D G B E'], s: '   \n ' }), '');
assert(!E.looksLikeSheet(E.clean('Sign in\nHistory\nSearch\nMy tabs').body));
assert(E.looksLikeSheet('e|---0---2---3---|\nB|---1---3---0---|\nG|---0---2---0---|\nD|---2---0---0---|'));

// 6. what arrives is only ever text: bad or hostile input cannot break the page or become a link
assert.strictEqual(E.readGrab('#add'), null);
assert.strictEqual(E.readGrab(''), null);
assert.strictEqual(E.readGrab('#song-grab=1'), null);
['#grab=', '#grab=%', '#grab=%7B', '#grab=null', '#grab=%5B1%2C2%5D', '#grab=12', '#grab=%22x%22'].forEach(h => assert.deepStrictEqual(E.readGrab(h), { text: '', source: '', how: '' }, h));
const bad = E.readGrab('#grab=' + encodeURIComponent(JSON.stringify({ u: 'javascript:alert(1)', t: { a: 1 }, h: 'not a list', s: ['x'], k: 'sideways' })));
assert.strictEqual(bad.source, '');
assert.strictEqual(bad.how, '');
assert.strictEqual(typeof bad.text, 'string');
const big = E.readGrab('#grab=' + encodeURIComponent(JSON.stringify({ t: 'x'.repeat(5000), h: new Array(50).fill('Key: ' + 'y'.repeat(900)), s: 'G C D\n'.repeat(80000), u: 'https://x.example/' + 'a'.repeat(900) })));
assert(big.text.length <= 200000 + 160 + 10 * 201 + 10, 'a huge page is cut down: ' + big.text.length);
assert.strictEqual(big.source, '');

// 7. the bookmark itself: one line of code that runs on a page and opens the songbook with what it found
const bm = E.bookmarklet('http://192.168.77.68:8085/');
assert(/^javascript:/.test(bm) && !/[\s"<>]/.test(bm), 'safe to sit in a link');
const code = decodeURIComponent(bm.slice('javascript:'.length));
assert(!/\n/.test(code) && code.indexOf('http://192.168.77.68:8085/') > 0);
// a stand-in page: a title block, header details, one <pre> whose plain reading has a blank line after every line
const text = v => ({ nodeType: 3, nodeValue: v, nextSibling: null });
const el = (name, kids, extra) => { kids.forEach((k, i) => { k.nextSibling = kids[i + 1] || null; }); return Object.assign({ nodeType: 1, nodeName: name, firstChild: kids[0] || null, nextSibling: null }, extra || {}); };
const pre = el('PRE', [text(SHEET.slice(0, 20)), el('SPAN', [text(SHEET.slice(20, 60))]), el('SPAN', [text('HIDDEN TIP')], { hide: true }), el('SCRIPT', [text('var x;')]), text(SHEET.slice(60))],
  { textContent: 'not used', innerText: SHEET.replace(/\r\n/g, '\r\n\n') });
const bodyText = ['EN', '1', 'Plain Song Chords by Some Band', '1,234 views', 'Author: someone [a] 12Difficulty: novice', 'Play', 'Tempo', 'Tuning: E A D G B EKey: ACapo: ', '2nd fret',
  pre.innerText, 'Strumming pattern', 'Edit', '148 bpm · Metronome', 'Comments', 'Key: of the comment that must not be read', 'I play this at 90 bpm'].join('\n');
function fakeWin(o) {
  const opened = [];
  const sel = { rangeCount: 0, toString: () => o.selected || '', getRangeAt: () => null, removeAllRanges() {}, addRange() {} };
  const h1 = o.h1 === null ? null : { innerText: 'Plain Song Chords ', parentElement: { innerText: 'Plain Song Chords\nby Some Band' } };
  const doc = { title: '(1) PLAIN SONG CHORDS by Some Band @ Ultimate-Guitar.Com', body: { innerText: o.body },
    querySelectorAll: q => (q === 'pre' ? o.pres : []), querySelector: q => (q === 'h1' ? h1 : null),
    createRange: () => { throw new Error('no ranges here'); } };
  const win = { document: doc, getSelection: () => sel, location: { origin: 'https://tabs.ultimate-guitar.com', pathname: '/tab/some-band/plain-song-chords-123', search: '', href: '' },
    getComputedStyle: n => ({ display: n.hide ? 'none' : 'block', visibility: 'visible' }),
    open: (u, t) => { opened.push([u, t]); return {}; } };
  win.window = win;
  return { win, opened };
}
const f1 = fakeWin({ body: bodyText, pres: [pre] });
const d1 = E.grabFromPage(f1.win);
assert.strictEqual(d1.k, 'pre');
assert.strictEqual(d1.t, 'Plain Song Chords by Some Band', 'the heading on the page, in its own capitals');
assert.deepStrictEqual(d1.h, ['Tuning: E A D G B EKey: ACapo:', '2nd fret', '148 bpm'], 'details above the sheet and the first tempo, nothing from the comments');
assert.strictEqual(d1.s, SHEET, 'the sheet as written: no doubled line breaks, nothing hidden, no script');
assert.strictEqual(d1.u, 'https://tabs.ultimate-guitar.com/tab/some-band/plain-song-chords-123');
// run the bookmark's own code against the stand-in page and follow where it goes
new Function('window', 'location', 'encodeURIComponent', 'JSON', code.replace(/^\(function\(\)\{/, '(function(){').replace(/\(window\)/, '(window)'))(f1.win, f1.win.location, encodeURIComponent, JSON);
assert.strictEqual(f1.opened.length, 1);
assert.strictEqual(f1.opened[0][1], '_blank');
assert(f1.opened[0][0].indexOf('http://192.168.77.68:8085/#grab=') === 0);
const through = E.clean(E.readGrab(f1.opened[0][0].slice('http://192.168.77.68:8085/'.length)).text);
assert.deepStrictEqual([through.meta.title, through.meta.artist, through.meta.key, through.meta.capo, through.meta.bpm], ['Plain Song', 'Some Band', 'G', 2, 148]);
assert.strictEqual(through.body, c.body, 'the same song as a careful copy and paste');
// a blocked pop-up: the page itself goes to the songbook
const f2 = fakeWin({ body: bodyText, pres: [pre] });
f2.win.open = () => null;
new Function('window', 'location', code)(f2.win, f2.win.location);
assert(f2.win.location.href.indexOf('http://192.168.77.68:8085/#grab=') === 0);
// the site's own version of a page: "Official" in the heading, everything on one header line, the tempo after two words,
// and a first line whose spacing differs between the sheet and the page text
const SHEET2 = 'A  E  F#m  D\r\nA  E  D\r\n\r\n[Verse 1]\r\nA               E\r\nFirst line of made up words\r\nF#m             D\r\nSecond line of made up words\r\n';
const body2 = ['Official Plain Song Chords by Some Band', 'Print', 'Save', 'Tempo', 'Tuning: E A D G B EKey: ACapo: No capo', SHEET2.replace(/\r/g, '').replace('A  E  F#m  D', 'A E F#m D'),
  'Strumming pattern', 'Whole song 148 bpm · Metronome', 'Comments', 'Capo: 5 works better for me', 'we do it at about 92 bpm live'].join('\n');
const fo = fakeWin({ body: body2, pres: [el('PRE', [text(SHEET2)])] });
fo.win.document.querySelector = q => (q === 'h1' ? { innerText: 'Official Plain Song Chords ', parentElement: { innerText: 'Official Plain Song Chords by Some Band' } } : null);
const d2 = E.grabFromPage(fo.win);
assert.deepStrictEqual(d2.h, ['Tuning: E A D G B EKey: ACapo: No capo', '148 bpm'], JSON.stringify(d2.h));
const m2 = E.clean(E.grabText(d2)).meta;
assert.deepStrictEqual([m2.title, m2.artist, m2.key, m2.capo, m2.bpm, m2.tuning], ['Plain Song', 'Some Band', 'A', 0, 148, 'standard']);
// selected text wins over the sheet on the page
const picked = '[Bridge]\nAm        F\nJust these made up words\nC         G\nand these ones too';
const d3 = E.grabFromPage(fakeWin({ body: bodyText, pres: [pre], selected: picked }).win);
assert.deepStrictEqual([d3.k, d3.s], ['selection', picked]);
// a couple of stray selected words do not count as a selection
assert.strictEqual(E.grabFromPage(fakeWin({ body: bodyText, pres: [pre], selected: 'Plain Song' }).win).k, 'pre');
// a song split over several <pre> blocks is joined; a tiny <pre> beside one big sheet is ignored
const P1 = '[Verse]\nG   C\nwords one\n', P2 = '[Chorus]\nD   G\nwords two\n';
const parts = [el('PRE', [text(P1)]), el('PRE', [text(P2)]), el('PRE', [text('x')]), el('PRE', [text('[Bridge]\nA  B\nnot on screen')], { getClientRects: () => [] })];
const d4 = E.grabFromPage(fakeWin({ body: 'Plain Song Chords by Some Band\n[Verse]\nG   C', pres: parts }).win);
assert.strictEqual(d4.s, P1 + '\n\n' + P2, 'joined in order; the one-line block and the block that is not on screen are left out');
const d5 = E.grabFromPage(fakeWin({ body: bodyText, pres: [pre, el('PRE', [text('npm install\nnpm test\nnpm start')])] }).win);
assert.strictEqual(d5.s, SHEET);
// lines held apart by <br> alone, and a <pre> whose lines only exist as blocks (read the way the page shows it)
const d7 = E.grabFromPage(fakeWin({ body: 'x', pres: [el('PRE', [text('[Verse]'), el('BR', []), text('G   C'), el('BR', []), text('words one')])] }).win);
assert.strictEqual(d7.s, '[Verse]\nG   C\nwords one');
const d8 = E.grabFromPage(fakeWin({ body: 'x', pres: [el('PRE', [el('DIV', [text('[Verse]')]), el('DIV', [text('G   C')]), el('DIV', [text('words one')])], { innerText: '[Verse]\nG   C\nwords one' })] }).win);
assert.strictEqual(d8.s, '[Verse]\nG   C\nwords one');
// a page with no sheet in it at all: the whole page text is sent, and the songbook says it found no sheet
const d6 = E.grabFromPage(fakeWin({ body: 'Sign in\nHistory\nSearch\nMy tabs', pres: [], h1: null }).win);
assert.strictEqual(d6.k, 'page');
assert.strictEqual(d6.t, 'PLAIN SONG CHORDS by Some Band @ Ultimate-Guitar.Com');
assert(!E.looksLikeSheet(E.clean(E.grabText(d6)).body));
const none = E.readGrab('#grab=' + encodeURIComponent(JSON.stringify(d6)));
assert.deepStrictEqual([none.text, none.how], ['', 'page'], 'menus and buttons are not put in the box');
assert.strictEqual(E.readGrab('#grab=' + encodeURIComponent(JSON.stringify({ t: 'Readme', s: 'npm install\nnpm test\nnpm start', k: 'pre', u: 'https://x.example/' }))).text, '', 'nor a block of code');
// words picked out by hand are taken as they are, chords or not
assert(/just the words/.test(E.readGrab('#grab=' + encodeURIComponent(JSON.stringify({ t: 'Plain Song - Some Band', s: 'just the words\nof a song\nwith no chords at all\nselected by hand', k: 'selection', u: 'https://x.example/' }))).text));

// 6b. a sheet that reads back double or triple spaced is closed up, and the gaps between its sections survive
const flat = SHEET.replace(/\r/g, '');
[2, 3].forEach(n => {
  const wide = flat.split('\n').join('\n'.repeat(n));
  assert.strictEqual(E.singleSpaced(wide).trim(), flat.trim(), 'spaced x' + n);
  const viaGrab = E.clean(E.grabText({ t: sent.t, h: sent.h, s: wide, u: sent.u, k: 'pre' }));
  assert.strictEqual(viaGrab.body, c.body, 'same song when spaced x' + n);
});
assert.strictEqual(E.singleSpaced(flat), flat, 'an ordinary sheet is left exactly alone');
const airy = '[Verse]\n\nG  C\nwords\n\n\nD  G\nwords';
assert.strictEqual(E.singleSpaced(airy), airy, 'so is one with a few gaps of its own');

// 8. the link back to the page is kept in the note and read back from it, and nothing but a web address gets in
const song = { title: 'Plain Song', artist: 'Some Band', key: 'G', capo: 2, tuning: 'standard', tuningText: '', bpm: 148, pasteShift: 0, body: c.body, shapes: [], source: sent.u };
const md = E.toMarkdown(song);
assert(md.split('\n').indexOf('source: "' + sent.u + '"') > 0, md.split('\n').slice(0, 9).join(' | '));
const back = E.songFromNote(md, 'Some Band/Plain Song - Some Band.md');
assert.strictEqual(back.source, sent.u);
assert.strictEqual(back.body, song.body);
assert.strictEqual(E.toMarkdown(Object.assign({}, song, { source: 'javascript:alert(1)' })).indexOf('source:'), -1);
assert.strictEqual(E.toMarkdown(Object.assign({}, song, { source: '' })).indexOf('source:'), -1);
assert.strictEqual(E.songFromNote('---\ntitle: X\nsource: "javascript:alert(1)"\n---\n```chords\nG C D\n```\n', 'X.md').source, '');
assert.strictEqual(E.songFromNote('---\ntitle: X\n---\n```chords\nG C D\n```\n', 'X.md').source, '');
// notes written before this existed read exactly as they did
const old = E.toMarkdown(Object.assign({}, song, { source: undefined }));
assert.strictEqual(E.toMarkdown(E.songFromNote(old, 'Some Band/Plain Song - Some Band.md')), old);
console.log('find and grab: ok');
