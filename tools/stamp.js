/* Writes the list of the app's files into sw.js. Run after every change:  node tools/stamp.js
   "node tools/stamp.js --check" only says whether sw.js is up to date. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), files = ['index.html', 'manifest.webmanifest'];
const walk = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).forEach(f => {
  const p = dir + '/' + f.name;
  if (f.isDirectory()) walk(p); else if (/\.(js|css|woff2|png)$/.test(f.name)) files.push(p);
});
['css', 'fonts', 'icons', 'js'].forEach(walk);
const list = {}; files.forEach(f => { list[f] = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex'); });
const sw = path.join(root, 'sw.js'), old = fs.readFileSync(sw, 'utf8');
const now = old.replace(/\/\* FILES:START \*\/[\s\S]*?\/\* FILES:END \*\//, () => '/* FILES:START */\nvar FILES = ' + JSON.stringify(list, null, 2) + ';\n/* FILES:END */');
if (process.argv.includes('--check')) { console.log(old === now ? 'sw.js is up to date' : 'sw.js is OLD: run node tools/stamp.js'); process.exit(old === now ? 0 : 1); }
if (old !== now) fs.writeFileSync(sw, now);
console.log(old === now ? 'No change' : 'sw.js updated');
