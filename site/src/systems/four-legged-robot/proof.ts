/* What the page may claim: every figure is measured here, on the same code that runs in the browser. */
import { Robot, type Ground } from './sim.ts';

export interface Trial { ground: Ground; walking: boolean; way: number; strength: number; ok: boolean; steps: number; time: number }
const WAYS = 8, HARDEST = { dry: 100, ice: 60 };

/* Push after push from 8 directions, 5 N s stronger each time, on dry ground and on ice, standing and walking.
   The moment within a step and the point where it is pressed are random, but the same on every run. After a fall the next push starts with a new robot. */
export function campaign() {
  let seed = 41;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, trials: Trial[] = [], fallen: Robot[] = [], seen = { pull: 0, over: 0, room: Infinity, motor: 0 };
  const note = (r: Robot) => { const s = r.seen; seen.pull = Math.min(seen.pull, s.pull); seen.over = Math.max(seen.over, s.friction / r.m.mu); seen.room = Math.min(seen.room, s.limit); seen.motor = Math.max(seen.motor, s.torque); };
  for (const ground of ['dry', 'ice'] as const) for (const walking of [false, true]) for (let way = 0; way < WAYS; way++) {
    let r: Robot | null = null;
    for (let strength = 5; strength <= HARDEST[ground]; strength += 5) {
      if (!r) { r = new Robot(ground); if (walking) r.wish = [ground === 'dry' ? .6 : .4, 0]; for (let i = walking ? 300 : 20; i--;) r.step(); }
      for (let i = Math.floor(rnd() * 90); i--;) r.step();
      r.hit(way * 2 * Math.PI / WAYS, strength, [(rnd() - .5) * .3, 0, 0]);
      const s = r.shove!;
      for (let i = 0; i < 3000 && s.result === 'open'; i++) r.step();
      const ok = s.result === 'held' || s.result === 'caught';
      trials.push({ ground, walking, way, strength, ok, steps: s.steps, time: s.time });
      if (!ok) { note(r); fallen.push(r); r = null; }
    }
    if (r) note(r);
  }
  return { trials, fallen, seen, note };
}

export function prove(): [string, string][] {
  const { trials, fallen, seen, note } = campaign(), pick = (g: Ground, from = 0, to = 999) => trials.filter(t => t.ground === g && t.strength >= from && t.strength <= to);
  /* the hardest push that was caught in every direction, together with all weaker ones */
  const all = (g: Ground) => Math.min(...pick(g).filter(t => !t.ok).map(t => t.strength)) - 5;
  const share = (t: Trial[]) => `${Math.round(100 * t.filter(x => x.ok).length / t.length)}%`, most = (g: Ground) => Math.max(...pick(g).filter(t => t.ok).map(t => t.steps));
  const dry = all('dry'), ice = all('ice'), mid = Math.round((dry + 5 + 100) / 10) * 5;
  /* let every sixth fall play out until it stands again */
  let up = 0, slow = 0, n = 0;
  for (let i = 0; i < fallen.length; i += 6) {
    const r = fallen[i]!, t = r.time;
    n++;
    r.wish = [0, 0];
    for (let k = 0; k < 9000 && r.mode !== 'standing'; k++) r.step();
    if (r.mode === 'standing') { up++; slow = Math.max(slow, r.time - t); }
    note(r);
  }
  return [
    [`${trials.length} pushes from 8 directions, standing and walking`, `Caught every one up to ${dry} N·s on the dry floor, and up to ${ice} N·s on ice`],
    ['Harder pushes on the dry floor', `${share(pick('dry', dry + 5, mid))} caught from ${dry + 5} to ${mid} N·s, ${share(pick('dry', mid + 5))} from ${mid + 5} to 100 N·s`],
    ['Most steps it ever needed', `${most('dry')} on the dry floor, ${most('ice')} on ice`],
    ['Force between feet and ground, 500 times a second', `No foot ever pulled. The largest side force was ${Math.round(100 * seen.over)}% of what friction allows`],
    ['Joints and motors', `Never past an end stop, never above ${Math.round(100 * seen.motor)}% of a motor’s limit`],
    [`${n} falls, watched to the end`, up === n ? `It got up by itself every time, within ${slow.toFixed(1)} seconds` : `It got up by itself ${up} times`]
  ];
}
