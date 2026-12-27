/* The vibration of an electric motor, as a small sensor on its housing would record it.
   A ball that rolls over a damaged spot gives a tiny knock. The knock makes the steel ring at several kilohertz, and the
   rhythm of the knocks says which part is damaged. The rhythm follows from the geometry of the bearing. */
import { normal, random } from '../../agents/stats.ts';

export const RATE = 8000;
export type Fault = 'healthy' | 'imbalance' | 'outer' | 'inner';
export const FAULTS: Fault[] = ['healthy', 'imbalance', 'outer', 'inner'];
/* a bearing with eight balls: ball diameter over pitch diameter, contact angle 0 */
export const BEARING = { balls: 8, ratio: .2375 };
/* knocks for each turn of the shaft */
export const KNOCKS = { outer: BEARING.balls / 2 * (1 - BEARING.ratio), inner: BEARING.balls / 2 * (1 + BEARING.ratio), cage: (1 - BEARING.ratio) / 2 };
export interface Machine { fault: Fault; /* 0 to 1 */ damage: number; /* turns of the shaft in a second */ speed: number; /* 0 to 1: other machines nearby */ noise: number; seed: number }

/* a source that can be asked for the next samples for as long as somebody listens */
export function vibration(m: Machine): (n: number) => Int16Array {
  const r = random(m.seed), g = normal(r), dt = 1 / RATE, ring = [2100 + 500 * r(), 3150 + 450 * r()], bell = ring.map(f => ({ a: 0, b: 0, c: Math.cos(2 * Math.PI * f * dt), s: Math.sin(2 * Math.PI * f * dt), d: Math.exp(-dt / (.0011 + .0008 * r())) }));
  const rate = m.fault === 'outer' ? KNOCKS.outer : m.fault === 'inner' ? KNOCKS.inner : 0, level = .75 + .5 * r(), hum = 100 + r() * 20, phase = r() * 6.28, wobble = 4 + 3 * r();
  let turn = r(), next = r(), t = 0, pink = 0, other = 0;
  return n => {
    const out = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      /* the speed is never perfectly steady */
      const speed = m.speed * (1 + .004 * Math.sin(2 * Math.PI * .7 * t + phase)); turn += speed * dt; t += dt;
      const a = 2 * Math.PI * turn;
      let x = wobble * level * (1 + (m.fault === 'imbalance' ? 9 * m.damage : 0)) * Math.sin(a) + 2 * Math.sin(2 * a + 1) + 1.5 * Math.sin(3 * a + 2) + 2.5 * Math.sin(2 * Math.PI * hum * t);
      next += rate * speed * dt;
      if (rate && next >= 1) {
        /* balls slip a little, so the rhythm is not exact; damage on the inner ring turns in and out of the loaded side */
        next -= 1 + .025 * g();
        const load = m.fault === 'inner' ? Math.max(.12, .5 + .62 * Math.cos(a)) : 1, hit = m.damage * 62 * level * load * (.85 + .3 * r());
        bell[0]!.a += hit; bell[1]!.a += hit * .7;
      }
      for (const b of bell) { const p = b.d * (b.a * b.c - b.b * b.s); b.b = b.d * (b.a * b.s + b.b * b.c); b.a = p; x += b.b; }
      /* ordinary friction, and machines in the neighborhood that also knock now and then */
      pink = .97 * pink + .25 * g(); other *= .985; if (r() < .0009 * m.noise) other += 26 * m.noise * (r() + .4);
      x += 2.4 * g() * (1 + 3.2 * m.noise) + 5 * pink + other * Math.sin(2 * Math.PI * 1500 * t);
      out[i] = Math.max(-32768, Math.min(32767, Math.round(x * 60)));
    }
    return out;
  };
}
export const record = (m: Machine, n = 2048) => { const v = vibration(m); v(400); return v(n); };
