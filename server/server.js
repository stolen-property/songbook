#!/usr/bin/env node
'use strict';
// Songbook server. Serves the page and keeps every song as a Markdown note in a folder,
// normally the "Guitar Chords" folder of an Obsidian vault. No database and no dependencies.
//
//   SONGS_DIR   folder that holds the notes, one sub-folder per artist   (default /songs)
//   CONFIG_DIR  where play settings and deleted notes are kept           (default /config)
//   PORT        port to listen on                                        (default 8080)

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const SONGS = path.resolve(process.env.SONGS_DIR || '/songs');
const CONFIG = path.resolve(process.env.CONFIG_DIR || '/config');
const PORT = Number(process.env.PORT) || 8080;
const APP = path.resolve(__dirname, '..', 'src');
const PREFIX = 'Guitar Chords/';

const PAGE = fs.readFileSync(path.join(APP, 'songbook.html'), 'utf8');
// The page's song engine is plain JavaScript, so the server runs the same code to read and write notes.
const E = new Function(PAGE.split('/*ENGINE-START*/')[1].split('/*ENGINE-END*/')[0] + '\nreturn Engine;')();

// ---- the page, wrapped as a full document ----
function shell() {
  const title = (/<title>([^<]*)<\/title>/.exec(PAGE) || [])[1] || 'Songbook';
  const fonts = (/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/.exec(PAGE) || [''])[0];
  const body = PAGE.replace(/<title>[^<]*<\/title>/, '').replace(fonts, '');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<title>' + title + '</title><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml">'
    + '<meta name="theme-color" content="#1D4ED8">' + fonts
    + '<style>:root{color-scheme:light;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}'
    + 'body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>'
    + '<script>window.SONGBOOK_API="api";</script></head><body>' + body
    + '<script>if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(function(){});</script></body></html>';
}
const STATIC = {
  '/chords.js': 'text/javascript', '/pdf.min.js': 'text/javascript', '/pdf.worker.min.js': 'text/javascript',
  '/sw.js': 'text/javascript', '/manifest.webmanifest': 'application/manifest+json', '/icon.svg': 'image/svg+xml'
};

// ---- play settings: key, capo, notes and favorites per note, kept outside the vault ----
const STATE_FILE = path.join(CONFIG, 'state.json');
let state = { version: 1, songs: {} };
try { const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); if (saved && saved.songs) state = saved; } catch (e) { /* first run */ }
let saving = Promise.resolve();
function saveState() {
  const run = saving.then(async () => {
    await fsp.mkdir(CONFIG, { recursive: true });
    await fsp.writeFile(STATE_FILE + '.tmp', JSON.stringify(state, null, 1));
    await fsp.rename(STATE_FILE + '.tmp', STATE_FILE);
  });
  saving = run.catch(() => {});   // one failed save must not block the next
  return run;
}

// ---- setup problems: a wrong folder mapping or wrong owner, reported to the page instead of failing quietly ----
async function canWrite(dir) {
  try { await fsp.access(dir, fs.constants.W_OK | fs.constants.X_OK); return true; } catch (e) { return false; }
}
async function problems() {
  const out = [];
  const songs = await fsp.stat(SONGS).catch(() => null);
  if (!songs || !songs.isDirectory()) out.push('songs_missing');
  else if (!(await canWrite(SONGS))) out.push('songs_readonly');
  await fsp.mkdir(CONFIG, { recursive: true }).catch(() => {});
  if (!(await canWrite(CONFIG))) out.push('settings_readonly');
  return out;
}
const DENIED = ['EACCES', 'EPERM', 'EROFS'];
// Turns a file-system refusal into a code the page can explain.
async function explain(e) {
  if (e.status) return e;
  if (DENIED.indexOf(e.code) >= 0) {
    // A move between the two folders names both, so ask which folder is actually the unwritable one.
    const touchesConfig = [e.path, e.dest].some(x => String(x || '').indexOf(CONFIG) === 0);
    const bad = await problems();
    return fail(500, touchesConfig && bad.indexOf('settings_readonly') >= 0 ? 'settings_readonly' : 'songs_readonly');
  }
  if (e.code === 'ENOSPC') return fail(507, 'disk_full');
  return e;
}

