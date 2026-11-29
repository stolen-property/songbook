// Starts the real server against a temporary folder and checks the note round trip.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'songbook-'));
const songs = path.join(tmp, 'Guitar Chords'), config = path.join(tmp, 'config'), port = 18000 + Math.floor(Math.random() * 2000);
fs.mkdirSync(path.join(songs, 'Traditional'), { recursive: true });
// a note in the older hand-made style: bare code fence, no title in the properties
fs.writeFileSync(path.join(songs, 'Traditional', 'Shenandoah - Traditional.md'),
  '---\nartist: Traditional\nkey: D\ncapo: none\ntuning: standard\ntags: [song]\n---\n```\n[Verse 1]\nD                  G         D\nOh Shenandoah, I long to hear you\n```\n');
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], { env: Object.assign({}, process.env, { SONGS_DIR: songs, CONFIG_DIR: config, PORT: String(port) }), stdio: ['ignore', 'pipe', 'inherit'] });
const base = 'http://127.0.0.1:' + port;
const call = async (method, url, body) => { const r = await fetch(base + url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, data: await r.json().catch(() => null) }; };
(async () => {
  await new Promise(ok => srv.stdout.once('data', ok));
  let r = await call('GET', '/api/songs');
  let ids = Object.keys(r.data.songs);
  assert.deepStrictEqual(ids, ['traditional-shenandoah-traditional']);
  const old = r.data.songs[ids[0]];
  assert.strictEqual(old.title, 'Shenandoah'); assert.strictEqual(old.artist, 'Traditional'); assert.strictEqual(old.key, 'D');
  assert.strictEqual(old.body, '[Verse 1]\nD                  G         D\nOh Shenandoah, I long to hear you');
  assert.deepStrictEqual(old.my, { shift: 0, capo: 0, tuneDown: 0 });
  // add a song
  const body = '[Verse 1]\nG              G7       C         G\nAmazing grace, how sweet the sound';
  r = await call('PUT', '/api/songs/new-one', { title: 'Amazing Grace', artist: 'John Newton', key: 'G', capo: 0, tuning: 'standard', bpm: 80, body, shapes: [], my: { shift: -2, capo: 3, tuneDown: 0 } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.data.id, 'john-newton-amazing-grace-john-newton'); assert.strictEqual(r.data.song.my.shift, -2);
  const note = path.join(songs, 'John Newton', 'Amazing Grace - John Newton.md');
  const written = fs.readFileSync(note, 'utf8'); if (process.env.DEBUG) console.log(JSON.stringify(written));
  assert(written.startsWith('---\ntitle: Amazing Grace\nartist: John Newton\nkey: G\ncapo: none\ntuning: standard\nbpm: 80\ntags: [song]\n---\n\n```chords\n' + body + '\n```'));
  assert.strictEqual(fs.statSync(note).mode & 0o777, 0o644);
  // a second song with the same title and artist is refused, not overwritten
  r = await call('PUT', '/api/songs/another', { title: 'Amazing Grace', artist: 'John Newton', body: 'different' });
  assert.strictEqual(r.status, 409); assert.strictEqual(r.data.error, 'exists'); assert.strictEqual(fs.readFileSync(note, 'utf8'), written);
  // play settings and favorite
  const id = 'john-newton-amazing-grace-john-newton';
  r = await call('PATCH', '/api/songs/' + id + '/state', { my: { shift: -3, capo: 0, tuneDown: 0, mode: 'electric' }, fav: true });
  assert.strictEqual(r.status, 200);
  r = await call('GET', '/api/songs');
  assert.strictEqual(r.data.songs[id].my.mode, 'electric'); assert.strictEqual(r.data.songs[id].fav, true);
  // rename through the app: the note moves and the settings follow
  r = await call('PUT', '/api/songs/' + id, Object.assign({}, r.data.songs[id], { title: 'Amazing Grace (My Chains Are Gone)' }));
  assert.strictEqual(r.status, 200);
  assert(!fs.existsSync(note)); assert(fs.existsSync(path.join(songs, 'John Newton', 'Amazing Grace (My Chains Are Gone) - John Newton.md')));
  assert.strictEqual(r.data.song.my.shift, -3); assert.strictEqual(r.data.song.fav, true);
  // a note edited outside the app is picked up
  const shen = path.join(songs, 'Traditional', 'Shenandoah - Traditional.md');
  fs.writeFileSync(shen, fs.readFileSync(shen, 'utf8').replace('key: D', 'key: E'));
  fs.utimesSync(shen, new Date(), new Date(Date.now() + 5000));
  r = await call('GET', '/api/songs');
  assert.strictEqual(r.data.songs['traditional-shenandoah-traditional'].key, 'E');
  // delete moves the note out of the vault instead of erasing it
  r = await call('DELETE', '/api/songs/traditional-shenandoah-traditional');
  assert.strictEqual(r.status, 200); assert(!fs.existsSync(shen)); assert(!fs.existsSync(path.dirname(shen)));
  assert.strictEqual(fs.readdirSync(path.join(config, 'deleted')).length, 1);
  // bad input and paths
  assert.strictEqual((await call('PUT', '/api/songs/x', { title: '', body: 'x' })).status, 400);
  assert.strictEqual((await call('PUT', '/api/songs/x', { title: '../../etc/passwd', artist: '..', body: 'x' })).status, 200);
  assert(fs.existsSync(path.join(songs, 'Unknown artist', '....etcpasswd.md')) || fs.readdirSync(songs).every(d => !d.startsWith('..')));
  assert(!fs.existsSync(path.join(tmp, 'etc')));
  // the page
  const page = await (await fetch(base + '/')).text();
  assert(page.startsWith('<!doctype html>') && page.includes('window.SONGBOOK_API="api"') && page.includes('<title>'));
  assert.strictEqual((await fetch(base + '/chords.js')).status, 200); assert.strictEqual((await fetch(base + '/sw.js')).status, 200);
  assert.strictEqual((await fetch(base + '/server/server.js')).status, 404);
  console.log('SERVER TESTS PASSED');
})().then(() => { srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }, e => { srv.kill(); console.error(e); process.exit(1); });
