/* A drone that stands still in the wind. Its propellers push only along its own upright, so it has to lean until a part of that push cancels the wind.
   Mass, drag and the largest lean are those of the drone on the website. Steady state: no turbulence, no motor lag. */
export const DRONE = { mass: 3.6, g: 9.81, area: .05, rotorDrag: .25, air: 1.2, maxLean: 38, home: 5 };
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;
export const windForce = v => (.5 * DRONE.air * DRONE.area * v + DRONE.rotorDrag) * v;
export const leanFor = v => Math.atan(windForce(v) / (DRONE.mass * DRONE.g)) * 180 / Math.PI;

export function simModel(params = {}, variant = 'hold') {
  const wind = Number(params.wind ?? 10), gust = Number(params.gust ?? 0), way = variant === 'home' ? DRONE.home : 0, weight = DRONE.mass * DRONE.g, steady = wind + way, worst = steady + gust;
  const lean = leanFor(steady), worstLean = leanFor(worst), side = windForce(worst), push = Math.hypot(weight, side);
  return { wind, gust, way, steady, worst, leanExact: lean, worstExact: worstLean, lean: round(lean), worstLean: round(worstLean), sideN: round(side), weightN: round(weight), pushN: round(push), pushPct: round(100 * push / weight), limit: DRONE.maxLean, holds: worstLean <= DRONE.maxLean };
}
