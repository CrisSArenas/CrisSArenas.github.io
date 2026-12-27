/* Builds one 3D lesson into assets/visuals/<slug>.html: a single file that works offline.
   The scene uses the same machine models as the website, bundled with the lesson engine's own copy of three.js. */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { skin } from './skin.mjs';

export const SKILL = process.env.VISUALIZE ?? join(homedir(), '.claude', 'skills', 'visualize');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), need = createRequire(pathToFileURL(join(SKILL, 'package.json')));

/* `claims` of a step stand behind every line of that step; a field can name its own instead */
const coverage = steps => steps.map(({ claims, own = {}, callouts = [], tryOut }) => {
  const of = k => own[k] ?? claims;
  return { title: of('title'), narration: of('narration'), ...Object.fromEntries(callouts.map((_, i) => [`callout.${i}`, of(`callout.${i}`)])), ...(tryOut ? { prompt: of('prompt'), success: of('success') } : {}) };
});

export async function build(slug, { steps, evidence, back, name, ...page }) {
  const here = join(ROOT, 'tools', 'visuals', slug), { build: bundle } = need('esbuild'), { studioPage } = await import(pathToFileURL(join(SKILL, 'src', 'studio', 'director.mjs')));
  const one = { name: 'one-copy-of-three', setup(b) {
    b.onResolve({ filter: /^three($|\/)/ }, a => (a.pluginData?.done ? undefined : b.resolve(a.path, { kind: a.kind, resolveDir: SKILL, pluginData: { done: true } })));
    b.onResolve({ filter: /^@engine$/ }, () => ({ path: join(SKILL, 'src', 'studio', 'engine-a.ts') }));
    b.onResolve({ filter: /^@site\// }, a => ({ path: join(ROOT, 'site', 'src', a.path.slice(6)) }));
  } };
  const out = await bundle({ entryPoints: [join(here, 'scene.mjs')], bundle: true, write: false, format: 'iife', platform: 'browser', target: ['es2022'], minify: true, legalComments: 'none', plugins: [one] });
  const model = await bundle({ entryPoints: [join(here, 'model.mjs')], bundle: true, write: false, format: 'esm', target: ['es2022'], plugins: [one] });
  /* the lesson runs the tested model, not a copy of it */
  const modelSrc = model.outputFiles[0].text.replace(/export\s*\{[^}]*\};?\s*$/, '').replace(/^\/\/.*$/gm, '');
  /* a case names only the inputs it is about; the others are those of its step */
  const cases = evidence.cases.map(c => ({ ...c, params: { ...steps[c.step].sim, ...c.params } }));
  const html = studioPage({ mode: 'studio', muted: true, engine: 'A', themeDefault: 'dark', hint: 'Drag to turn, scroll to zoom', sceneId: slug, voice: null, ...page, variants: page.variants.map(v => ({ ...v, defaults: { ...steps[0].sim } })), modelSrc, engineBundle: out.outputFiles[0].text,
    steps: steps.map(({ claims: _c, own: _o, ...s }, step) => ({ step, tryOut: null, ...s })), evidence: { version: 2, sources: [], ...evidence, cases, coverage: coverage(steps) } });
  if (/[\u2013\u2014]/.test(JSON.stringify([steps, evidence, page]))) throw new Error('A long dash is in the text');
  const dir = join(ROOT, 'assets', 'visuals'), file = join(dir, `${slug}.html`);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const page_ = skin(html, { back, name, slug, title: page.title, about: page.about });
  if (/[\u2013\u2014]/.test(page_)) throw new Error('A long dash is in the page');
  writeFileSync(file, page_);
  console.log(`${file}: ${(html.length / 1024).toFixed(0)} KB`);
}
export const read = (slug, name) => JSON.parse(readFileSync(join(ROOT, 'tools', 'visuals', slug, name), 'utf8'));
