/* A push from the side, seen as an inverted pendulum: the body moves at a constant height over the feet, and the feet can only press where they stand.
   The spot where a foot stops the body is position + speed / w, with w = √(g / height). It is the rule that the robot on the website uses as well. */
export const DOG = { height: .47, side: .21, reach: .37, g: 9.81 };
export const W = Math.sqrt(DOG.g / DOG.height);
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;
/* while the feet on the far side press as hard as they can, at their edge */
export const spotAt = (speed, t) => { const s = speed / W; return s <= DOG.side ? s : DOG.side + (s - DOG.side) * Math.exp(W * t); };
export const bodyAt = (speed, t) => DOG.side - DOG.side * Math.cosh(W * t) + speed / W * Math.sinh(W * t);

export function simModel(params = {}, variant = 'step') {
  const speed = Number(params.speed ?? 1.5), time = Number(params.time ?? .16), start = speed / W, needed = start > DOG.side, land = spotAt(speed, time), body = needed ? bodyAt(speed, time) : 0;
  /* how far the leg has to stretch out from its own hip */
  const stretch = needed ? land - body - DOG.side : 0, steps = variant === 'step' && needed, stands = !needed || (steps && stretch <= DOG.reach);
  return { speed, time, needed, steps, stands, startCm: round(start * 100), landCm: round(land * 100), sideCm: round(DOG.side * 100), stretchCm: round(stretch * 100), reachCm: round(DOG.reach * 100), start, land, body, stretch, outcome: !needed ? 'leans' : stands ? 'steps' : 'falls' };
}
