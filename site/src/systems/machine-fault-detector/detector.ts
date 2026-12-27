/* Runs the firmware itself: the C source of firmware/fault-detector, through the interpreter in lib/tinyc. */
import { Program } from '../../lib/tinyc.ts';
import { FAULTS, type Fault } from './signal.ts';

export const WINDOW = 2048, ORDERS = 48;
export interface Verdict { fault: Fault; /* 0 to 1 */ sure: number; scores: number[]; rhythm: number[] }
export class Detector {
  private p: Program;
  constructor(source: string) { this.p = new Program(source); }
  hear(samples: Int16Array, turnsPerSecond: number): Verdict {
    this.p.call('restart');
    for (const s of samples) this.p.call('push', [s]);
    const best = this.p.call('decide', [turnsPerSecond]), scores = FAULTS.map((_, i) => this.p.read('scores', i)), top = Math.max(...scores), e = scores.map(s => Math.exp((s - top) / 4200)), all = e.reduce((a, b) => a + b, 0);
    return { fault: FAULTS[best]!, sure: e[best]! / all, scores, rhythm: Array.from({ length: ORDERS }, (_, i) => this.p.read('inputs', i)) };
  }
}
