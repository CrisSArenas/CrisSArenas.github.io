import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AFTER, BLOCKS, QUICK, TOTAL } from './wealth';
import { JOBS, TEAM } from './team';
import { JOINTS, TASKS, UNSAFE } from './arm';
import { ArmRun } from '@/systems/robotic-arm/sim.ts';
import { carryOut } from '@/systems/robotic-arm/tasks.ts';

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
  it('uses plain copy without em dashes', () => { for (const x of BLOCKS) expect(x.text).not.toMatch(/—/); });
});

describe('the arm on the home page', () => {
  const ask = (run: ArmRun, id: string) => carryOut(id, run);
  it('can do every task, again and again, in the order it is given', () => {
    const run = new ArmRun();
    for (let i = 0; i < TASKS.length * 3; i++) {
      const p = ask(run, TASKS[i % TASKS.length]!);
      expect(p.ok, `${i}: ${TASKS[i % TASKS.length]} ${JSON.stringify(p.checks.at(-1))}`).toBe(true);
      run.start(p);
      for (let k = 0; k < 6000 && run.status === 'moving'; k++) run.update(.01);
      expect(run.status).toBe('done');
    }
  });
  it('refuses every unsafe request, at the start and after each task', () => {
    const run = new ArmRun();
    for (const t of [null, ...TASKS]) {
      if (t) { run.start(ask(run, t)); for (let k = 0; k < 6000 && run.status === 'moving'; k++) run.update(.01); }
      for (const u of UNSAFE) expect(ask(run, u).ok, u).toBe(false);
    }
  });
  it('explains its joints without em dashes', () => { for (const j of JOINTS) expect(j.text + j.name).not.toMatch(/—/); });
});

/* every number the team says must stand in the saved run of the agent page the job leads to */
describe('the AI team on the home page', () => {
  const known = (page: string) => { const r = readFileSync(resolve(process.cwd(), `src/agents/${page}/run.json`), 'utf8'); return new Set([...r.matchAll(/\d+(?:\.\d+)?/g)].map(m => String(+m[0]))); };
  it('says only numbers that the full demo calculated', () => {
    for (const j of JOBS) {
      const have = known(j.page), sums = j.id === 'robots' ? ['1920'] : j.id === 'crisis' ? [] : ['1000'], said = [...j.steps.map(s => s.text), j.answer.title, j.answer.text, ...j.answer.facts.flat()].join(' ').replace(/,(?=\d{3})/g, '').replace(/\d\d:\d\d/g, m => { expect(readFileSync(resolve(process.cwd(), `src/agents/${j.page}/run.json`), 'utf8'), m).toContain(m); return ''; });
      for (const m of said.matchAll(/\d+(?:\.\d+)?/g)) expect(have.has(String(+m[0])) || sums.includes(m[0]), `${j.id}: ${m[0]}`).toBe(true);
    }
    expect(520 + 600 + 800).toBe(1920);
  });
  it('ends every job with all three parts accepted, after one mistake was found', () => {
    for (const j of JOBS) {
      const table = new Set<string>();
      for (const s of j.steps) { if (s.does === 'add') { expect(table.has(s.who), `${j.id} ${s.title}`).toBe(false); table.add(s.who); } if (s.does === 'reject') s.back!.forEach(w => expect(table.delete(w)).toBe(true)); }
      expect([...table].sort()).toEqual(['analyst', 'reader', 'tester']); expect(j.steps.filter(s => s.does === 'reject').length).toBe(1); expect(j.steps.at(-1)!.does).toBe('accept');
    }
  });
  it('uses plain copy without em dashes', () => { for (const t of [...TEAM.map(a => a.text), ...JOBS.flatMap(j => j.steps.flatMap(s => [s.title, s.text]))]) expect(t).not.toMatch(/—/); });
});
