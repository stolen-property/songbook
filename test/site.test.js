// The standalone site build: every file it needs is there, it is told it has no server, and nothing points outside its own folder.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { FILES } = require('../server/shell');

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'songbook-build-'));
try {
  execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'build-site.js'), out], { stdio: 'ignore' });
  const has = f => fs.existsSync(path.join(out, f)) && fs.statSync(path.join(out, f)).size > 0;
  const index = fs.readFileSync(path.join(out, 'index.html'), 'utf8');

  Object.keys(FILES).concat('index.html').forEach(f => assert(has(f), 'missing from the build: ' + f));
  assert(/^<!doctype html><html lang="en"><head><meta charset="utf-8">/.test(index), 'a whole document, not a fragment');
  assert(index.indexOf('<title>Songbook</title>') > 0 && index.indexOf("Sean's Songbook</title>") < 0, 'the shared build carries a neutral name');
  const head = index.slice(0, index.indexOf('</head>'));
  assert(head.indexOf('window.SONGBOOK_STANDALONE=true;') > 0, 'told it is standalone');
  assert(head.indexOf('SONGBOOK_API') < 0, 'not told it has a server');
  assert(index.indexOf('navigator.serviceWorker.register("sw.js")') > 0);

  // GitHub Pages serves the site from a sub-folder, so every address has to be relative.
  const refs = Array.from(head.matchAll(/(?:href|src)="([^"]+)"/g)).map(m => m[1]);
  refs.filter(r => !/^https:\/\/fonts\.googleapis\.com\//.test(r)).forEach(r => { assert(!/^(\/|https?:)/.test(r), 'not relative: ' + r); assert(has(r), 'points at a missing file: ' + r); });
  const sw = fs.readFileSync(path.join(out, 'sw.js'), 'utf8');
  const keep = JSON.parse(/const keep = (\[[^\]]+\])/.exec(sw)[1].replace(/'/g, '"'));
  keep.forEach(u => { assert(!/^\//.test(u), 'service worker path not relative: ' + u); assert(u === './' || has(u), 'service worker keeps a missing file: ' + u); });
  const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.webmanifest'), 'utf8'));
  assert.strictEqual(manifest.start_url, '.'); assert.strictEqual(manifest.scope, '.');
  manifest.icons.forEach(i => assert(has(i.src), 'manifest icon missing: ' + i.src));
  assert(manifest.icons.some(i => i.sizes === '192x192') && manifest.icons.some(i => i.sizes === '512x512'), 'both icon sizes a phone asks for');

  // The starter songs are data inside a script tag: they must parse, and only the two public-domain songs may ship.
  const seedText = /window\.SONGBOOK_SEEDS=(\{.*?\});<\/script>/s.exec(index)[1];
  const seeds = JSON.parse(seedText);
  assert.deepStrictEqual(Object.keys(seeds).map(k => seeds[k].title + ' / ' + seeds[k].artist).sort(), ['Amazing Grace / John Newton', 'Wayfaring Stranger / Traditional']);
  assert(seedText.indexOf('<') < 0, 'nothing in the song data can close the script tag early');
  console.log('SITE BUILD TESTS PASSED');
} finally { fs.rmSync(out, { recursive: true, force: true }); }
