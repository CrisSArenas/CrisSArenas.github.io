import { describe, expect, it } from 'vitest';
import { CASES, SECRETS, TRICKS, computer, distance, examine, metadata, scan, type Case, type Trick } from './sim.ts';

const subsets = TRICKS.reduce<Trick[][]>((a, t) => a.concat(a.map(s => [...s, t.id])), [[]]);
describe('Sentinel rules', () => {
  it('finds each threat, and nothing on a clean computer', () => {
    for (const { id } of CASES) {
      const found = scan(computer(id));
      expect(found.map(f => f.program.id), id).toEqual(id === 'clean' ? [] : ['bad']);
      if (id !== 'clean') expect(found[0]!.level, id).toBe('high');
    }
  });
  it('never raises an alarm about an ordinary program, whatever else is there', () => {
    for (const { id } of CASES) for (const t of subsets) expect(scan(computer(id, t)).every(f => f.program.id === 'bad')).toBe(true);
  });
  it('still finds every threat after every combination of tricks', () => {
    for (const id of ['thief', 'stalker', 'remote'] as Case[]) for (const t of subsets) expect(scan(computer(id, t)).length, `${id} ${t.join('+')}`).toBe(1);
  });
  it('gives the same answer every time, and explains every point', () => {
    const i = scan(computer('thief'))[0]!;
    expect(scan(computer('thief'))[0]).toEqual(i);
    expect(Math.min(100, i.findings.reduce((s, f) => s + f.points, 0))).toBe(i.score);
    expect(i.findings.every(f => f.why.length > 10)).toBe(true);
  });
  it('lets no secret and no name through to the AI', () => {
    for (const id of ['thief', 'stalker', 'remote'] as Case[]) for (const t of subsets) { const s = JSON.stringify(metadata(scan(computer(id, t))[0]!)); for (const x of SECRETS) expect(s).not.toContain(x); }
  });
  it('measures how close two names are', () => { expect(distance('svch0st.exe', 'svchost.exe')).toBe(1); expect(distance('mail.exe', 'svchost.exe')).toBeGreaterThan(3); expect(examine(computer('clean')[1]!)).toEqual([]); });
});
