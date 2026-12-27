/* What the firmware is doing right now, in plain words. Everything is read from the running C program or measured on the drone. */
import { MODE, WHY, type Flight } from './sim.ts';

export type Tone = 'calm' | 'busy' | 'warn';
export interface State {
  mode: number; reason: number; refused: number; tilt: number; height: number; silent: number; heard: boolean; gyros: [boolean, boolean]; noticed: number; weak: number; motors: number[]; balance: boolean; started: boolean; airborne: boolean;
  shoved: boolean; caught: { tilt: number; time: number | null; letGo: boolean } | null; wrecked: boolean; radio: boolean; time: number;
}
export function look(f: Flight): State {
  const c = f.chip, r = (n: string, i = 0) => c.read(n, i);
  return {
    mode: r('mode'), reason: r('reason'), refused: r('refused'), tilt: f.tilt, height: Math.max(0, f.height), silent: r('radio_silent_us') / 1e6, heard: r('radio_silent_us') < 1e5, gyros: [r('gyro_ok', 0) === 1, r('gyro_ok', 1) === 1], noticed: f.noticed, weak: r('weak_motor'),
    motors: [0, 1, 2, 3].map(i => r('motor', i)), balance: r('balance_on') === 1, started: r('alive') > 0, airborne: f.height > .03, shoved: !!f.shove, caught: f.caught && { tilt: f.caught.tilt, time: f.caught.time, letGo: f.caughtBy === 'off' }, wrecked: f.wrecked, radio: f.radio, time: f.time
  };
}
const deg = (r: number) => `${Math.round(r * 180 / Math.PI)}°`, sec = (s: number) => `${s.toFixed(1)} seconds`;
export const MOTORS = ['front right', 'front left', 'back right', 'back left'];

export function say(s: State): { title: string; text: string; tone: Tone } {
  const dead = s.gyros[0] ? 2 : 1, both = !s.gyros[0] && !s.gyros[1];
  if (s.mode === MODE.off) {
    if (s.refused) return { tone: 'warn', title: 'It refuses to start.', text: s.refused === 1 ? `It is tilted by ${deg(s.tilt)}. More than 15° is not safe.` : s.refused === 3 ? 'One gyro is broken. It does not take off without a spare.' : s.refused === 4 ? 'It has not been standing still for a full second.' : 'The throttle is up. The motors would start with a jump.' };
    if (s.reason === WHY.gyro && both) return { tone: 'warn', title: 'No gyro left. Motors off.', text: 'Without a gyro it cannot tell which way it is turning. Falling is safer than flying off blind.' };
    if (s.reason === WHY.gyro) return { tone: 'warn', title: 'Down safely, motors off.', text: `It landed on gyro ${3 - dead}. It will not start again until gyro ${dead} is repaired.` };
    if (s.reason === WHY.radio) return { tone: 'warn', title: 'Landed, motors off.', text: 'Nobody told it to. That is what it does when the radio stays silent.' };
    if (s.reason === WHY.tipping) return { tone: 'warn', title: 'Tipped over. Motors off.', text: 'It was lying on its side, and turning propellers would only do harm.' };
    return { tone: 'calm', title: 'Checking itself.', text: 'The motors stay off until it stands level and still, and both gyros work.' };
  }
  if (s.reason === WHY.gyro) return { tone: 'warn', title: `Gyro ${dead} rejected. Landing.`, text: `Its readings stopped making sense. The code noticed after ${Math.round(s.noticed * 1000)} ms and changed to gyro ${3 - dead}. There is no other spare, so it lands.` };
  if (s.reason === WHY.timing) return { tone: 'warn', title: 'Too many late runs. Landing.', text: 'Something else is keeping the processor busy.' };
  if (!s.balance) return { tone: 'warn', title: 'Balance switched off.', text: 'All four motors get the same power, and nothing corrects them. It tips over at once.' };
  if (s.mode === MODE.hold) return { tone: 'warn', title: 'The radio is silent.', text: `No message for ${sec(s.silent)}. It stays level, keeps its height, and waits.` };
  if (s.mode === MODE.land) return { tone: 'warn', title: 'Nobody answers. Landing.', text: `The radio has been silent for ${sec(s.silent)}. It comes down at half a meter per second.` };
  if (s.caught && s.caught.time === null) return { tone: 'busy', title: 'Catching itself.', text: `Tilted by ${deg(s.caught.tilt)}. The motors on the low side pull harder.` };
  if (s.weak) return { tone: 'warn', title: `Motor ${s.weak} is weak.`, text: `The one at the ${MOTORS[s.weak - 1]} has to turn ${Math.round((s.motors[s.weak - 1]! / ((s.motors.reduce((a, b) => a + b, 0) - s.motors[s.weak - 1]!) / 3) - 1) * 100)}% faster than the others. It still flies level, and it tells the pilot.` };
  if (s.caught?.time) return { tone: 'busy', title: 'Caught.', text: s.caught.letGo ? `Without the balance it tipped over by ${deg(s.caught.tilt)} in less than a second. Back on, the code had it level again after ${sec(s.caught.time)}.` : `It tilted by ${deg(s.caught.tilt)}, and was level again after ${sec(s.caught.time)}.` };
  if (!s.airborne || s.height < 1) return { tone: 'calm', title: 'Taking off.', text: 'Every check passed, so the motors were allowed to start.' };
  return { tone: 'calm', title: 'Holding level.', text: 'The C code measures the tilt and corrects the motors 500 times a second.' };
}
