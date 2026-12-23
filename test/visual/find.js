// Find a song online and Send to Songbook, end to end: the real server, a stand-in tab site at another address,
// and the bookmark pressed on it. Also the static site, a phone, and a page with no sheet on it.
//   node test/visual/find.js [folder for screenshots]
'use strict';
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs'), os = require('os'), path = require('path');
const assert = require('assert');
const { spawn, execFileSync } = require('child_process');
const { FILES } = require('../../server/shell');
const root = path.join(__dirname, '..', '..');
const shots = process.argv[2] || '';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'songbook-find-'));
const songs = path.join(tmp, 'Guitar Chords'), config = path.join(tmp, 'config'), dist = path.join(tmp, 'dist');
const PORT = 18530, SITE_PORT = 18531, TABS_PORT = 18532;
const book = 'http://127.0.0.1:' + PORT + '/', tabs = 'http://localhost:' + TABS_PORT;
fs.mkdirSync(path.join(songs, 'Traditional'), { recursive: true });
['Shenandoah', 'Wayfaring Stranger', 'Red River Valley', 'Down in the Valley'].forEach(t =>
  fs.writeFileSync(path.join(songs, 'Traditional', t + ' - Traditional.md'), '---\ntitle: ' + t + '\nartist: Traditional\nkey: D\n---\n```chords\n[Verse 1]\nD      G     D\nla la la la\n```\n'));
execFileSync(process.execPath, [path.join(root, 'tools', 'build-site.js'), dist], { stdio: 'ignore' });

// The stand-in tab site is built the way the real one is: a title in capitals with a counter in front, the heading
// and artist in one block, header details run together, and every line of the sheet in its own block inside a <pre>,
// so that reading the <pre> naively puts a blank line after every line.
const LINES = ['[Intro]', 'G  D  Em  C', 'G  D  C', '', '[Verse 1]', 'G                 D', 'First line of made up words', 'Em                C', 'Second line of made up words',
  '', '[Chorus]', 'G          D', 'Sing it out', 'Em         C', 'Sing it loud'];
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const sheetHtml = LINES.map(l => '<span style="display:block">' + esc(l).replace(/\b(G|D|Em|C)\b(?=\s|$)/g, '<span data-name="$1" style="display:inline-block">$1</span>') + '</span>').join('\r\n') + '\r\n';
const chrome = body => '<!doctype html><meta charset="utf-8"><title>(1) PLAIN SONG CHORDS by Some Band @ Ultimate-Guitar.Com</title>' +
  '<nav><div>Tabs</div><div>Courses</div><div>Songbooks</div><div>EN</div><div>1</div></nav>' + body +
  '<section><div>Strumming pattern</div><div>Edit</div><div>148 bpm · Metronome</div></section>' +
  '<section><div>Comments</div><div>Key: of a comment that must not be read</div><div>I play this at 90 bpm</div></section>';
