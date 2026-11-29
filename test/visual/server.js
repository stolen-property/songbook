// End to end: the real server, a temporary notes folder, and the page in Chromium, including an offline reload.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const root = path.join(__dirname, '..', '..');
const html = fs.readFileSync(path.join(root, 'src', 'songbook.html'), 'utf8');
const E = new Function(html.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'songbook-e2e-'));
const songs = path.join(tmp, 'Guitar Chords'), config = path.join(tmp, 'config'), port = 18500;
const seeds = JSON.parse(fs.readFileSync(path.join(__dirname, 'seeds.json'), 'utf8'));
const first = seeds['amazing-grace-john-newton'];
fs.mkdirSync(path.join(songs, 'John Newton'), { recursive: true });
fs.writeFileSync(path.join(songs, 'John Newton', 'Amazing Grace - John Newton.md'), E.toMarkdown(first));
const messy = /const MESSY_EXAMPLE = `([\s\S]*?)`;/.exec(html)[1];
const srv = spawn(process.execPath, [path.join(root, 'server', 'server.js')], { env: Object.assign({}, process.env, { SONGS_DIR: songs, CONFIG_DIR: config, PORT: String(port) }), stdio: ['ignore', 'pipe', 'inherit'] });
(async () => {
  await new Promise(ok => srv.stdout.once('data', ok));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await p.goto('http://127.0.0.1:' + port + '/');
  await p.waitForSelector('.song-row');
  const out = { listed: await p.locator('.song-row').allTextContents(), notice: await p.evaluate(() => document.querySelector('#notice').hidden), vaultBar: await p.evaluate(() => document.querySelector('#vault-bar').hidden) };
  // add a song from a messy paste
  await p.click('#nav-add');
  await p.fill('#paste', messy);
  await p.waitForFunction(() => !document.querySelector('#save').disabled);
  await p.click('#save');
  await p.waitForSelector('#sheet .ln');
  out.afterSave = { hash: await p.evaluate(() => location.hash), title: await p.textContent('.song-title') };
  const note = path.join(songs, 'Traditional', 'Wayfaring Stranger - Traditional.md');
  out.noteWritten = fs.existsSync(note) && fs.readFileSync(note, 'utf8').split('\n').slice(0, 8).join(' | ');
  // change key, favorite, then reload: settings come back from the server
  await p.click('button[aria-label="Lower the key one semitone"]'); await p.click('button[aria-label="Lower the key one semitone"]');
  await p.click('#fav');
  await p.waitForTimeout(1100);
  out.state = JSON.parse(fs.readFileSync(path.join(config, 'state.json'), 'utf8')).songs;
  await p.reload(); await p.waitForSelector('#sheet .ln');
  out.afterReload = { key: await p.textContent('#key-val'), fav: await p.textContent('#fav') };
  // a note dropped into the folder by hand shows up
  fs.mkdirSync(path.join(songs, 'Traditional'), { recursive: true });
  fs.writeFileSync(path.join(songs, 'Traditional', 'Shenandoah - Traditional.md'), '---\nartist: Traditional\nkey: D\n---\n```\n[Verse 1]\nD      G     D\nOh Shenandoah\n```\n');
  await p.click('#nav-songs'); await p.reload(); await p.waitForSelector('.song-row');
  out.afterDrop = await p.locator('.song-row .t').allTextContents();
  // offline: the service worker serves the saved copy
  out.sw = await p.evaluate(() => navigator.serviceWorker.ready.then(r => !!r.active));
  await p.reload(); await p.waitForSelector('.song-row');
  await ctx.setOffline(true);
  await p.reload(); await p.waitForSelector('.song-row', { timeout: 8000 });
  out.offline = await p.locator('.song-row .t').allTextContents();
  await p.click('.song-row >> nth=0'); await p.waitForSelector('#sheet .ln');
  out.offlineSongOpens = (await p.textContent('.song-title')) || '';
  await ctx.setOffline(false);
  // delete: the note leaves the vault folder and lands in config/deleted
  await p.reload(); await p.waitForSelector('#actions');
  await p.click('#actions >> text=Delete'); await p.click('text=Delete it');
  await p.waitForSelector('.song-row');
  out.deletedBin = fs.readdirSync(path.join(config, 'deleted')).map(f => f.replace(/^\d+ /, ''));
  console.log(JSON.stringify(out, null, 1), errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
  await browser.close();
})().then(() => { srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }, e => { srv.kill(); console.error(e); process.exit(1); });
