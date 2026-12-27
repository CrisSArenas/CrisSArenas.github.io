// Copy the production build (site/dist) into the repository root, where GitHub Pages serves it.
// Only files the build produced are written; files published last time that the build no longer
// produces are removed, using the manifest in site/published.json. Nothing else in the repo is touched.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, '..');
const repo = path.resolve(site, '..');
const dist = path.join(site, 'dist');
const manifestPath = path.join(site, 'published.json');

function walk(dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p, out); else out.push(path.relative(dist, p).split(path.sep).join('/'));
  }
  return out;
}
const files = walk(dist).sort();
const allowed = f => f === 'index.html' || /^(work|ai|research|lab|about|contact)\//.test(f) || f.startsWith('assets/site/');
const bad = files.filter(f => !allowed(f));
if (bad.length) { console.error('refusing to publish unexpected paths:\n' + bad.join('\n')); process.exit(1); }

const previous = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : [];
const stale = previous.filter(f => !files.includes(f) && allowed(f));
/* new files first, old ones after, so an interruption never leaves pages without their scripts. Windows can lock a
   file for a moment (a virus scanner, a preview server), so each copy is retried and unchanged files are skipped. */
const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function copy(from, to) {
  if (fs.existsSync(to) && fs.readFileSync(from).equals(fs.readFileSync(to))) return;
  for (let i = 0; ; i++) {
    try { fs.copyFileSync(from, to); return; } catch (e) { if (i === 20) throw e; pause(150); }
  }
}
const pagesLast = [...files].sort((a, b) => Number(a.endsWith('.html')) - Number(b.endsWith('.html')));
for (const f of pagesLast) {
  const to = path.join(repo, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  copy(path.join(dist, f), to);
}
for (const f of stale) { const p = path.join(repo, f); if (fs.existsSync(p)) fs.unlinkSync(p); }
fs.writeFileSync(manifestPath, JSON.stringify(files, null, 1) + '\n');
console.log(`published ${files.length} files, removed ${stale.length} stale`);
