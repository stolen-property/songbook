// Exercises wrapping, favorites, the metronome button, suggested notes and PDF import in Chromium.
const { chromium } = require('playwright');
const fs = require('fs');
const dir = process.argv[2] || __dirname + '/../../src';
const read = f => fs.readFileSync(dir + '/' + f, 'utf8');
const seeds = JSON.parse(fs.readFileSync(__dirname + '/seeds.json', 'utf8'));
const doc = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' + read('songbook.html') + '</body></html>';
const sheet = `Shenandoah Chords by Traditional
Tuning: E A D G B E
Key: D

[Verse 1]
D                  G         D
Oh Shenandoah, I long to hear you
G              D
Away, you rolling river
`;
(async () => {
  const browser = await chromium.launch();
  // a real PDF of a chord sheet, made by printing a page
  const mk = await browser.newPage();
  await mk.setContent('<pre style="font:12px monospace">' + sheet.replace(/</g, '&lt;') + '</pre>');
  const pdfPath = __dirname + '/sample-sheet.pdf';
  await mk.pdf({ path: pdfPath });
  await mk.close();
  async function run(name, opts, hash, act) {
    const ctx = await browser.newContext({ viewport: opts.viewport, colorScheme: opts.scheme, deviceScaleFactor: 1, hasTouch: !!opts.touch });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.route('http://songbook.test/**', r => {
      const u = r.request().url();
      const js = ['chords.js', 'pdf.min.js', 'pdf.worker.min.js'].find(f => u.endsWith('/' + f));
      return js ? r.fulfill({ body: read(js), contentType: 'text/javascript' }) : r.fulfill({ body: doc, contentType: 'text/html; charset=utf-8' });
    });
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(s => { try { if (!localStorage.getItem('songbook.songs.v1')) localStorage.setItem('songbook.songs.v1', s); } catch (e) {} }, JSON.stringify(seeds));
    await page.addInitScript(() => {
      window.__prompts = [];
      const sample = (input) => { window.__prompts.push(input); return Promise.resolve({ text: 'D DU UDU, light on the verses.', truncated: false }); };
      window.claude = { use: name => Promise.resolve(name === 'sample' ? sample : null) };
    });
    await page.goto('http://songbook.test/' + hash);
    await page.waitForTimeout(300);
    const info = await act(page);
    await page.waitForTimeout(300);
    const over = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    console.log(name, JSON.stringify(over), errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no errors');
    console.log(JSON.stringify(info, null, 1));
    await page.screenshot({ path: __dirname + '/' + name + '.png', fullPage: true });
    await ctx.close();
  }
  await run('wrap-narrow-phone', { viewport: { width: 320, height: 700 }, scheme: 'light', touch: true }, '#song-wayfaring-stranger-traditional', async p => {
    await p.click('button[aria-label="Larger text"]'); await p.click('button[aria-label="Larger text"]'); await p.click('button[aria-label="Larger text"]');
    const wrap = await p.evaluate(() => {
      const sheet = document.querySelector('#sheet');
      const rows = Array.from(sheet.querySelectorAll('.ln')).filter(r => r.querySelector('.sg'));
      const wrapped = rows.filter(r => { const tops = Array.from(r.querySelectorAll('.sg')).map(s => s.getBoundingClientRect().top); return Math.max(...tops) - Math.min(...tops) > 4; }).length;
      return { rows: rows.length, wrapped, sheetScrolls: sheet.scrollWidth > sheet.clientWidth + 1 };
    });
    await p.click('#fav'); await p.click('#notes-sum'); await p.click('#notes-ai'); await p.waitForTimeout(100);
    const out = { wrap, fav: await p.evaluate(() => document.querySelector('#fav').textContent), notes: await p.evaluate(() => document.querySelector('#notes').value),
      prompt: await p.evaluate(() => window.__prompts[0]), click: await p.evaluate(() => { const b = document.querySelector('#sc-click'); return b.hidden ? null : b.textContent; }) };
    await p.click('#sc-click'); out.clickOn = await p.evaluate(() => document.querySelector('#sc-click').getAttribute('aria-pressed'));
    await p.click('#sc-click');
    return out;
  });
  await run('pdf-import-desktop', { viewport: { width: 1200, height: 800 }, scheme: 'light' }, '#songs', async p => {
    const favFilter = await p.evaluate(() => document.querySelector('#fav-filter').hidden);
    await p.click('#nav-add');
    await p.setInputFiles('#file', pdfPath);
    await p.waitForFunction(() => document.querySelector('#paste').value.length > 20, null, { timeout: 15000 });
    await p.waitForTimeout(300);
    return { favFilterHiddenWithNoFavorites: favFilter, pasted: await p.evaluate(() => document.querySelector('#paste').value), title: await p.evaluate(() => document.querySelector('#f-title').value),
      key: await p.evaluate(() => document.querySelector('#f-key').value), fixes: await p.evaluate(() => document.querySelector('#fixes').textContent) };
  });
  await browser.close();
})();
