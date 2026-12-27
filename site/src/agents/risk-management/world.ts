/* A fictional $800 million portfolio that looks diversified: twelve holdings of different kinds.
   Underneath, four of them depend on the same thing. The agent has to find out which. */
import { round, sum } from '../stats.ts';

export const DRIVERS = ['Economic growth', 'Interest rates', 'Credit', 'AI spending', 'Commodities', 'Own risk'] as const;
export type Driver = (typeof DRIVERS)[number];
/* `look` is what each holding owns or depends on, in words; `beta` its sensitivity to each driver, in percent of value for a one-sigma month */
export interface Holding { name: string; kind: string; million: number; look: string; beta: number[] }
const H = (name: string, kind: string, million: number, beta: number[], look: string): Holding => ({ name, kind, million, look, beta });
export const HOLDINGS: Holding[] = [
  H('Global equity index', 'Stocks', 130, [3.6, .5, .4, .7, .2, .4], 'About 1,400 companies. The largest six build or run data centers.'),
  H('US small companies', 'Stocks', 60, [4.3, .8, .9, .1, .2, 1.1], 'Local banks, services and industry.'),
  H('Technology growth fund', 'Stocks', 55, [2.3, .8, .2, 5.2, 0, 1.6], 'Thirty companies: chip makers, cloud providers and software.'),
  H('Venture capital fund', 'Private', 70, [1.4, .3, .2, 5.6, 0, 2.4], 'Sixty-one start-ups. Forty of them sell AI products or tools for AI.'),
  H('Data center real estate', 'Real estate', 60, [1.1, 1.3, .4, 4.6, .1, 1.2], 'Buildings rented for fifteen years to three cloud companies.'),
  H('Convertible bond fund', 'Bonds', 45, [1, .5, .9, 3.4, 0, .9], 'Bonds that can become shares. Two thirds were issued by semiconductor and server companies.'),
  H('Government bonds', 'Bonds', 120, [-.6, -1.6, 0, 0, 0, .2], 'Treasury bonds with an average life of seven years.'),
  H('Corporate bonds', 'Bonds', 75, [.4, -1.3, 1.1, .1, 0, .4], 'Investment grade companies from all sectors.'),
  H('Infrastructure fund', 'Private', 50, [1, .4, .3, .4, .5, 1.3], 'Toll roads, water, and power lines.'),
  H('Energy producers', 'Stocks', 35, [1.6, 0, .4, .9, 3.9, 1.8], 'Oil, gas, and electricity. Part of the growth is demand from data centers.'),
  H('Trend following fund', 'Hedge fund', 55, [-.7, -.5, 0, -.3, .8, 2.3], 'Follows prices up and down in sixty markets.'),
  H('Gold', 'Commodity', 45, [-.2, -.6, 0, 0, 2.6, 2.6], 'Physical gold.')
];
export const HEDGES: Record<string, { cost: number; beta: number[]; what: string }> = {
  'Sell technology futures': { cost: .4, beta: [-2.4, -.7, -.2, -5, 0, -.3], what: 'Falls when technology rises, and the other way round' },
  'Sell broad stock futures': { cost: .1, beta: [-3.8, -.5, -.4, -.8, -.2, -.1], what: 'Protects against a fall of the whole stock market' },
  'Buy government bond futures': { cost: .1, beta: [-.6, -1.8, 0, 0, 0, -.1], what: 'Usually rises when growth weakens' },
  'Buy gold': { cost: .2, beta: [-.2, -.6, 0, 0, 2.6, 2.6], what: 'Often holds its value in a crisis' }
};
export type Shock = 'AI spending stops' | 'Recession' | 'Interest rates jump' | 'Oil shock';
/* moves of each driver, in sigmas */
export const SHOCKS: Record<Shock, number[]> = { 'AI spending stops': [-1.6, .4, -1, -5, -.5, 0], Recession: [-3.6, 1.6, -3, -1.5, -2, 0], 'Interest rates jump': [-.8, -4, -1, -.8, 0, 0], 'Oil shock': [-1.4, -1.2, -.8, -.3, 4, 0] };

export interface World { holdings: Holding[]; hedge: { name: string; million: number } | null; limits: { driver: number; loss: number } }
export const world = (): World => ({ holdings: HOLDINGS, hedge: null, limits: { driver: 35, loss: 8 } });
export const total = (w: World) => sum(w.holdings.map(h => h.million));
export const exposure = (w: World): number[] => DRIVERS.slice(0, 5).map((_, k) => (sum(w.holdings.map(h => h.million * h.beta[k]!)) + (w.hedge ? w.hedge.million * HEDGES[w.hedge.name]!.beta[k]! : 0)) / total(w));
/* share of the monthly variance that comes from each driver, in percent */
export function byDriver(w: World): { driver: Driver; share: number }[] {
  const T = total(w), v = [...exposure(w).map(e => e * e), sum(w.holdings.map(h => (h.million * h.beta[5]! / T) ** 2)) + (w.hedge ? (w.hedge.million * HEDGES[w.hedge.name]!.beta[5]! / T) ** 2 : 0)], all = sum(v);
  return DRIVERS.map((driver, i) => ({ driver, share: round(v[i]! / all * 100, 0) }));
}
export const volatility = (w: World) => { const T = total(w); return Math.sqrt(sum(exposure(w).map(e => e * e)) + sum(w.holdings.map(h => (h.million * h.beta[5]! / T) ** 2)) + (w.hedge ? (w.hedge.million * HEDGES[w.hedge.name]!.beta[5]! / T) ** 2 : 0)) * Math.sqrt(12); };
export function stress(w: World, s: Shock) {
  const m = SHOCKS[s], rows = w.holdings.map(h => ({ name: h.name, loss: round(sum(h.beta.slice(0, 5).map((b, k) => b * m[k]!)) / 100 * h.million, 1) })), hedge = w.hedge ? sum(HEDGES[w.hedge.name]!.beta.slice(0, 5).map((b, k) => b * m[k]!)) / 100 * w.hedge.million : 0, all = sum(rows.map(r => r.loss)) + hedge;
  return { rows, hedge: round(hedge, 1), percent: round(all / total(w) * 100, 1), million: round(all, 0) };
}
/* economic growth is the risk every portfolio is paid for, so the limit applies to everything else */
export const biggest = (w: World) => byDriver(w).filter(d => d.driver !== 'Own risk' && d.driver !== 'Economic growth').sort((a, b) => b.share - a.share)[0]!;
export const worst = (w: World) => (Object.keys(SHOCKS) as Shock[]).map(s => ({ s, p: stress(w, s).percent })).sort((a, b) => a.p - b.p)[0]!;
export const inside = (w: World) => biggest(w).share <= w.limits.driver && worst(w).p >= -w.limits.loss;
/* each holding's part of the whole risk, in percent */
export function byHolding(w: World): { name: string; money: number; risk: number }[] {
  const T = total(w), e = exposure(w), part = w.holdings.map(h => sum(e.map((x, k) => x * h.million * h.beta[k]! / T)) + (h.million * h.beta[5]! / T) ** 2), all = sum(part);
  return w.holdings.map((h, i) => ({ name: h.name, money: round(h.million / T * 100, 1), risk: round(part[i]! / all * 100, 1) }));
}
export const AI_HOLDINGS = ['Technology growth fund', 'Venture capital fund', 'Data center real estate', 'Convertible bond fund'];
