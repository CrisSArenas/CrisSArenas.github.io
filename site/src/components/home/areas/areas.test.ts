import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AFTER, BLOCKS, QUICK, TOTAL } from './wealth';
import { LAYERS } from './layers';
import { JOINTS, TASKS, UNSAFE } from './arm';
import { ArmRun, parse, plan } from '@/systems/robotic-arm/sim.ts';

/* the blocks on the home page must show the same family as the tool they lead to */
const page = readFileSync(resolve(process.cwd(), '../family-office-portfolio.html'), 'utf8');
const list = (name: string): number[] => JSON.parse(new RegExp(`${name} = (\\[[^\\]]*\\])`).exec(page)![1]!.replace(/(^|[^0-9])\.(\d)/g, '$10.$2'));
const names: string[] = JSON.parse(/CLASS = (\[[^\]]*\])/.exec(page)![1]!.replace(/'/g, '"'));

describe('the family on the home page', () => {
  const held = names.map(() => 0);
  for (const m of page.matchAll(/\{ n: '[^']+', c: (\d), v: \[([^\]]+)\]/g)) held[+m[1]!]! += m[2]!.split(',').reduce((s, v) => s + +v, 0);
  const vol = list('VOL'), shock = list('SHOCK'), liquid = list('LIQUID');
  it('has the same asset classes, sizes, risks and crisis losses as the tool', () => {
    expect(BLOCKS.map(b => b.name).sort()).toEqual([...names].sort());
    for (const b of BLOCKS) { const i = names.indexOf(b.name); expect([b.value, b.swing, b.crisis, +b.quick], b.name).toEqual([held[i], vol[i], shock[i], liquid[i]]); }
  });
  it('adds up to the figures on the case page', () => { expect(TOTAL).toBe(620); expect(Math.round(TOTAL - AFTER)).toBe(164); expect(Math.round(QUICK / TOTAL * 100)).toBe(47); });
  it('uses plain copy without em dashes', () => { for (const x of [...BLOCKS, ...LAYERS]) expect(x.text).not.toMatch(/—/); });
});

describe('the arm on the home page', () => {
  const ask = (run: ArmRun, text: string) => { const p = parse(text); return p.ok ? plan(p.action, run.world, run.tip) : null; };
  it('can do every task, again and again, in the order it is given', () => {
    const run = new ArmRun();
    for (let i = 0; i < TASKS.length * 3; i++) {
      const p = ask(run, TASKS[i % TASKS.length]!);
      expect(p?.ok, `${i}: ${TASKS[i % TASKS.length]} ${JSON.stringify(p?.checks.at(-1))}`).toBe(true);
      run.start(p!);
      for (let k = 0; k < 6000 && run.status === 'moving'; k++) run.update(.01);
      expect(run.status).toBe('done');
    }
  });
  it('refuses every unsafe request, at the start and after each task', () => {
    const run = new ArmRun();
    for (const t of [null, ...TASKS]) {
      if (t) { run.start(ask(run, t)!); for (let k = 0; k < 6000 && run.status === 'moving'; k++) run.update(.01); }
      for (const u of UNSAFE) expect(ask(run, u)?.ok ?? false, u).toBe(false);
    }
  });
  it('explains its joints without em dashes', () => { for (const j of JOINTS) expect(j.text + j.name).not.toMatch(/—/); });
});
