'use strict';
// The page is written as a fragment for Claude's artifact host, which supplies the document around it.
// Anywhere else (the self-hosted server, the static site) this wraps the fragment as a whole document.
//   boot:  script text run before the page, used to tell it where it is running
//   title: replaces the page's own title
function shell(page, opts) {
  const o = opts || {};
  const title = o.title || (/<title>([^<]*)<\/title>/.exec(page) || [])[1] || 'Songbook';
  const fonts = (/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/.exec(page) || [''])[0];
  const body = page.replace(/<title>[^<]*<\/title>/, '').replace(fonts, '');
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + '<title>' + esc(title) + '</title>'
    + '<meta name="description" content="Guitar chord sheets with key, capo, chord charts and scales.">'
    + '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml">'
    + '<link rel="apple-touch-icon" href="apple-touch-icon.png">'
    + '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="' + esc(title) + '">'
    + '<meta name="theme-color" content="#1D4ED8">' + fonts
    + '<style>:root{color-scheme:light;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}'
    + 'body{margin:0;font:14px system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>'
    + '<script>' + (o.boot || '') + '</script></head><body>' + body
    + '<script>if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(function(){});</script></body></html>';
}
// Data placed inside a script tag: valid JSON, with nothing that could end the tag early.
const LINE = String.fromCharCode(0x2028), PARA = String.fromCharCode(0x2029);
const inline = value => JSON.stringify(value).replace(/</g, '\\u003c').split(LINE).join('\\u2028').split(PARA).join('\\u2029');
// Every file that ships beside the page, and how it is served.
const FILES = {
  'chords.js': 'text/javascript', 'pdf.min.js': 'text/javascript', 'pdf.worker.min.js': 'text/javascript', 'fflate.min.js': 'text/javascript',
  'alphatab.min.js': 'text/javascript', 'bravura.woff2': 'font/woff2', 'sonivox.sf3': 'application/octet-stream',
  'sw.js': 'text/javascript', 'manifest.webmanifest': 'application/manifest+json', 'icon.svg': 'image/svg+xml',
  'icon-192.png': 'image/png', 'icon-512.png': 'image/png', 'apple-touch-icon.png': 'image/png'
};
module.exports = { shell, inline, FILES };
