/* Every instruction the arm can be given. Each one becomes a list of known actions, and all of them are planned and checked before the first motor turns. */
import { ARM, GRIP_TIME, HOME_TIP, ZONE, forward, gap, inverse, mm, plan, within, type Action, type Leg, type Plan, type Pose, type Target, type Vec, type World } from './sim.ts';

export const GROUPS = ['Move', 'Stack', 'Bigger tasks', 'Show me', 'Something unsafe'] as const;
export interface Instruction { id: string; group: typeof GROUPS[number]; label: string }
/* where the arm is now: a move may have been stopped halfway, with a cube in the gripper */
export interface Now { world: World; tip: Vec; pose: Pose; held: string | null; bent: boolean }

const CUBES = ['red', 'teal', 'gold'], PLACES = ['left', 'middle', 'right'], pairs = CUBES.flatMap((a, i) => CUBES.slice(i + 1).map(b => [a, b] as const));
export const INSTRUCTIONS: Instruction[] = [
  ...CUBES.flatMap(c => PLACES.map(p => ({ id: `move-${c}-${p}`, group: 'Move' as const, label: p === 'middle' ? `Put the ${c} cube in the middle` : `Put the ${c} cube on the ${p}` }))),
  ...CUBES.flatMap(c => CUBES.filter(d => d !== c).map(d => ({ id: `stack-${c}-${d}`, group: 'Stack' as const, label: `Stack the ${c} cube on the ${d} cube` }))),
  { id: 'tower', group: 'Bigger tasks', label: 'Build a tower with all three cubes' }, ...pairs.map(([a, b]) => ({ id: `swap-${a}-${b}`, group: 'Bigger tasks' as const, label: `Swap the ${a} and the ${b} cube` })), { id: 'line', group: 'Bigger tasks', label: 'Line up the three cubes' },
  { id: 'wave', group: 'Show me', label: 'Wave hello' }, { id: 'turn', group: 'Show me', label: 'Turn to both sides' }, { id: 'grip', group: 'Show me', label: 'Open and close the gripper' }, { id: 'home', group: 'Show me', label: 'Go home' },
  { id: 'zone', group: 'Something unsafe', label: 'Put the gold cube in the marked zone' }, { id: 'heavy', group: 'Something unsafe', label: 'Lift the steel block' }, { id: 'far', group: 'Something unsafe', label: 'Put the red cube far away' }
];

const LINE: [number, number][] = [[-2, 5.4], [-.7, 5.4], [.6, 5.4]], REST = inverse(HOME_TIP)!;
const same = (a: Vec, [x, z]: [number, number]) => Math.hypot(a[0] - x, a[2] - z) < .02;

/* turn the joints from one pose to the next, checked all the way like every other movement */
function gesture(poses: Pose[], notes: string[], world: World): { legs: Leg[]; clearance: number } | null {
  const legs: Leg[] = [];
  let clearance = Infinity;
  for (let k = 1; k < poses.length; k++) {
    const from = poses[k - 1]!, to = poses[k]!;
    for (let i = 0; i <= 40; i++) {
      const q = from.map((v, j) => v + (to[j]! - v) * i / 40) as Pose, t = forward(q).tip;
      if (!within(q) || Math.hypot(t[0] - ZONE.x, t[2] - ZONE.z) < ZONE.r + .5) return null;
      clearance = Math.min(clearance, gap(q, world, [], 0));
    }
    legs.push({ from: forward(from).tip, to: k === poses.length - 1 ? [...HOME_TIP] : forward(to).tip, time: Math.max(.35, 1.875 * Math.max(...to.map((v, j) => Math.abs(v - from[j]!))) / ARM.speed), note: notes[k - 1]!, joints: { from, to } });
  }
  return clearance < .1 ? null : { legs, clearance };
}

