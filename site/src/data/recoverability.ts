/* Results of the simulated robot task in "Recoverability Margins" (2026), copied from the paper's robotics table
   (tables/rob_main.tex, 7 conditions). Collision rate in percent; the budget is 5%. Simulation only, no hardware. */
export type Condition = 'nominal' | 'ice' | 'traction' | 'sensing' | 'actuation' | 'combined' | 'severe';
export const CONDITIONS: { id: Condition; label: string; plain: string }[] = [
  { id: 'nominal', label: 'As modeled', plain: 'The world behaves the way the controller expects.' },
  { id: 'ice', label: 'More ice', plain: 'Ice is about three times as common as the controller expects.' },
  { id: 'traction', label: 'Lower traction', plain: 'Every surface grips less than expected.' },
  { id: 'sensing', label: 'Worse sensing', plain: 'The traction measurement is noisier and drops out more often.' },
  { id: 'actuation', label: 'Slower actuation', plain: 'The motors respond later, with more damping and noise.' },
  { id: 'combined', label: 'Combined', plain: 'More ice, lower traction and worse sensing at the same time.' },
  { id: 'severe', label: 'Severe', plain: 'Ice far more slippery than any case the controller was designed for.' }
];
export const BUDGET = 5;
export interface Controller { id: string; name: string; plain: string; ours: boolean; time: number; rate: Record<Condition, number> }
const row = (id: string, name: string, plain: string, ours: boolean, time: number, r: number[]): Controller =>
  ({ id, name, plain, ours, time, rate: Object.fromEntries(CONDITIONS.map((c, i) => [c.id, r[i]])) as Record<Condition, number> });
export const CONTROLLERS: Controller[] = [
  row('rmc-robust', 'RMC, robust', 'The paper’s method, with a certificate that covers a set of possible worlds', true, 18.5, [0, 0, 0, 0, 0, 3, 29]),
  row('rmc-adaptive', 'RMC, adaptive', 'The same, and more cautious once it meets more ice than predicted', true, 18.5, [0, 0, 0, 0, 0, 3, 27]),
  row('rmc-nominal', 'RMC, nominal', 'The same, trusting a single model of the world', true, 17.7, [0, 1, 13, 1, 0, 36, 32]),
  row('robust-mpc', 'Robust MPC', 'Plans as if there were ice everywhere', false, 18.7, [0, 0, 9, 0, 0, 27, 33]),
  row('shield', 'Worst-case shield', 'Overrides any action that could fail in the worst case', false, 18.1, [0, 0, 11, 0, 0, 30, 34]),
  row('cc-mpc', 'Chance-constrained MPC', 'Limits the risk of the next second only', false, 16.3, [11, 24, 20, 8, 0, 51, 39]),
  row('threshold', 'Threshold shield', 'Limits the risk of each decision, and does not add up what it already spent', false, 15.8, [17, 32, 29, 17, 9, 59, 39]),
  row('ppo', 'Learned policy (PPO-Lagrangian)', 'Reinforcement learning with a penalty for collisions', false, 21.9, [32, 52, 42, 32, 0, 64, 44]),
  row('mpc', 'Standard MPC', 'Plans for the most likely surface, with dry ground ahead', false, 14.2, [60, 84, 62, 62, 50, 90, 62])
];
