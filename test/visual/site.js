// End-to-end run of the standalone site, served the way GitHub Pages serves it: under a sub-path, static files only.
// First visit, add, reload, back up, restore on a second "device", newer-copy rule, loose note import, offline, phone width.
//   node test/visual/site.js
// To check the published site instead of a local build (it only touches a throwaway browser profile):
//   SITE=https://owner.github.io/songbook/ node test/visual/site.js
'use strict';
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');
const { FILES } = require('../../server/shell');

const root = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'songbook-site-'));
const dist = path.join(tmp, 'dist');
const SITE = process.env.SITE ? process.env.SITE.replace(/\/?$/, '/') : '';
if (!SITE) execFileSync(process.execPath, [path.join(root, 'tools', 'build-site.js'), dist], { stdio: 'ignore' });
const fflate = require(path.join(root, 'src', 'fflate.min.js'));

const BASE = '/songbook/';
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url.indexOf(BASE) !== 0) { res.writeHead(404); res.end('not found'); return; }
  const name = url.slice(BASE.length) || 'index.html';
  const file = path.join(dist, name);
  if (name.indexOf('..') >= 0 || !fs.existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': name === 'index.html' ? 'text/html; charset=utf-8' : FILES[name] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
});

// A public-domain song, pasted the messy way.
const PASTE = 'Shenandoah Chords by Traditional\nKey: D\nCapo: 2nd fret\n\n[Verse 1]\nD                  G         D\nOh Shenandoah, I long to hear you\n  G             D\nAway, you rolling river\n\n[Verse 2]\nD                  G         D\nOh Shenandoah, I long to see you\n  G             D\nAway, you rolling river\n';
const LOOSE = '---\ntitle: Amazing Grace\nartist: John Newton\nkey: G\ncapo: none\ntuning: standard\ntags: [song]\n---\n\n```chords\n[Verse 1]\nG              G7       C         G\nAmazing grace, how sweet the sound\n```\n';