const PAGES = {
  '/tab/some-band/plain-song-chords-123': chrome('<header><h1>Plain Song Chords </h1><span>by <a href="#">Some Band</a></span></header>' +
    '<div>1,234 views56 saves7 comments</div><div>Author: someone [a] 12Difficulty: novice</div><div>Play</div><div>Tempo</div><div>Transpose</div>' +
    '<div><span>Tuning: E A D G B E</span><span>Key: A</span><span>Capo: </span><div>2nd fret</div></div><code><pre>' + sheetHtml + '</pre></code>'),
  // a site that lays the song out in plain blocks, with no <pre>: the sheet has to be selected by hand
  '/blocks': '<!doctype html><meta charset="utf-8"><title>Other Song - Other Band | Chord Place</title><h1>Other Song</h1><div id="sheet">' +
    ['[Verse]', 'Am        F', 'Just these made up words', 'C         G', 'and these ones too'].map(l => '<div style="white-space:pre;font-family:monospace">' + esc(l) + '</div>').join('') + '</div><p>Footer text</p>',
  // a player page: nothing on it that reads as a sheet
  '/player': '<!doctype html><meta charset="utf-8"><title>Plain Song Tab by Some Band | Player Site</title><h1>Plain Song Tab</h1><canvas width="300" height="80"></canvas><div>Sign in</div><div>History</div><div>My tabs</div>'
};
const tabSite = http.createServer((req, res) => {
  const page = PAGES[req.url.split('?')[0]];
  res.writeHead(page ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cross-Origin-Opener-Policy': 'same-origin' });
  res.end(page || 'not found');
});
const staticSite = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const name = url.indexOf('/songbook/') === 0 ? url.slice(10) || 'index.html' : '';
  const file = name && name.indexOf('..') < 0 ? path.join(dist, name) : '';
  if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': name === 'index.html' ? 'text/html; charset=utf-8' : FILES[name] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
const srv = spawn(process.execPath, [path.join(root, 'server', 'server.js')], { env: Object.assign({}, process.env, { SONGS_DIR: songs, CONFIG_DIR: config, PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'inherit'] });
const out = {}, errs = [];
const watch = p => { p.on('pageerror', e => errs.push(e.message)); return p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); };

(async () => {
  await new Promise(ok => srv.stdout.once('data', ok));
  await new Promise(ok => tabSite.listen(TABS_PORT, ok));
  await new Promise(ok => staticSite.listen(SITE_PORT, ok));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 860 } });
  const p = await ctx.newPage();
  await watch(p);
  // every outside link is caught here, so the test never leaves this machine
  const outside = [];
  await ctx.route(/ultimate-guitar\.com|songsterr\.com|google\.com/, r => { outside.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stand-in</title>' }); });

  // 1. the Add page: the search box, its buttons, and the bookmark to drag
  await p.goto(book + '#add');
  await p.waitForSelector('#find-box:not([hidden])');
  out.emptyButtons = await p.$$eval('#find-links a', as => as.map(a => [a.textContent, a.getAttribute('aria-disabled'), a.hasAttribute('href')]));
  await p.fill('#find-q', 'sad but true metallica');
  out.buttons = await p.$$eval('#find-links a', as => as.map(a => [a.textContent, a.href, a.target, a.rel]));
  const [pop] = await Promise.all([ctx.waitForEvent('page'), p.click('#find-links a >> nth=0')]);
  await pop.waitForLoadState();
  out.opened = { url: pop.url(), noOpener: await pop.evaluate(() => window.opener === null), referrer: await pop.evaluate(() => document.referrer) };
  await pop.close();
  const [pop2] = await Promise.all([ctx.waitForEvent('page'), p.press('#find-q', 'Enter')]);
  out.enterOpens = pop2.url(); await pop2.close();
  await p.click('#grab-how summary');
  const bm = await p.getAttribute('#grab-link', 'href');
  out.bookmark = { starts: bm.slice(0, 11), chars: bm.length, base: await p.textContent('#grab-base') };
  await p.click('#grab-link');
  out.pressedHere = { stillOnAdd: await p.evaluate(() => location.hash), toast: await p.textContent('#toast') };
  if (shots) await p.screenshot({ path: path.join(shots, 'find-add.png') });
  const code = decodeURIComponent(bm.slice(11));

  // 2. press the bookmark on the stand-in tab page; the songbook opens in a new tab with the sheet in place
  const t = await ctx.newPage();
  await t.goto(tabs + '/tab/some-band/plain-song-chords-123');
  out.naiveReading = await t.evaluate(() => { const l = document.querySelector('pre').innerText.split('\n'); return l.filter(x => !x.trim()).length + ' blank of ' + l.length; });
  const [g] = await Promise.all([ctx.waitForEvent('page'), t.evaluate(code)]);
  await watch(g);
  await g.waitForSelector('#grab-note:not([hidden])');
  await g.waitForFunction(() => !document.querySelector('#save').disabled);
  out.arrived = {
    address: g.url(), note: await g.textContent('#grab-note'),
    title: await g.inputValue('#f-title'), artist: await g.inputValue('#f-artist'), key: await g.inputValue('#f-key'), capo: await g.inputValue('#f-capo'), bpm: await g.inputValue('#f-bpm'),
    tuning: await g.inputValue('#f-tuning'), fixes: await g.$$eval('#fixes li', l => l.map(x => x.textContent)),
    pasteTop: (await g.inputValue('#paste')).split('\n').slice(0, 5), pairs: await g.$$eval('#preview .ln .sg', s => s.length),
    firstSection: await g.textContent('#preview .sec-h'), sum: await g.textContent('#paste-sum')
  };
  out.tabPageUntouched = { url: t.url(), selection: await t.evaluate(() => String(getSelection())) };
  if (shots) await g.screenshot({ path: path.join(shots, 'find-arrived.png') });
  await g.click('#save');
  await g.waitForSelector('#sheet .ln');
  const chip = g.locator('a.chip');
  out.saved = { title: await g.textContent('.song-title'), chip: await chip.textContent(), href: await chip.getAttribute('href'), rel: await chip.getAttribute('rel'), target: await chip.getAttribute('target') };
  const note = path.join(songs, 'Some Band', 'Plain Song - Some Band.md');
  out.note = fs.readFileSync(note, 'utf8').split('\n').slice(0, 10);
  await g.reload(); await g.waitForSelector('#sheet .ln');
  out.afterReload = await g.locator('a.chip').getAttribute('href');
  // editing the song keeps the link back to the page
  await g.click('#actions >> text=Edit'); await g.waitForSelector('#view-add:not([hidden])');
  out.editHidesFind = await g.evaluate(() => document.querySelector('#find-box').hidden);
  await g.fill('#f-bpm', '150'); await g.click('#save'); await g.waitForSelector('#sheet .ln');
  out.afterEdit = fs.readFileSync(note, 'utf8').split('\n').filter(l => /^(bpm|source):/.test(l));
  if (shots) await g.screenshot({ path: path.join(shots, 'find-song.png') });
  await g.close();

  // 3. a site with no <pre>: with nothing selected the whole page comes over; with the sheet selected, just the sheet
  await t.goto(tabs + '/blocks');
  await t.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#sheet')); getSelection().removeAllRanges(); getSelection().addRange(r); });
  const [g2] = await Promise.all([ctx.waitForEvent('page'), t.evaluate(code)]);
  await watch(g2);
  await g2.waitForSelector('#grab-note:not([hidden])');
  out.selected = { note: await g2.textContent('#grab-note'), title: await g2.inputValue('#f-title'), artist: await g2.inputValue('#f-artist'), body: (await g2.inputValue('#paste')).split('\n').slice(0, 4), saveReady: !(await g2.isDisabled('#save')) };
  // emptying the box drops the link back; Cancel leaves nothing behind
  await g2.fill('#paste', '');
  await g2.waitForSelector('#grab-note', { state: 'hidden' });
  await g2.fill('#paste', 'Typed Song - Me\n\n[Verse]\nG  C  D\nwords');
  await g2.waitForFunction(() => !document.querySelector('#save').disabled);
  await g2.click('#save'); await g2.waitForSelector('#sheet .ln');
  out.typedHasNoSource = (await g2.locator('a.chip').count()) === 0 && !/source:/.test(fs.readFileSync(path.join(songs, 'Me', 'Typed Song - Me.md'), 'utf8'));
  await g2.close();

  // 4. a player page with no sheet: the songbook says so, and nothing can be saved
  await t.goto(tabs + '/player');
  const [g3] = await Promise.all([ctx.waitForEvent('page'), t.evaluate(code)]);
  await watch(g3);
  await g3.waitForSelector('#grab-note:not([hidden])');
  out.noSheet = { note: await g3.textContent('#grab-note'), saveDisabled: await g3.isDisabled('#save') };
  await g3.close();

  // 5. hostile or broken addresses only ever fill the box with text
  const h = await ctx.newPage(); await watch(h);
  const evil = { u: 'javascript:alert(1)', t: '<img src=x onerror=window.__hit=1>', h: ['Key: <script>window.__hit=1</script>'], s: '[Verse]\nG  C  D\n<img src=x onerror=window.__hit=1>\n<script>window.__hit=1</script>', k: 'pre' };
  await h.goto(book + '#grab=' + encodeURIComponent(JSON.stringify(evil)));
  await h.waitForSelector('#grab-note:not([hidden])');
  out.hostile = { hit: await h.evaluate(() => window.__hit || 0), imgs: await h.$$eval('#view-add img, #view-add script', x => x.length), note: await h.textContent('#grab-note'), address: h.url() };
  await h.goto(book + '#grab=%7Bnot-json'); await h.waitForSelector('#grab-note:not([hidden])');
  out.broken = { note: (await h.textContent('#grab-note')).slice(0, 40), view: await h.evaluate(() => !document.querySelector('#view-add').hidden) };
  // a second sheet sent into a tab that is already open replaces the first
  await h.evaluate(u => { location.hash = u; }, 'grab=' + encodeURIComponent(JSON.stringify({ t: 'Later Song - Late Band', s: '[Verse]\nA  D  E\nwords', u: 'https://example.com/later', k: 'pre' })));
  await h.waitForFunction(() => document.querySelector('#f-title').value === 'Later Song');
  out.second = { artist: await h.inputValue('#f-artist'), address: await h.evaluate(() => location.hash) };

  // 6. the song list: a search with no match offers to look online
  await h.goto(book + '#songs'); await h.waitForSelector('.song-row');
  await h.fill('#q', 'enter sandman');
  await h.waitForSelector('.find-more');
  out.listOffer = { text: await h.textContent('.find-more .cap'), links: await h.$$eval('.find-more a', as => as.map(a => a.href)) };
  await h.fill('#q', 'shenan');
  out.listMatchHasNoOffer = (await h.locator('.find-more').count()) === 0 && (await h.locator('.song-row').count()) === 1;
  await h.close();

  // 7. the static site: the same box, a bookmark that points at the site itself, and a sheet sent into it
  const site = 'http://127.0.0.1:' + SITE_PORT + '/songbook/';
  const s = await ctx.newPage(); await watch(s);
  await s.goto(site + '#add'); await s.waitForSelector('#find-box:not([hidden])');
  const bm2 = await s.getAttribute('#grab-link', 'href');
  out.siteBookmark = decodeURIComponent(bm2.slice(11)).indexOf(JSON.stringify(site)) > 0;
  await t.goto(tabs + '/tab/some-band/plain-song-chords-123');
  const [g4] = await Promise.all([ctx.waitForEvent('page'), t.evaluate(decodeURIComponent(bm2.slice(11)))]);
  await watch(g4);
  await g4.waitForFunction(() => !document.querySelector('#save').disabled);
  await g4.click('#save'); await g4.waitForSelector('#sheet .ln');
  out.site = { url: g4.url().replace(site, ''), chip: await g4.locator('a.chip').textContent() };
  await g4.reload(); await g4.waitForSelector('#sheet .ln');
  out.siteAfterReload = await g4.locator('a.chip').getAttribute('href');
  await g4.close(); await s.close();

  // 8. a phone: the search box fits, and the drag-a-bookmark steps are not shown where nothing can be dragged
  const phone = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await phone.newPage(); await watch(m);
  await m.goto(book + '#add'); await m.waitForSelector('#find-box:not([hidden])');
  await m.fill('#find-q', 'wagon wheel');
  out.phone = { grabShown: await m.evaluate(() => getComputedStyle(document.querySelector('#grab-how')).display !== 'none'), help: await m.textContent('#find-help'),
    overflow: await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), links: await m.locator('#find-links a').count() };
  if (shots) await m.screenshot({ path: path.join(shots, 'find-phone.png') });
  await phone.close();

  out.outside = outside.map(u => u.replace(/^https:\/\/(www\.)?/, '').split('?')[0]);
  console.log(JSON.stringify(out, null, 1));
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
  await browser.close();
})().then(() => { srv.kill(); tabSite.close(); staticSite.close(); fs.rmSync(tmp, { recursive: true, force: true }); },
  e => { srv.kill(); tabSite.close(); staticSite.close(); console.error(e); process.exit(1); });
