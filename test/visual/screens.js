// Renders the page in Chromium with a stand-in for the Claude runtime, exercises the vault save and
// autoscroll, and writes screenshots next to this file. Usage: npm run screens
const { chromium } = require('playwright');
const fs = require('fs');
const dir = process.argv[2] || __dirname + '/../../src';
const pageHtml = fs.readFileSync(dir + '/songbook.html', 'utf8');
const chordsJs = fs.readFileSync(dir + '/chords.js', 'utf8');
const seeds = JSON.parse(fs.readFileSync(__dirname + '/seeds.json', 'utf8'));
// two songs of the viewer's own, made from the public-domain examples
const mine = {};
Object.keys(seeds).forEach((k, i) => { mine['mine-' + i] = Object.assign({}, seeds[k], { example: false, title: seeds[k].title + ' (mine)' }); });
const all = Object.assign({}, seeds, mine);
const doc = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' + pageHtml + '</body></html>';
const fakeRuntime = taken => {
  window.__calls = [];
  const mcp = {
    listTools: () => Promise.resolve({ servers: [{ server: 'host:obsidian', authStatus: 'unknown', tools: [{ name: 'vault_write', description: '' }] }] }),
    callTool: (server, tool, input) => {
      window.__calls.push({ server, tool, path: input.path, createOnly: input.ifNoneMatch === '*', bytes: input.content.length });
      if (input.ifNoneMatch === '*' && input.path === taken) return Promise.reject({ code: 'tool_error', message: 'precondition failed: file exists' });
      return Promise.resolve({ content: [], payload: { version: 'v1' } });
    }
  };
  window.claude = { use: name => Promise.resolve(name === 'mcp' ? mcp : null) };
};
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
    await page.addInitScript(s => { try { if (!localStorage.getItem('songbook.songs.v1')) localStorage.setItem('songbook.songs.v1', s); } catch (e) {} }, JSON.stringify(all));
    if (opts.runtime) await page.addInitScript(fakeRuntime, 'Guitar Chords/John Newton/Amazing Grace (mine) - John Newton.md');
    await page.goto('http://songbook.test/' + hash);
    await page.waitForTimeout(300);
    const info = act ? await act(page) : null;
    await page.waitForTimeout(200);
    const over = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    console.log(name, JSON.stringify(over), JSON.stringify(info), errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no errors');
    await page.screenshot({ path: __dirname + '/' + name + '.png', fullPage: !opts.viewportShot });
    await ctx.close();
  }
  const text = (p, sel) => p.evaluate(s => { const el = document.querySelector(s); return el && !el.hidden ? el.textContent : null; }, sel);
  await run('vault-desktop-light', { viewport: { width: 1280, height: 900 }, scheme: 'light', runtime: true }, '#songs', async p => {
    const before = await text(p, '#vault-bar');
    await p.click('#vault-bar button');
    await p.waitForTimeout(200);
    const after = await text(p, '#vault-bar');
    await p.click('.song-row >> text=Amazing Grace (mine)');
    const hasSave = await p.locator('#actions >> text=Save to vault').count();
    if (!hasSave) return { before, after, hasSave, actions: await text(p, '#actions'), calls: await p.evaluate(() => window.__calls) };
    await p.click('#actions >> text=Save to vault');
    await p.waitForTimeout(100);
    const ask = await text(p, '#actions p');
    await p.click('text=Replace that note');
    await p.waitForTimeout(100);
    const saved = await p.locator('#actions >> text=Saved in your vault').count();
    return { before, after, hasSave, ask, saved, calls: await p.evaluate(() => window.__calls) };
  });
  await run('scroll-phone-dark', { viewport: { width: 390, height: 700 }, scheme: 'dark', touch: true, viewportShot: true }, '#song-mine-1', async p => {
    const level0 = await text(p, '#sc-level');
    await p.click('#sc-faster'); await p.click('#sc-faster');
    await p.click('#sc-play');
    await p.waitForTimeout(1500);
    const y1 = await p.evaluate(() => window.scrollY);
    const label = await text(p, '#sc-play');
    await p.click('#sc-play');
    const y2 = await p.evaluate(() => window.scrollY);
    await p.waitForTimeout(300);
    const y3 = await p.evaluate(() => window.scrollY);
    return { level0, level: await text(p, '#sc-level'), y1, label, stopped: y3 === y2, stored: await p.evaluate(() => JSON.parse(localStorage.getItem('songbook.songs.v1'))['mine-1'].my) };
  });
  await run('no-runtime-library', { viewport: { width: 900, height: 600 }, scheme: 'light' }, '#songs', async p => ({ bar: await text(p, '#vault-bar') }));
  await browser.close();
})();
