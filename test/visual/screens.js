const { chromium } = require('playwright');
const fs = require('fs');
const dir = process.argv[2] || __dirname + '/../../src';
const page_html = fs.readFileSync(dir + '/songbook.html', 'utf8');
const chords_js = fs.readFileSync(dir + '/chords.js', 'utf8');
const seeds = JSON.parse(fs.readFileSync(__dirname + '/seeds.json', 'utf8'));
const doc = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' + page_html + '</body></html>';
(async () => {
  const browser = await chromium.launch();
  async function run(name, opts, hash, act) {
    const ctx = await browser.newContext({ viewport: opts.viewport, colorScheme: opts.scheme, deviceScaleFactor: 1, hasTouch: !!opts.touch });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.route('http://songbook.test/**', r => r.request().url().endsWith('chords.js') ? r.fulfill({ body: chords_js, contentType: 'text/javascript' }) : r.fulfill({ body: doc, contentType: 'text/html; charset=utf-8' }));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(s => { try { if (!localStorage.getItem('songbook.songs.v1')) { localStorage.setItem('songbook.songs.v1', s); localStorage.setItem('songbook.charts', '1'); localStorage.setItem('songbook.scales', '1'); } } catch (e) {} }, JSON.stringify(seeds));
    await page.goto('http://songbook.test/' + hash);
    await page.waitForTimeout(300);
    const info = act ? await act(page) : null;
    await page.waitForTimeout(200);
    const over = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, charts: document.querySelectorAll('#extras .chart').length, pop: !document.querySelector('#pop').hidden, popText: document.querySelector('#pop').textContent }));
    console.log(name, JSON.stringify(over), info ? JSON.stringify(info) : '', errs.filter(e => !/ERR_FAILED/.test(e)).length ? 'ERRORS: ' + errs.join(' | ') : 'no errors');
    await page.screenshot({ path: __dirname + '/' + name + '.png', fullPage: true });
    await ctx.close();
  }
  await run('f-charts-desktop-light', { viewport: { width: 1280, height: 1000 }, scheme: 'light' }, '#song-wayfaring-stranger-traditional', async p => {
    await p.hover('#sheet .ch >> nth=6'); await p.waitForTimeout(100);
    const hovered = await p.evaluate(() => ({ pop: !document.querySelector('#pop').hidden, pinned: document.querySelector('#pop').classList.contains('pinned') }));
    await p.click('#sheet .ch >> nth=6');
    await p.click('#pop .chart-nav button >> nth=1');
    await p.click('.chipbtn >> nth=3');
    return { hovered, after: await p.evaluate(() => document.querySelector('#pop .chart-nav span').textContent) };
  });
  await run('g-charts-phone-dark', { viewport: { width: 390, height: 844 }, scheme: 'dark', touch: true }, '#song-amazing-grace-john-newton', async p => {
    await p.click('#panel > summary'); await p.click('.fret[data-fret="2"]'); await p.click('#panel > summary');
    await p.tap('#sheet .ch >> nth=2');
    return {};
  });
  await browser.close();
})();
