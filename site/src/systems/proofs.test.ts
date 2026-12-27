import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import PROOFS from './proofs.json';

/* the figures on the pages are the figures the code produces today */
describe('proof', () => {
  const slugs = fs.readdirSync(__dirname).filter(d => fs.existsSync(path.join(__dirname, d, 'proof.ts')));
  it.each(slugs)('%s', async slug => {
    const { prove } = await import(`./${slug}/proof.ts`) as { prove(): Promise<unknown> | unknown };
    expect((PROOFS as Record<string, unknown>)[slug]).toEqual(await prove());
  }, 30000);
});
