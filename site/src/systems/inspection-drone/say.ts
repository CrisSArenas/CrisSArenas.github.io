/* What the drone is doing and why, in ordinary words. Everything here is read from the flight; nothing is assumed. */
import { DRONE, RULES, type Flight } from './sim.ts';
import { FLY, PAD, SHOTS } from './plan.ts';
import { KINDS, type Damage } from './turbine.ts';

const speed = (v: number) => `${v.toFixed(v < 10 && v % 1 ? 1 : 0)} m/s`, pct = (v: number) => `${Math.round(v * 100)}%`;
export const where = (d: Damage) => `${KINDS[d.kind]}, blade ${d.blade + 1}, ${d.side > 0 ? 'front' : 'back'}, ${Math.round(d.r)} m from the hub`;
const places = (n: number) => n === 0 ? 'It found no damage' : n === 1 ? 'It found one damaged place' : `It found ${['', '', 'two', 'three', 'four'][n]} damaged places`;

export function say(f: Flight): { now: string; why: string; tone: 'calm' | 'care' } {
  const calm = (now: string, why: string) => ({ now, why, tone: 'calm' as const }), care = (now: string, why: string) => ({ now, why, tone: 'care' as const }), have = pct(f.atBreak);
  const reasons: Record<string, string> = {
    battery: `At ${have} the battery was only just enough for the way home, so it did not wait any longer.`,
    wind: `The wind stayed above ${RULES.stay} m/s, its limit in the air.`,
    link: `It heard nothing from the ground for ${RULES.silence} seconds, so it follows the plan it carries on board.`,
    close: 'Its position was wrong, and it drifted to the blade. A separate distance sensor noticed, and pushed it away.',
    person: 'You called it back.', done: `${places(f.found.length)}.`
  };
  if (f.phase === 'crashed') return care('The flight has failed.', 'This should not happen. Please start again.');
  if (f.phase === 'refused') return care('It will not take off.', `The wind is ${speed(f.wind.target)}. The limit for taking off is ${RULES.takeoff} m/s.`);
  if (f.phase === 'ready') return calm('Ready to inspect.', f.wind.target > RULES.takeoff ? `The wind is ${speed(f.wind.target)}, above its limit of ${RULES.takeoff} m/s. It will not take off.` : 'It will fly along both sides of all three blades, and photograph them.');
  if (f.phase === 'landed') {
    if (f.reason === 'done') return calm(`Landed. ${places(f.found.length)}.`, `${f.photos.length} pictures taken, ${pct(f.charge)} of the battery left.`);
    return care('Landed early, and safely.', `${reasons[f.reason] ?? ''} It can continue where it stopped.`);
  }
  if (f.phase === 'leave') return care('Too close. It is backing away.', reasons.close!);
  if (f.phase === 'brake' || f.phase === 'home') {
    const down = f.phase === 'home' && f.p[1] < 9 && Math.hypot(f.p[0] - PAD[0], f.p[2] - PAD[2]) < 3;
    return (f.reason === 'done' ? calm : care)(down ? 'Landing.' : f.reason === 'done' ? 'All pictures taken. Flying home.' : 'Breaking off. Flying home.', reasons[f.reason] ?? '');
  }
  /* on the way */
  const shot = SHOTS[f.next], last = SHOTS[f.next - 1];
  if (f.wind.gustT >= 0 && f.wind.gustT < 3.8) return care('A gust. It leans into the wind.', f.error > .25 ? `It was pushed ${f.error.toFixed(1)} m off its path, and returns to it.` : 'It is holding its path.');
  if (f.linkLost >= 0) return care('The link is lost.', `If it stays silent for ${RULES.silence} seconds, the drone flies home by itself.`);
  if (f.drift > 0) return care('Its position is drifting toward the blade.', `It does not know yet. A separate sensor measures ${f.range.toFixed(1)} m to the blade.`);
  if (f.extra > 0) return care('The battery is draining faster.', 'It measures the loss, and keeps enough to fly home.');
  if (!shot) return calm('All pictures taken.', '');
  if (!last || f.s < f.stops[f.next]! - 9) return calm(last ? last.blade === shot.blade ? `Going around the tip of blade ${shot.blade + 1}.` : `Moving on to blade ${shot.blade + 1}.` : 'Flying up to the turbine.', last ? 'It keeps its distance and never flies between a blade and the tower.' : f.next ? 'It continues with the first picture that is missing.' : 'The way home is already planned, and stays planned at every moment.');
  return calm(`Photographing blade ${shot.blade + 1}, ${shot.side > 0 ? 'front' : 'back'}.`, `It keeps about ${Math.round(FLY.stand)} m away, and waits when a picture would be blurred.`);
}
/* the battery, and the part of it that is needed to get home from here */
export const battery = (f: Flight) => ({ left: f.charge, home: Math.min(1, f.need / DRONE.battery) });
