// Measure every claim on the project pages and store the results. `npm run proof` after changing any system;
// a test compares the stored results with fresh ones, so the pages cannot drift from the code.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/systems'), only = process.argv.slice(2), file = path.join(dir, 'proofs.json');
const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
for (const slug of fs.readdirSync(dir).filter(d => fs.existsSync(path.join(dir, d, 'proof.ts')) && (!only.length || only.includes(d)))) {
  const t = Date.now(), { prove } = await import(pathToFileURL(path.join(dir, slug, 'proof.ts')).href);
  out[slug] = await prove();
  console.log(slug, `${Date.now() - t} ms`); for (const [a, b] of out[slug]) console.log('   ', a, '|', b);
}
fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
