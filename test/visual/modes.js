// Exercises the Acoustic and Electric views in Chromium and writes screenshots next to this file.
const { chromium } = require('playwright');
const fs = require('fs');
const dir = process.argv[2] || __dirname + '/../../src';
const pageHtml = fs.readFileSync(dir + '/songbook.html', 'utf8');
const chordsJs = fs.readFileSync(dir + '/chords.js', 'utf8');
const seeds = JSON.parse(fs.readFileSync(__dirname + '/seeds.json', 'utf8'));
const doc = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' + pageHtml + '</body></html>';
(async () => {
  const browser = await chromium.launch();
  async function run(name, opts, hash, act) {
    const ctx = await browser.newContext({ viewport: opts.viewport, colorScheme: opts.scheme, deviceScaleFactor: 1, hasTouch: !!opts.touch });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.route('http://songbook.test/**', r => r.request().url().endsWith('chords.js') ? r.fulfill({ body: chordsJs, contentType: 'text/javascript' }) : r.fulfill({ body: doc, contentType: 'text/html; charset=utf-8' }));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(s => { try { if (!localStorage.getItem('songbook.songs.v1')) { localStorage.setItem('songbook.songs.v1', s); localStorage.setItem('songbook.charts', '1'); localStorage.setItem('songbook.panel', '1'); } } catch (e) {} }, JSON.stringify(seeds));
    await page.goto('http://songbook.test/' + hash);
    await page.waitForTimeout(300);
    const info = await act(page);
    await page.waitForTimeout(900);
    const over = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    console.log(name, JSON.stringify(over), errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no errors');
    console.log(JSON.stringify(info, null, 1));
    await page.screenshot({ path: __dirname + '/' + name + '.png', fullPage: true });
    await ctx.close();
  }
  const snap = p => p.evaluate(() => ({
    now: document.querySelector('#now').textContent,
    note: document.querySelector('#mode-note').hidden ? null : document.querySelector('#mode-note').textContent,
    firstLine: document.querySelector('#sheet pre').textContent.split('\n')[0],
    style: document.querySelector('#t-simple').textContent + '=' + document.querySelector('#t-simple').getAttribute('aria-pressed'),
    waysHidden: document.querySelector('#ways-grp').hidden,
    capo: document.querySelector('#capo-cap').textContent,
    charts: Array.from(document.querySelectorAll('#extras .chart')).map(c => c.querySelector('.chart-n').textContent + (c.querySelector('.chart-sub').textContent ? ' (' + c.querySelector('.chart-sub').textContent + ')' : '') + ' ' + (c.querySelector('svg') ? c.querySelector('svg').getAttribute('aria-label').replace(/^.*low to high /, '') : '-')),
    notes: document.querySelector('#notes').value, notesLabel: document.querySelector('#notes-sum').textContent
  }));
  await run('modes-electric-desktop', { viewport: { width: 1280, height: 900 }, scheme: 'light' }, '#song-wayfaring-stranger-traditional', async p => {
    const out = {};
    out.acoustic = await snap(p);
    await p.click('#t-simple'); out.acousticSimple = await snap(p);
    await p.click('.fret[data-fret="2"]'); out.acousticCapo2 = (await snap(p)).now;
    await p.click('#notes-sum'); await p.fill('#notes', 'Down down up, up down up'); 
    await p.click('.modes button[data-mode="electric"]'); out.electric = await snap(p);
    await p.click('#notes-sum'); await p.fill('#notes', 'Bridge pickup, light crunch');
    await p.click('#t-simple'); out.electricPower = await snap(p);
    await p.click('.modes button[data-mode="acoustic"]'); const back = await snap(p); out.backToAcoustic = { now: back.now, notes: back.notes, capo: back.capo, style: back.style };
    await p.click('.modes button[data-mode="electric"]');
    await p.waitForTimeout(900);
    out.stored = await p.evaluate(() => JSON.parse(localStorage.getItem('songbook.songs.v1'))['wayfaring-stranger-traditional'].my);
    return out;
  });
  await run('modes-acoustic-phone-dark', { viewport: { width: 390, height: 844 }, scheme: 'dark', touch: true }, '#song-amazing-grace-john-newton', async p => {
    await p.click('button[aria-label="Lower the key one semitone"]'); await p.click('button[aria-label="Lower the key one semitone"]');
    await p.click('#t-simple');
    return { simple: await snap(p) };
  });
  await browser.close();
})();