// ---- reading the notes ----
const parsed = new Map();   // note path -> { mtimeMs, song }
async function walk(dir, out) {
  for (const ent of await fsp.readdir(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.') || ent.name.startsWith('_')) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) await walk(full, out);
    else if (/\.md$/i.test(ent.name)) out.push(full);
  }
  return out;
}
async function library() {
  const files = (await walk(SONGS, []).catch(() => [])).sort();
  const songs = {}, seen = new Set();
  for (const file of files) {
    const rel = path.relative(SONGS, file).split(path.sep).join('/');
    seen.add(rel);
    const st = await fsp.stat(file);
    let hit = parsed.get(rel);
    if (!hit || hit.mtimeMs !== st.mtimeMs) {
      const c = E.clean(await fsp.readFile(file, 'utf8'), { filename: path.basename(file) });
      const folder = rel.indexOf('/') > 0 ? rel.split('/')[0] : '';
      hit = { mtimeMs: st.mtimeMs, song: {
        title: c.meta.title || path.basename(file).replace(/\.md$/i, ''),
        artist: c.meta.artist || (folder && folder !== 'Unknown artist' ? folder : ''),
        key: c.meta.key || '', capo: c.meta.capo || 0, tuning: c.meta.tuning || 'standard', tuningText: c.meta.tuningText || '',
        bpm: c.meta.bpm || null, pasteShift: c.meta.pasteShift || 0, body: c.body, shapes: c.shapes,
        rev: Math.round(st.mtimeMs), createdAt: Math.round(st.birthtimeMs || st.mtimeMs), updatedAt: Math.round(st.mtimeMs), path: rel
      } };
      parsed.set(rel, hit);
    }
    const base = E.slug(rel.replace(/\.md$/i, '')) || 'song';
    let id = base, n = 2;
    while (songs[id]) id = base + '-' + n++;
    const st2 = state.songs[rel] || {};
    songs[id] = Object.assign({}, hit.song, { my: st2.my || E.defaultMy(hit.song), fav: !!st2.fav });
  }
  for (const rel of Array.from(parsed.keys())) if (!seen.has(rel)) parsed.delete(rel);
  return songs;
}

// ---- writing a note ----
function fail(status, code) { const e = new Error(code); e.status = status; e.code = code; return e; }
const text = (v, max) => String(v == null ? '' : v).slice(0, max);
const whole = (v, lo, hi) => { const n = parseInt(v, 10); return isNaN(n) ? lo : Math.max(lo, Math.min(hi, n)); };
function tidy(input) {
  const tuning = ['standard', 'half', 'whole', 'custom'].indexOf(input.tuning) >= 0 ? input.tuning : 'standard';
  const shapes = (Array.isArray(input.shapes) ? input.shapes : []).slice(0, 60).map(s => ({
    name: text(s && s.name, 20),
    frets: (Array.isArray(s && s.frets) ? s.frets : []).slice(0, 6).map(f => (f === 'x' ? 'x' : whole(f, 0, 24)))
  })).filter(s => s.name && s.frets.length === 6);
  return {
    title: text(input.title, 200).trim(), artist: text(input.artist, 200).trim(), key: text(input.key, 8),
    capo: whole(input.capo, 0, 11), tuning: tuning, tuningText: tuning === 'custom' ? text(input.tuningText, 60) : '',
    bpm: whole(input.bpm, 0, 300) || null, pasteShift: whole(input.pasteShift || 0, -11, 11), body: text(input.body, 200000), shapes: shapes
  };
}
function within(rel) {
  const full = path.resolve(SONGS, rel);
  if (!full.startsWith(SONGS + path.sep)) throw fail(400, 'bad_path');
  return full;
}
async function putSong(id, input, replace) {
  const song = tidy(input || {});
  if (!song.title || !song.body.trim()) throw fail(400, 'bad_song');
  const rel = E.vaultPath(song).slice(PREFIX.length);
  const target = within(rel);
  const before = (await library())[id];
  const old = before ? before.path : null;
  if (old !== rel && fs.existsSync(target) && !replace) throw fail(409, 'exists');
  await fsp.mkdir(path.dirname(target), { recursive: true });
  // Written beside the note and renamed into place, so Obsidian never sees half a note.
  const draft = path.join(path.dirname(target), '.songbook-' + process.pid + '-' + Date.now() + '.tmp');
  try {
    await fsp.writeFile(draft, E.toMarkdown(song), { mode: 0o644 });
    await fsp.rename(draft, target);
  } catch (e) { await fsp.rm(draft, { force: true }).catch(() => {}); throw e; }
  if (old && old !== rel) {
    // Title or artist changed: the note moves, and its play settings move with it.
    await fsp.rm(within(old), { force: true });
    await fsp.rmdir(path.dirname(within(old))).catch(() => {});   // only goes if it is now empty
    if (state.songs[old]) { state.songs[rel] = state.songs[old]; delete state.songs[old]; }
  }
  const keep = state.songs[rel] || {};
  if (input.my && typeof input.my === 'object' && JSON.stringify(input.my).length < 10000) keep.my = input.my;
  if (typeof input.fav === 'boolean') keep.fav = input.fav;
  state.songs[rel] = keep;
  await saveState().catch(e => console.error('could not save play settings:', e.message));
  const after = await library();
  const newId = Object.keys(after).find(k => after[k].path === rel);
  return { id: newId, song: after[newId], problems: await problems() };
}
async function patchState(id, input) {
  const song = (await library())[id];
  if (!song) throw fail(404, 'not_found');
  const keep = state.songs[song.path] || {};
  if (input && input.my && typeof input.my === 'object' && JSON.stringify(input.my).length < 10000) keep.my = input.my;
  if (input && typeof input.fav === 'boolean') keep.fav = input.fav;
  state.songs[song.path] = keep;
  await saveState();
  return { ok: true };
}
const two = n => String(n).padStart(2, '0');
const stamp = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());
async function deleteSong(id) {
  const song = (await library())[id];
  if (!song) throw fail(404, 'not_found');
  // Nothing is destroyed: the note is moved out of the vault into the config folder.
  const bin = path.join(CONFIG, 'deleted');
  await fsp.mkdir(bin, { recursive: true });
  const from = within(song.path), to = path.join(bin, stamp(new Date()) + ' ' + path.basename(song.path));
  try { await fsp.rename(from, to); }
  catch (e) {
    if (e.code !== 'EXDEV') throw e;   // the two folders are separate mounts in Docker, so copy then remove
    await fsp.copyFile(from, to);
    try { await fsp.rm(from); } catch (e2) { await fsp.rm(to, { force: true }).catch(() => {}); throw e2; }
  }
  await fsp.rmdir(path.dirname(from)).catch(() => {});
  delete state.songs[song.path];
  await saveState();
  return { ok: true };
}

