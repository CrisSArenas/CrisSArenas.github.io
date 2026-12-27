/* How many orders an hour a fleet of a given size delivers. The page and the proof use the same function, so they show the same figures. */
import { createFleet } from './sim.ts';

export const SIZES = [4, 8, 12, 16, 20, 24, 28, 36, 51], WARM = 4, SPAN = 12, SEEDS = [1, 2, 3];

export function measured(robots: number): number {
  let done = 0;
  for (const seed of SEEDS) {
    const f = createFleet({ robots, seed, stream: 30 });
    f.run(WARM);
    done -= f.done;
    f.run(SPAN);
    done += f.done;
  }
  return Math.round(done / SEEDS.length / SPAN * 60);
}
