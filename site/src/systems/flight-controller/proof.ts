/* What the page may claim: every figure is measured here, with the same C source that flies on the page. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { load } from './chip.ts';
import { DRONE, MODE, ROTORS, WHY, flying, random, type Fault } from './sim.ts';

const here = (f: string) => new URL(f, import.meta.url);
export const SOURCE = fs.readFileSync(here('../../../../firmware/flight-controller/flight.c'), 'utf8').replace(/\r/g, '');
const deg = (r: number) => Math.round(r * 180 / Math.PI), num = (n: number) => n.toLocaleString('en-US'), of = (a: number, b: number) => (a === b ? 'All' : `${a} of ${b}`);

/* somebody shoves an arm of the drone, from any side, up to 3.5 newton seconds */
export function pushes(n: number) {
  const r = random(41); let caught = 0, tilt = 0, sum = 0; const times: number[] = [];
  let f = flying(SOURCE, 1);
  for (let i = 0; i < n; i++) {
    if (i && i % 25 === 0) f = flying(SOURCE, 1 + i / 25);
    f.run(1.6 + r() * .4);
    const m = ROTORS[Math.floor(r() * 4)]!, a = r() * 2 * Math.PI, J = 1 + 2.5 * r(), down = -r(), flat = Math.sqrt(1 - down * down), t = .05 + .1 * r();
    f.push([m[0] * DRONE.arm[0], .1, m[1] * DRONE.arm[1]], [Math.cos(a) * flat * J / t, down * J / t, Math.sin(a) * flat * J / t], t);
    for (let k = 0; k < 60 && f.caught!.time === null; k++) f.run(.05);
    const c = f.caught!;
    if (c.time !== null && f.mode === MODE.fly) caught++;
    times.push(c.time ?? 9); tilt = Math.max(tilt, c.tilt); sum += c.tilt;
  }
  times.sort((a, b) => a - b);
  return { n, caught, tilt, mean: sum / n, half: times[n >> 1]!, slowest: times[n - 1]! };
}
/* the radio falls silent at some moment, often right after a shove */
export function silence(n: number) {
  const r = random(7); let landed = 0, speed = 0, tilt = 0, longest = 0;
  for (let i = 0; i < n; i++) {
    const f = flying(SOURCE, 100 + i); f.run(r() * 2);
    if (r() < .6) { const a = r() * 6.28; f.push([.41, .1, .37], [Math.cos(a) * 20, -8, Math.sin(a) * 20], .1); f.run(r() * .5); }
    f.radio = false; let t = 0, near = 0;
    for (; t < 15 && f.on; t += .02) { f.run(.02); if (f.height > .01) near = -f.v[1]; }
    speed = Math.max(speed, near); tilt = Math.max(tilt, f.tilt);
    if (!f.on && f.reason === WHY.radio && f.height < .02 && !f.wrecked) landed++;
    longest = Math.max(longest, t);
  }
  return { n, landed, speed, tilt, longest };
}
/* one gyro freezes, jumps to a wrong value, or reports noise */
export function gyros(n: number) {
  const r = random(23), how: Fault[] = ['frozen', 'wrong', 'noise']; let landed = 0, slowest = 0, tilt = 0;
  for (let i = 0; i < n; i++) {
    const f = flying(SOURCE, 200 + i); f.run(r());
    f.failGyro(i % 2 as 0 | 1, how[i % 3]!);
    for (let t = 0; t < 12 && f.on; t += .05) { f.run(.05); if (f.height > .1) tilt = Math.max(tilt, f.tilt); }
    slowest = Math.max(slowest, f.noticed || 9);
    if (!f.on && f.reason === WHY.gyro && f.height < .02 && !f.wrecked) landed++;
  }
  return { n, landed, slowest, tilt };
}
/* every way in which the motors must not start, and as many harmless ones, on a bare chip without a drone */
export function starts(n: number) {
  const r = random(5); let unsafe = 0, refused = 0, safe = 0, started = 0;
  for (let i = 0; i < n; i++) {
    const kind = i % 5, c = load(SOURCE), lean = kind === 0 ? .3 + 2.8 * r() : .2 * r(), side = r() * 6.28, up = [Math.sin(lean) * Math.cos(side), Math.sin(lean) * Math.sin(side), Math.cos(lean)], throttle = kind === 1 ? 60 + Math.floor(r() * 900) : Math.floor(r() * 40), spin = kind === 2 ? (r() < .5 ? -1 : 1) * (15 + 60 * r()) * 16.4 : 0, dead = kind === 3 ? Math.floor(r() * 2) : -1, stuck = Math.round(r() * 3000 - 1500);
    const noise = () => Math.round(3 * r.normal()), raw = (g: number, v = 0) => (g === dead ? stuck : Math.round(v) + noise());
    for (let k = 0; k < 620; k++) {
      c.call('sensors_in', [...up.map(v => Math.round(v * 2048) + noise()), raw(0), raw(0), raw(0, spin), raw(1), raw(1), raw(1, spin)]);
      if (k % 10 === 0) c.call('radio_in', [throttle, 0, 0, 0, k > 560 ? 1 : 0]);
      c.call('flight_step', [k * 2000]);
    }
    const off = c.read('mode') === MODE.off && [0, 1, 2, 3].every(m => c.read('motor', m) === 0);
    if (kind < 4) { unsafe++; if (off) refused++; } else { safe++; if (!off) started++; }
  }
  return { unsafe, refused, safe, started };
}
export interface Checked { calls: number; different: number; compiler: string; source: string }
export const fingerprint = () => createHash('sha256').update(SOURCE).digest('hex').slice(0, 16);
export const checked = (): Checked => JSON.parse(fs.readFileSync(here('./checked.json'), 'utf8'));

export function prove(): [string, string][] {
  const p = pushes(200), s = silence(24), g = gyros(30), a = starts(100), c = checked();
  if (c.source !== fingerprint()) throw new Error('flight.c has changed. Run firmware/flight-controller/check.mjs again');
  return [
    [`${p.n} random shoves against one arm, from every side`, `${of(p.caught, p.n)} caught. Largest tilt ${deg(p.tilt)}°. Level again after ${p.slowest.toFixed(1)} seconds at the latest`],
    [`Radio silent at ${s.n} random moments`, `${of(s.landed, s.n)} came down slowly and landed. Touchdown at ${s.speed.toFixed(1)} m/s at most`],
    [`One gyro fails, ${g.n} times in three ways`, `Noticed within ${Math.round(g.slowest * 1000)} ms. ${of(g.landed, g.n)} landed on the other gyro`],
    [`${a.unsafe} unsafe starts: tilted, moving, throttle up, dead gyro`, `${of(a.refused, a.unsafe)} refused. ${of(a.started, a.safe)} of the safe ones started`.replace('All of the', 'All')],
    ['The C source as it runs here, compared with a C compiler', `${num(c.calls)} runs, ${c.different === 0 ? 'no difference in any bit' : `${num(c.different)} different`}`]
  ];
}
