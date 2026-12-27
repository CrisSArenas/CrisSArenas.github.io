import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Detector } from './detector.ts';
import { FAULTS, record } from './signal.ts';

const file = (n: string) => fs.readFileSync(fileURLToPath(new URL(`../../../../firmware/fault-detector/${n}`, import.meta.url)), 'utf8');
export interface Result { motors: number; right: number; rightWith32Bit: number; falseAlarms: number; missed: number; wrongPart: number; byDamage: { damage: number; right: number }[]; weightBytes: number; samples: { motor: number[]; scores: number[] }[] }

export function prove(): [string, string][] {
  const r = JSON.parse(file('result.json')) as Result, source = file('detector.gen.c');
  /* the same recordings, once through the C compiler and once through the interpreter of this page; both start fresh each time */
  const same = r.samples.filter(s => { const [k, damage, speed, noise, seed] = s.motor as [number, number, number, number, number]; return new Detector(source).hear(record({ fault: FAULTS[k]!, damage, speed, noise, seed }), speed).scores.join() === s.scores.join(); }).length;
  const small = r.byDamage[0]!, large = r.byDamage.at(-1)!;
  return [
    [`${r.motors.toLocaleString('en-US')} simulated motors it had never heard`, `${r.right}% judged correctly from a quarter of a second`],
    ['Healthy motors reported as broken', `${r.falseAlarms}%`],
    ['Small damage, and large damage', `${small.right}% and ${large.right}% named correctly`],
    ['What 8-bit numbers cost against 32-bit ones', `${Math.abs(r.rightWith32Bit - r.right).toFixed(2)} percentage points`],
    ['Size of everything it learned', `${r.weightBytes} bytes`],
    [`${r.samples.length} recordings through the C compiler and through this page`, same === r.samples.length ? 'Identical to the last digit' : `${r.samples.length - same} differ`]
  ];
}