// ---- http ----
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => { size += c.length; if (size > 1e6) { reject(fail(413, 'too_large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(fail(400, 'bad_json')); } });
    req.on('error', reject);
  });
}
function send(res, status, type, body, cache) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': cache || 'no-cache', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
const json = (res, status, data) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(data));

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const m = /^\/api\/songs\/([^/]+)(\/state)?$/.exec(p);
  if (p === '/api/health') {
    const bad = await problems();
    return json(res, bad.length ? 503 : 200, { ok: !bad.length, songs: Object.keys(await library()).length, folder: SONGS, problems: bad });
  }
  if (p === '/api/songs' && req.method === 'GET') return json(res, 200, { songs: await library(), problems: await problems() });
  if (m) {
    const id = decodeURIComponent(m[1]);
    if (m[2] && req.method === 'PATCH') return json(res, 200, await patchState(id, await readJson(req)));
    if (!m[2] && req.method === 'PUT') return json(res, 200, await putSong(id, await readJson(req), url.searchParams.get('replace') === '1'));
    if (!m[2] && req.method === 'DELETE') return json(res, 200, await deleteSong(id));
    throw fail(405, 'method_not_allowed');
  }
  if (p.indexOf('/api/') === 0) throw fail(404, 'not_found');
  if (req.method !== 'GET' && req.method !== 'HEAD') throw fail(405, 'method_not_allowed');
  if (p === '/' || p === '/index.html') return send(res, 200, 'text/html; charset=utf-8', shell());
  if (STATIC[p]) return send(res, 200, STATIC[p], await fsp.readFile(path.join(APP, p.slice(1))), p === '/sw.js' ? 'no-cache' : 'public, max-age=3600');
  throw fail(404, 'not_found');
}

// Outside Docker a missing folder is simply made; inside Docker both folders are mounts and always exist.
for (const dir of [SONGS, CONFIG]) { try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* reported by problems() */ } }

const server = http.createServer((req, res) => {
  handle(req, res).catch(async err => {
    const e = await explain(err);
    if (!e.status) console.error(req.method, req.url, e);
    else if (e !== err) console.error(req.method, req.url, e.code + ':', err.message);
    if (!res.headersSent) json(res, e.status || 500, { error: e.code || 'server_error' });
  });
});
const SAY = {
  songs_missing: 'The songs folder ' + SONGS + ' does not exist. Check the folder mapping.',
  songs_readonly: 'The songs folder ' + SONGS + ' is not writable by this user, so songs cannot be added or changed. Check the folder mapping and its owner.',
  settings_readonly: 'The settings folder ' + CONFIG + ' is not writable by this user, so key, capo, notes and favorites will not be kept. Check its owner.'
};
server.listen(PORT, async () => {
  console.log('Songbook listening on port ' + PORT + ', notes in ' + SONGS + ', settings in ' + CONFIG);
  (await problems()).forEach(k => console.error('SETUP PROBLEM: ' + SAY[k]));
});
process.on('SIGTERM', () => server.close(() => process.exit(0)));
