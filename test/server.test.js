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
  // a song sent from a web page keeps a link back to it in the note; anything that is not a plain web address is dropped
  const from = 'https://tabs.example.com/tab/some-band/plain-song-chords-123';
  r = await call('PUT', '/api/songs/sent-one', { title: 'Plain Song', artist: 'Some Band', key: 'G', body: '[Verse]\nG  C  D\nwords', shapes: [], source: from });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.data.song.source, from);
  const sentNote = path.join(songs, 'Some Band', 'Plain Song - Some Band.md');
  assert(fs.readFileSync(sentNote, 'utf8').split('\n').indexOf('source: "' + from + '"') > 0);
  r = await call('GET', '/api/songs');
  assert.strictEqual(Object.values(r.data.songs).find(x => x.title === 'Plain Song').source, from);
  assert.strictEqual(Object.values(r.data.songs).find(x => x.title === 'Shenandoah').source, '');
  r = await call('PUT', '/api/songs/sent-two', { title: 'Sly Song', artist: 'Some Band', key: 'G', body: '[Verse]\nG  C  D\nwords', shapes: [], source: 'javascript:alert(1)' });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.data.song.source, '');
  assert(!/source/.test(fs.readFileSync(path.join(songs, 'Some Band', 'Sly Song - Some Band.md'), 'utf8')));
  fs.rmSync(path.join(songs, 'Some Band'), { recursive: true });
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
  // ---- tab files beside a note ----
  const sid = 'john-newton-amazing-grace-my-chains-are-gone-john-newton', dir = path.join(songs, 'John Newton'), stem = 'Amazing Grace (My Chains Are Gone) - John Newton';
  const put = async (name, bytes, song) => { const x = await fetch(base + '/api/songs/' + (song || sid) + '/files/' + encodeURIComponent(name), { method: 'PUT', body: bytes }); return { status: x.status, data: await x.json() }; };
  const gp = Buffer.concat([Buffer.from('PK\u0003\u0004'), Buffer.alloc(3000, 7)]), pdf = Buffer.from('%PDF-1.4\n' + 'x'.repeat(500));
  r = await put('anything I like.GP', gp); assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.deepStrictEqual(r.data.song.files.map(f => [f.name, f.kind, f.size]), [[stem + '.gp', 'score', gp.length]]);
  r = await put('second.gp', gp); r = await put('music.pdf', pdf);
  assert.deepStrictEqual(r.data.song.files.map(f => f.name).sort(), [stem + ' (2).gp', stem + '.gp', stem + '.pdf']);
  const got = await fetch(base + '/api/songs/' + sid + '/files/' + encodeURIComponent(stem + '.gp'));
  assert(Buffer.from(await got.arrayBuffer()).equals(gp)); assert.strictEqual(got.headers.get('content-type'), 'application/octet-stream');
  // the wrong kind, the wrong contents, a song that is not there, and names that reach elsewhere
  assert.strictEqual((await put('run.exe', gp)).status, 415); assert.strictEqual((await put('fake.pdf', gp)).status, 415); assert.strictEqual((await put('empty.gp', '')).status, 415);
  assert.strictEqual((await put('a.gp', gp, 'nobody')).status, 404);
  for (const bad of ['../../config/state.json', '..%2f..%2fconfig%2fstate.json', 'Amazing Grace.md', stem + '.md']) assert.strictEqual((await fetch(base + '/api/songs/' + sid + '/files/' + encodeURIComponent(bad))).status, 404, bad);
  assert.strictEqual((await fetch(base + '/api/songs/' + sid + '/files/' + encodeURIComponent('../x.gp'), { method: 'DELETE' })).status, 404);
  // renaming the song takes its files along; taking one off moves it to the deleted folder
  r = await call('GET', '/api/songs');
  r = await call('PUT', '/api/songs/' + sid, Object.assign({}, r.data.songs[sid], { artist: 'J. Newton' }));
  assert(!fs.existsSync(dir), 'the old folder is empty and gone');
  assert.deepStrictEqual(fs.readdirSync(path.join(songs, 'J. Newton')).sort(), ['Amazing Grace (My Chains Are Gone) - J. Newton (2).gp', 'Amazing Grace (My Chains Are Gone) - J. Newton.gp', 'Amazing Grace (My Chains Are Gone) - J. Newton.md', 'Amazing Grace (My Chains Are Gone) - J. Newton.pdf']);
  const nid = r.data.id;
  r = await call('DELETE', '/api/songs/' + nid + '/files/' + encodeURIComponent('Amazing Grace (My Chains Are Gone) - J. Newton (2).gp'));
  assert.strictEqual(r.data.song.files.length, 2);
  const binned = () => fs.readdirSync(path.join(config, 'deleted')).filter(f => /Newton/.test(f));
  assert.strictEqual(binned().length, 1);
  r = await call('DELETE', '/api/songs/' + nid); assert.strictEqual(r.status, 200);
  assert.strictEqual(binned().length, 4); assert(!fs.existsSync(path.join(songs, 'J. Newton')));
  // ---- My Chords ----
  r = await call('GET', '/api/songs'); assert.strictEqual(r.data.chords, '');
  const [c1, c2] = await Promise.all([{ inst: 'guitar', tuning: 'Drop D', name: 'G', frets: '5 x 0 0 0 3' }, { inst: 'ukulele', name: 'C', frets: [0, 0, 0, 3] }].map(shape => call('POST', '/api/chords', { op: 'add', shape })));
  assert.strictEqual(c1.status, 200); assert.strictEqual(c2.status, 200);
  const book = path.join(songs, '_My Chords.md');
  assert(/G +5 x 0 0 0 3/.test(fs.readFileSync(book, 'utf8')) && /C +0 0 0 3/.test(fs.readFileSync(book, 'utf8')), 'two saves at once both land');
  fs.appendFileSync(book, '\nMy own words stay put.\n');
  r = await call('POST', '/api/chords', { op: 'remove', shape: { inst: 'ukulele', name: 'C', frets: '0003' } });
  assert(!/0 0 0 3\n/.test(r.data.chords.split('Ukulele')[1]) && /My own words stay put/.test(fs.readFileSync(book, 'utf8')));
  assert.strictEqual((await call('POST', '/api/chords', { op: 'add', shape: { name: 'nope', frets: '1' } })).status, 400);
  r = await call('GET', '/api/songs'); assert(!Object.values(r.data.songs).some(x => /My Chords/.test(x.title)), 'the chord note is not a song'); assert(/5 x 0 0 0 3/.test(r.data.chords));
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
  // a healthy setup reports no problems, deleted notes carry a readable date, and no drafts are left behind
  r = await call('GET', '/api/health'); assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.data.problems, []);
  r = await call('GET', '/api/songs'); assert.deepStrictEqual(r.data.problems, []);
  assert(fs.readdirSync(path.join(config, 'deleted')).some(f => /^\d{4}-\d\d-\d\d \d{6} Shenandoah - Traditional\.md$/.test(f)));
  const everything = fs.readdirSync(songs, { recursive: true }).map(String);
  assert(everything.length > 0 && everything.every(f => !path.basename(f).startsWith('.songbook-')), 'draft left behind: ' + everything.join(', '));
  await permissions();
  console.log('SERVER TESTS PASSED');
})().then(() => { srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }, e => { srv.kill(); console.error(e); process.exit(1); });