(async () => {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const home = SITE || 'http://127.0.0.1:' + server.address().port + BASE;
  const proxy = SITE && (process.env.HTTPS_PROXY || process.env.https_proxy);
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const errs = [];
  const open = async (opts) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1100, height: 800 }, acceptDownloads: true }, opts || {}));
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await p.goto(home);
    await p.waitForSelector('.song-row');
    return { ctx, p };
  };
  const toastText = p => p.evaluate(() => { const t = document.querySelector('#toast'); return t.classList.contains('show') ? t.textContent : ''; });
  const titles = p => p.locator('.song-row .t').allTextContents();
  const bar = p => p.textContent('#device-bar .say');

  // ---- first visit ----
  const a = await open();
  assert.strictEqual(await a.p.title(), 'Songbook');
  assert.strictEqual(await a.p.textContent('#brand'), 'Songbook');
  assert.deepStrictEqual(await titles(a.p), ['Amazing Grace', 'Wayfaring Stranger']);
  assert.strictEqual(await a.p.locator('.chip.eg').count(), 2, 'both starter songs are marked as examples');
  assert.strictEqual(await a.p.evaluate(() => document.querySelector('#notice').hidden), true);
  assert.strictEqual(await a.p.evaluate(() => document.querySelector('#vault-bar').hidden), true);
  assert.strictEqual(await bar(a.p), 'Your songs are kept on this device only.');
  assert.strictEqual(await a.p.isDisabled('#backup'), true, 'nothing of your own to back up yet');

  // ---- add a song, set a key, favorite it; a reload keeps all of it ----
  await a.p.click('#nav-add');
  await a.p.fill('#paste', PASTE);
  await a.p.waitForFunction(() => !document.querySelector('#save').disabled);
  assert.strictEqual(await a.p.inputValue('#f-title'), 'Shenandoah');
  await a.p.click('#save');
  await a.p.waitForSelector('#sheet .ln');
  assert.strictEqual(await toastText(a.p), 'Saved to your songbook');
  const keyBefore = await a.p.textContent('#key-val');
  await a.p.click('button[aria-label="Lower the key one semitone"]');
  await a.p.click('button[aria-label="Lower the key one semitone"]');
  await a.p.click('#fav');
  await a.p.waitForTimeout(1100);
  const keyAfter = await a.p.textContent('#key-val');
  assert.notStrictEqual(keyAfter, keyBefore);
  await a.p.reload();
  await a.p.waitForSelector('#sheet .ln');
  assert.strictEqual(await a.p.textContent('#key-val'), keyAfter, 'the chosen key survives a reload');
  assert.strictEqual(await a.p.textContent('#fav'), '★ Favorite');
  assert.strictEqual(await a.p.evaluate(() => navigator.storage.persisted ? 'asked' : 'n/a'), 'asked');

  // ---- one note can be downloaded from its own page ----
  const [noteFile] = await Promise.all([a.p.waitForEvent('download'), a.p.click('#actions >> text=Save .md file')]);
  assert.strictEqual(noteFile.suggestedFilename(), 'Shenandoah - Traditional.md');

  // ---- back up ----
  await a.p.click('#nav-songs');
  await a.p.waitForSelector('#backup:not([disabled])');
  assert.strictEqual(await bar(a.p), 'Your songs are kept on this device only. No backup yet.');
  const [dl] = await Promise.all([a.p.waitForEvent('download'), a.p.click('#backup')]);
  assert(/^songbook-backup-\d{4}-\d\d-\d\d\.zip$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  const zipPath = path.join(tmp, 'backup.zip');
  await dl.saveAs(zipPath);
  const tree = fflate.unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  assert.deepStrictEqual(Object.keys(tree).sort(), ['Guitar Chords/Traditional/Shenandoah - Traditional.md', 'songbook-settings.json'], 'examples are left out of a backup');
  const note = fflate.strFromU8(tree['Guitar Chords/Traditional/Shenandoah - Traditional.md']);
  assert(/^---\ntitle: Shenandoah\nartist: Traditional\nkey: D\ncapo: 2\n/.test(note), note.slice(0, 120));
  const settings = JSON.parse(fflate.strFromU8(tree['songbook-settings.json'])).songs['Guitar Chords/Traditional/Shenandoah - Traditional.md'];
  assert.strictEqual(settings.fav, true);
  assert.strictEqual(settings.my.shift, -2);
  await a.p.waitForFunction(() => /Backed up today\.$/.test(document.querySelector('#device-bar .say').textContent));

  // ---- a second device: restore brings the song back with its key and its star ----
  const b = await open();
  assert.deepStrictEqual(await titles(b.p), ['Amazing Grace', 'Wayfaring Stranger']);
  await b.p.setInputFiles('#restore-file', zipPath);
  await b.p.waitForFunction(() => document.querySelectorAll('.song-row').length === 3);
  assert.strictEqual(await toastText(b.p), '1 song added.');
  await b.p.click('.song-row:has-text("Shenandoah")');
  await b.p.waitForSelector('#sheet .ln');
  assert.strictEqual(await b.p.textContent('#key-val'), keyAfter);
  assert.strictEqual(await b.p.textContent('#fav'), '★ Favorite');
  // restoring the same backup again changes nothing
  await b.p.click('#nav-songs');
  await b.p.setInputFiles('#restore-file', zipPath);
  await b.p.waitForFunction(() => /already here/.test(document.querySelector('#toast').textContent));
  assert.strictEqual(await toastText(b.p), '1 already here.');
  // a key chosen on this device after the backup was made is not overwritten by it
  await b.p.click('.song-row:has-text("Shenandoah")');
  await b.p.waitForSelector('#sheet .ln');
  await b.p.click('button[aria-label="Raise the key one semitone"]');
  await b.p.waitForTimeout(1100);
  const keyNewer = await b.p.textContent('#key-val');
  await b.p.click('#nav-songs');
  await b.p.setInputFiles('#restore-file', zipPath);
  await b.p.waitForFunction(() => /newer copy/.test(document.querySelector('#toast').textContent));
  assert.strictEqual(await toastText(b.p), '1 left alone because this device has a newer copy.');
  await b.p.click('.song-row:has-text("Shenandoah")');
  await b.p.waitForSelector('#sheet .ln');
  assert.strictEqual(await b.p.textContent('#key-val'), keyNewer);
  // a loose note someone was sent comes in as a song of their own, beside the example of the same name
  await b.p.click('#nav-songs');
  await b.p.setInputFiles('#restore-file', { name: 'Amazing Grace - John Newton.md', mimeType: 'text/markdown', buffer: Buffer.from(LOOSE) });
  await b.p.waitForFunction(() => document.querySelectorAll('.song-row').length === 4);
  assert.strictEqual(await b.p.locator('.chip.eg').count(), 2);
  // a file that is not a songbook says so and changes nothing
  await b.p.setInputFiles('#restore-file', { name: 'notes.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip at all') });
  await b.p.waitForFunction(() => /could not be read/.test(document.querySelector('#toast').textContent));
  assert.strictEqual(await b.p.locator('.song-row').count(), 4);
  await b.ctx.close();

  // ---- offline: the installed copy opens, plays and can still back up ----
  assert.strictEqual(await a.p.evaluate(() => navigator.serviceWorker.ready.then(r => !!r.active)), true);
  await a.p.reload();
  await a.p.waitForSelector('.song-row');
  await a.ctx.setOffline(true);
  await a.p.reload();
  await a.p.waitForSelector('.song-row', { timeout: 8000 });
  assert.deepStrictEqual(await titles(a.p), ['Amazing Grace', '★ Shenandoah', 'Wayfaring Stranger']);
  await a.p.click('.song-row:has-text("Shenandoah")');
  await a.p.waitForSelector('#sheet .ln');
  assert.strictEqual(await a.p.evaluate(() => typeof window.CHORD_LIB), 'object', 'chord charts are available offline');
  await a.p.click('#nav-songs');
  const [dl2] = await Promise.all([a.p.waitForEvent('download'), a.p.click('#backup')]);
  assert(/\.zip$/.test(dl2.suggestedFilename()), 'a backup can be made with no connection');
  await a.ctx.setOffline(false);

  // ---- delete stays deleted ----
  await a.p.click('.song-row:has-text("Shenandoah")');
  await a.p.waitForSelector('#actions');
  await a.p.click('#actions >> text=Delete');
  await a.p.click('text=Delete it');
  await a.p.waitForSelector('.song-row');
  await a.p.reload();
  await a.p.waitForSelector('.song-row');
  assert.deepStrictEqual(await titles(a.p), ['Amazing Grace', 'Wayfaring Stranger']);
  // the starter songs do not come back once the library has been used
  await a.p.click('.song-row:has-text("Amazing Grace")');
  await a.p.waitForSelector('#actions');
  await a.p.click('#actions >> text=Delete');
  await a.p.click('text=Delete it');
  await a.p.waitForSelector('.song-row');
  await a.p.reload();
  await a.p.waitForSelector('.song-row');
  assert.deepStrictEqual(await titles(a.p), ['Wayfaring Stranger']);
  await a.ctx.close();

  // ---- phone width: nothing runs off the side, and the device bar is still usable ----
  const ph = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const over = await ph.p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(over <= 0, 'page is ' + over + 'px wider than the phone');
  assert.strictEqual(await ph.p.isVisible('#restore'), true);
  if (process.env.SHOTS) {
    await ph.p.locator('#device-bar').scrollIntoViewIfNeeded();
    await ph.p.screenshot({ path: path.join(process.env.SHOTS, 'site-phone.png') });
  }
  await ph.ctx.close();

  assert.deepStrictEqual(errs, [], 'page errors: ' + errs.join(' | '));
  await browser.close();
  console.log('SITE TESTS PASSED' + (SITE ? ' against ' + SITE : ''));
})().then(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }, e => { server.close(); console.error(e); process.exit(1); });
