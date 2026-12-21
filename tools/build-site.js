#!/usr/bin/env node
'use strict';
// Builds the standalone songbook: a folder of static files that runs with no server.
// Songs are kept on each person's own device. Host the folder anywhere that serves HTTPS.
//
//   node tools/build-site.js [output folder, default dist]
const fs = require('fs');
const path = require('path');
const { shell, inline, FILES } = require('../server/shell');

const root = path.join(__dirname, '..'), src = path.join(root, 'src');
const out = path.resolve(process.argv[2] || path.join(root, 'dist'));
const TITLE = 'Songbook';

const page = fs.readFileSync(path.join(src, 'songbook.html'), 'utf8');
// Two public-domain songs shown on a first visit, so the page is not empty.
const examples = JSON.parse(fs.readFileSync(path.join(src, 'examples.json'), 'utf8'));
const boot = 'window.SONGBOOK_STANDALONE=true;window.SONGBOOK_TITLE=' + inline(TITLE) + ';window.SONGBOOK_SEEDS=' + inline(examples) + ';';

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), shell(page, { boot: boot, title: TITLE }));
Object.keys(FILES).forEach(name => fs.copyFileSync(path.join(src, name), path.join(out, name)));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
fs.cpSync(path.join(root, 'licenses'), path.join(out, 'licenses'), { recursive: true });   // the music font, sounds and tab engine ask to travel with theirs

const size = fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0);
console.log('Built ' + fs.readdirSync(out).length + ' files, ' + Math.round(size / 1024) + ' KB, in ' + out);
