// Stamp the shared nav and footer partials into every legacy page (and the AI illustrations where marked) between their markers.
// Usage: node tools/sync-chrome.mjs [--check]   (--check exits 1 if any page differs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parts = ['nav', 'footer'].map(n => {
  const txt = fs.readFileSync(path.join(root, 'tools/partials', n + '.html'), 'utf8').replace(/\r\n/g, '\n').trim();
  const tag = n === 'nav' ? 'site-nav' : 'site-footer';
  return { tag, txt };
});
/* AI illustrations, shared by the homepage AI section and ai-systems.html; stamped only where their markers are */
const arts = ['agents', 'documents', 'data'].map(n => ({ tag: 'ai-art:' + n, txt: fs.readFileSync(path.join(root, 'tools/partials', 'ai-art-' + n + '.html'), 'utf8').replace(/\r\n/g, '\n').trim() }));
const check = process.argv.includes('--check');
const skip = new Set(['design-preview.html']);
function pages(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    if (['.git', 'node_modules', 'qa', 'tools', 'tests', 'visuals'].includes(d.name)) return [];
    if (d.isDirectory() && dir === root && d.name === 'site') return [];  /* React source and build: the new pages carry their own chrome */
    const p = path.join(dir, d.name);
    return d.isDirectory() ? pages(p) : (d.name.endsWith('.html') ? [p] : []);
  });
}
let bad = [], changed = 0;
for (const f of pages(root)) {
  const rel = path.relative(root, f).split(path.sep).join('/');
  if (skip.has(rel)) continue;
  let html = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'), orig = html;
  /* the React pages (published from site/) and the redirect stubs have no legacy nav or footer */
  if (/<div id="root"/.test(html) || /http-equiv="refresh"/i.test(html)) continue;
  for (const { tag, txt } of parts) {
    const re = new RegExp(`<!-- ${tag}:start -->[\\s\\S]*?<!-- ${tag}:end -->`);
    if (!re.test(html)) { bad.push(`${rel}: missing ${tag}`); continue; }
    const cur = html.match(re)[0];
    if (cur !== txt) { if (check) bad.push(`${rel}: ${tag} differs`); else html = html.replace(re, () => txt); }
  }
  for (const { tag, txt } of arts) {
    const re = new RegExp(`<!-- ${tag}:start -->[\\s\\S]*?<!-- ${tag}:end -->`, 'g');
    html = html.replace(re, cur => { if (cur !== txt && check) bad.push(`${rel}: ${tag} differs`); return check ? cur : txt; });
  }
  if (!check && html !== orig) { fs.writeFileSync(f, html); changed++; }
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(check ? 'nav, footer and AI illustrations identical on every page' : `updated ${changed} page(s)`);
