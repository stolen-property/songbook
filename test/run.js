// Runs every engine test against src/songbook.html. Usage: npm test
const { spawnSync } = require('child_process');
const fs = require('fs');
let failed = 0;
fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort().forEach(f => {
  const r = spawnSync(process.execPath, [__dirname + '/' + f], { encoding: 'utf8' });
  const ok = r.status === 0;
  if (!ok) failed++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + f);
  if (!ok) console.log(r.stdout.split('\n').slice(-12).join('\n') + r.stderr);
});
process.exit(failed ? 1 : 0);