// Wrong owner on a folder is the likeliest setup mistake on Unraid. Folder permissions do not bind root,
// so this part needs to start as root and run the server as another user; otherwise it is skipped.
async function permissions() {
  if (!process.getuid || process.getuid() !== 0) { console.log('  (permission cases skipped: not running as root)'); return; }
  const USER = 65534;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'songbook-perm-'));
  fs.chmodSync(root, 0o755);
  const note = '---\ntitle: Shenandoah\nartist: Traditional\nkey: D\n---\n```chords\nD      G\nOh Shenandoah\n```\n';
  const newSong = { title: 'Amazing Grace', artist: 'John Newton', key: 'G', body: 'G     C\nAmazing grace' };
  const run = async (name, lockSongs, lockConfig, check) => {
    const dir = path.join(root, name), s = path.join(dir, 'songs'), c = path.join(dir, 'config'), port = 20000 + Math.floor(Math.random() * 2000);
    fs.mkdirSync(path.join(s, 'Traditional'), { recursive: true }); fs.mkdirSync(c, { recursive: true });
    fs.writeFileSync(path.join(s, 'Traditional', 'Shenandoah - Traditional.md'), note);
    for (const [d, locked] of [[s, lockSongs], [c, lockConfig]]) if (!locked) fs.cpSync(d, d + '.own', { recursive: true }), fs.rmSync(d, { recursive: true }), fs.renameSync(d + '.own', d), chownAll(d, USER);
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], { uid: USER, gid: USER, env: Object.assign({}, process.env, { SONGS_DIR: s, CONFIG_DIR: c, PORT: String(port) }), stdio: ['ignore', 'pipe', 'pipe'] });
    let log = ''; child.stderr.on('data', d => { log += d; });
    await new Promise(ok => child.stdout.once('data', ok));
    const go = async (method, url, body) => { const r = await fetch('http://127.0.0.1:' + port + url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, data: await r.json().catch(() => null) }; };
    try { await check(go, s, c, () => log); } finally { child.kill(); }
  };
  const id = 'traditional-shenandoah-traditional', shen = ['Traditional', 'Shenandoah - Traditional.md'];
  // settings folder not writable: songs still save, settings are refused out loud, and nothing is deleted
  await run('config-locked', false, true, async (go, s, c, log) => {
    let r = await go('GET', '/api/health'); assert.strictEqual(r.status, 503); assert.deepStrictEqual(r.data.problems, ['settings_readonly']);
    assert((await go('GET', '/api/songs')).data.songs[id]);
    r = await go('PATCH', '/api/songs/' + id + '/state', { fav: true }); assert.strictEqual(r.status, 500); assert.strictEqual(r.data.error, 'settings_readonly');
    r = await go('PUT', '/api/songs/new', newSong); assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.data.problems, ['settings_readonly']);
    assert(fs.existsSync(path.join(s, 'John Newton', 'Amazing Grace - John Newton.md')));
    r = await go('DELETE', '/api/songs/' + id); assert.strictEqual(r.status, 500); assert.strictEqual(r.data.error, 'settings_readonly');
    assert(fs.existsSync(path.join(s, ...shen)), 'a note must not be removed when it cannot be kept in the deleted folder');
    assert(/SETUP PROBLEM: The settings folder/.test(log()));
  });
  // songs folder not writable: reading works, every change is refused with a reason, and no stray copies appear
  await run('songs-locked', true, false, async (go, s, c, log) => {
    let r = await go('GET', '/api/health'); assert.strictEqual(r.status, 503); assert.deepStrictEqual(r.data.problems, ['songs_readonly']);
    assert((await go('GET', '/api/songs')).data.songs[id]);
    r = await go('PUT', '/api/songs/new', newSong); assert.strictEqual(r.status, 500); assert.strictEqual(r.data.error, 'songs_readonly');
    r = await go('DELETE', '/api/songs/' + id); assert.strictEqual(r.status, 500); assert.strictEqual(r.data.error, 'songs_readonly');
    assert(fs.existsSync(path.join(s, ...shen)));
    const bin = path.join(c, 'deleted'); assert(!fs.existsSync(bin) || fs.readdirSync(bin).length === 0, 'a refused delete must not leave a copy behind');
    r = await go('PATCH', '/api/songs/' + id + '/state', { fav: true }); assert.strictEqual(r.status, 200);
    assert(/SETUP PROBLEM: The songs folder/.test(log()));
  });
  fs.rmSync(root, { recursive: true, force: true });
}
function chownAll(p, id) { fs.chownSync(p, id, id); if (fs.statSync(p).isDirectory()) for (const f of fs.readdirSync(p)) chownAll(path.join(p, f), id); }
