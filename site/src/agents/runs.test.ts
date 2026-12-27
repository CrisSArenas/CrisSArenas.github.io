import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { replay, type AgentSpec, type Run } from './core.ts';

/* Every recorded run is calculated again, step by step. If a tool changes, its recording has to be made again. */
const slugs = fs.readdirSync(__dirname).filter(d => fs.existsSync(path.join(__dirname, d, 'run.json')));
describe('recorded runs', () => {
  it.each(slugs)('%s', async slug => {
    const { spec } = await import(`./${slug}/spec.ts`) as { spec: AgentSpec<unknown, Record<string, unknown>> }, run = JSON.parse(fs.readFileSync(path.join(__dirname, slug, 'run.json'), 'utf8')) as Run;
    expect(run.agent).toBe(slug);
    expect(replay(spec, run)).toEqual([]);
    expect(run.report).not.toBeNull();
    const found = spec.check(run.report!, spec.world(), run.steps);
    expect(found.length).toBeGreaterThan(3);
    expect(run.steps.some(s => s.kind === 'call' && spec.tools.find(t => t.name === s.tool)?.risk === 'act')).toBe(false);
  });
});
