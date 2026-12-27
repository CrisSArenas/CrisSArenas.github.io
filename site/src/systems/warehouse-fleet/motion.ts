/* How a robot moves: straight runs from standstill to standstill, and quarter turns on the spot.
   A run speeds up, holds its top speed and brakes. Two runs that start together are identical until the shorter one starts to brake,
   so a robot can decide late whether it stops at the next cell or drives on. */
import { W } from './floor.ts';

export interface Drive { speed: number; accel: number; turn: number }
/* meters and seconds; index 0 is an empty robot, index 1 a robot that carries a shelf */
export const DRIVES: [Drive, Drive] = [{ speed: 1.8, accel: 1, turn: 1.1 }, { speed: 1.3, accel: .6, turn: 1.7 }];
export const HARD_BRAKE = 3, LIFT = 2, BODY = .47;
/* a cell is given free this long after the last part of the robot has left it */
export const MARGIN = .15;

/* time at which a run of n meters starts to brake, and the time it takes in total */
export const brakeAt = (d: Drive, n: number) => n <= 0 ? 0 : n >= d.speed ** 2 / d.accel ? n / d.speed : Math.sqrt(n / d.accel);
export const runTime = (d: Drive, n: number) => n <= 0 ? 0 : n >= d.speed ** 2 / d.accel ? n / d.speed + d.speed / d.accel : 2 * Math.sqrt(n / d.accel);
/* meters travelled after t seconds of a run of n meters */
export function along(d: Drive, n: number, t: number): number {
  const total = runTime(d, n);
  if (t <= 0) return 0;
  if (t >= total) return n;
  const b = brakeAt(d, n), up = Math.min(b, d.speed / d.accel);
  if (t <= up) return d.accel * t * t / 2;
  if (t <= b) return d.accel * up * up / 2 + d.speed * (t - up);
  return n - d.accel * (total - t) ** 2 / 2;
}
export function speedAt(d: Drive, n: number, t: number): number {
  const total = runTime(d, n);
  return t <= 0 || t >= total ? 0 : Math.min(d.accel * t, d.speed, d.accel * (total - t));
}
/* the inverse: when has a run of n meters travelled s of them */
export function timeAt(d: Drive, n: number, s: number): number {
  if (s >= n) return runTime(d, n);
  const b = brakeAt(d, n), up = Math.min(b, d.speed / d.accel), s1 = d.accel * up * up / 2, s2 = s1 + d.speed * (b - up);
  if (s <= s1) return Math.sqrt(2 * s / d.accel);
  if (s <= s2) return up + (s - s1) / d.speed;
  return runTime(d, n) - Math.sqrt(2 * (n - s) / d.accel);
}

/* Tables for whole cells. A robot owns cell i of a run from TAKE[i], the last moment at which it could still stop before it,
   until GIVE[n][i], when its last part has left it. */
const N = W + 1;
export interface Table { d: Drive; time: Float64Array; brake: Float64Array; take: Float64Array; give: Float64Array[]; pass: Float64Array }
export const TABLES = DRIVES.map(d => {
  const ks = Array.from({ length: N + 1 }, (_, n) => n);
  return {
    d, time: Float64Array.from(ks, n => runTime(d, n)), brake: Float64Array.from(ks, n => brakeAt(d, n)), take: Float64Array.from(ks, i => brakeAt(d, i - 1)),
    give: ks.map(n => Float64Array.from({ length: n + 1 }, (_, i) => timeAt(d, n, i + .5 + BODY) + MARGIN)), pass: Float64Array.from(ks, i => timeAt(d, 999, i + .5 + BODY) + MARGIN)
  } as Table;
}) as [Table, Table];