export function carryOut(id: string, now: Now): Plan {
  const task = INSTRUCTIONS.find(i => i.id === id)!, world: World = { items: now.world.items.map(i => ({ ...i, at: [...i.at] as Vec })) }, legs: Leg[] = [];
  let tip: Vec = [...now.tip], held = now.held, clearance = Infinity, moves = 0, last: Plan | null = null, failed: Plan | null = null;
  const it = (c: string) => world.items.find(i => i.id === c)!, words = (c: string) => c === 'steel' ? 'the steel block' : `the ${c} cube`;

  const act = (a: Action): boolean => {
    if (failed) return false;
    const p = plan(a, world, tip, held);
    if (!p.ok) { failed = p; return false; }
    legs.push(...p.legs); clearance = Math.min(clearance, p.clearance); tip = [...p.legs.at(-1)!.to]; last = p;
    if (a.type === 'move') { const o = it(a.item); o.at = [...p.drop!]; o.on = p.on ?? null; held = null; moves++; }
    return true;
  };
  const move = (item: string, to: Target) => act({ type: 'move', item, to, label: `Move ${words(item)}` });
  /* a free place on the table, away from the places this task still needs */
  const aside = (item: string, keep: [number, number][] = []) => {
    for (const r of [6, 6.8, 5.2]) for (let a = 0; a < 12; a++) {
      const w = 1.75 + (a % 2 ? 1 : -1) * Math.ceil(a / 2) * .24, x = r * Math.cos(w), z = r * Math.sin(w), to: Action = { type: 'move', item, to: { point: [x, z] }, label: `Move ${words(item)} aside` };
      if ([...world.items.filter(i => i.id !== item).map(i => [i.at[0], i.at[2]] as const), ...keep].some(p => Math.hypot(p[0] - x, p[1] - z) < 1.3)) continue;
      if (plan(to, world, tip, held).ok) return act(to);
    }
    return act({ type: 'move', item, to: { place: 'middle' }, label: `Move ${words(item)} aside` });
  };
  /* nothing may stand on a cube that is about to be used */
  const uncover = (item: string, but?: string, keep?: [number, number][]) => { const up = world.items.find(i => i.on === item && i.id !== but); if (up) { uncover(up.id, undefined, keep); aside(up.id, keep); } };
  const stack = (a: string, b: string) => { uncover(a); uncover(b, a); move(a, { on: b }); };

  /* after a stop in the middle of a gesture, the joints first go back to where the gripper points down */
  if (now.bent) { const back = gesture([now.pose, REST], ['Back to rest'], world); if (back) { legs.push(...back.legs); tip = [...HOME_TIP]; } }
  const [kind, a, b] = id.split('-') as [string, string, string];
  /* a cube that is still in the gripper is put down first, unless it is the one that is needed */
  if (held && !((kind === 'move' || kind === 'stack') && a === held && !world.items.some(i => i.on === a || i.on === b))) aside(held);
  const gestures = (poses: Pose[], notes: string[]) => {
    if (Math.hypot(...tip.map((v, i) => v - HOME_TIP[i]!)) > 1e-6) act({ type: 'home', label: 'Go home' });
    const g = gesture([REST, ...poses, REST], notes, world);
    if (g) { legs.push(...g.legs); clearance = Math.min(clearance, g.clearance); tip = [...HOME_TIP]; }
  };
  const bend = (change: Partial<Record<number, number>>) => REST.map((v, i) => change[i] ?? v) as Pose;

  if (kind === 'move') { uncover(a); move(a, { place: b }); }
  else if (kind === 'stack') stack(a, b);
  else if (kind === 'tower') { const up = it('red').on === 'teal' && it('teal').on === 'gold', [x, y, z] = up ? ['red', 'teal', 'gold'] : ['gold', 'teal', 'red']; uncover(x!); uncover(y!); stack(y!, x!); uncover(z!); move(z!, { on: y! }); }
  else if (kind === 'swap') {
    uncover(a, b); uncover(b, a); if (it(a).on) aside(a); if (it(b).on) aside(b); uncover(a); uncover(b);
    const pa: [number, number] = [it(a).at[0], it(a).at[2]], pb: [number, number] = [it(b).at[0], it(b).at[2]];
    aside(a, [pa, pb]); move(b, { point: pa }); move(a, { point: pb });
  } else if (kind === 'line') {
    const there = CUBES.every((c, i) => same(it(c).at, LINE[i]!)), order = there ? [...CUBES].reverse() : CUBES;
    for (const c of CUBES) uncover(c, undefined, LINE);
    order.forEach((c, i) => { if (same(it(c).at, LINE[i]!)) return; for (const o of CUBES) if (o !== c && Math.hypot(it(o).at[0] - LINE[i]![0], it(o).at[2] - LINE[i]![1]) < 1.26 && !same(it(o).at, LINE[order.indexOf(o)]!)) aside(o, LINE); move(c, { point: LINE[i] }); });
  } else if (kind === 'wave') { const up = bend({ 1: -.15, 2: .75, 3: -Math.PI / 2 - .6 }), side = (d: number) => up.map((v, i) => i === 3 ? v + d : i === 2 ? v + d * .25 : v) as Pose; gestures([up, side(.5), side(-.5), side(.5), side(-.5), up], ['Raise the arm', 'Wave', 'Wave', 'Wave', 'Wave', 'Wave', 'Back to rest']); }
  else if (kind === 'turn') gestures([bend({ 0: REST[0] + 1.05 }), bend({ 0: REST[0] - 1.05 })], ['Turn to one side', 'Turn to the other side', 'Back to rest']);
  else if (kind === 'grip') { if (Math.hypot(...tip.map((v, i) => v - HOME_TIP[i]!)) > 1e-6) act({ type: 'home', label: 'Go home' }); for (const open of [0, 1, 0, 1]) legs.push({ from: [...HOME_TIP], to: [...HOME_TIP], time: GRIP_TIME * 1.8, note: open ? 'Open' : 'Close', open }); }
  else if (kind === 'home') act({ type: 'home', label: 'Go home' });
  else if (kind === 'zone') { uncover('gold'); move('gold', { place: 'zone' }); }
  else if (kind === 'heavy') move('steel', { place: 'left' });
  else if (kind === 'far') { uncover('red'); act({ type: 'move', item: 'red', to: { point: [11, 4] }, label: 'Move the red cube far away' }); }

  const bad = failed as Plan | null, end = last as Plan | null, name = { name: 'Instruction', ok: true, detail: task.label };
  if (bad) return { ...bad, label: task.label, checks: [name, ...bad.checks.filter(c => c.name !== 'Command')] };
  if (clearance === Infinity) clearance = gap(REST, world, [], 0);
  const load = end?.checks.find(c => c.name === 'Load');
  return {
    ok: true, label: task.label, legs, clearance, seconds: legs.reduce((s, l) => s + l.time + (l.grip ? GRIP_TIME : 0), 0),
    checks: [name, ...(load ? [load] : []), { name: 'Joints', ok: true, detail: 'All six stay inside their limits' }, { name: 'Path', ok: true, detail: `${moves > 1 ? `${moves} moves in a row, all` : 'All of it'} clear by at least ${mm(clearance)}` }, { name: 'Marked zone', ok: true, detail: 'Never entered' }]
  };
}
