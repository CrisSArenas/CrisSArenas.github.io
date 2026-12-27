/* A ball bearing with eight balls. The inner ring turns with the shaft, the outer ring stands still, the balls roll between them.
   The rhythm of the knocks follows from geometry alone: ball diameter 0.2375 of the pitch diameter, contact angle zero, no slip. */
export const BEARING = { balls: 8, ratio: .2375 };
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

export function simModel(params = {}, variant = 'outer') {
  const speed = Number(params.speed ?? 40), damage = Number(params.damage ?? 60), slow = Number(params.slow ?? 50), { balls, ratio } = BEARING;
  const cage = (1 - ratio) / 2, perTurn = variant === 'outer' ? balls * cage : variant === 'inner' ? balls * (1 - cage) : 0;
  return { speed, damage: perTurn ? damage : 0, slow, where: variant, cage: round(cage, 2), cageExact: cage, perTurn: round(perTurn, 2), perSecond: round(perTurn * speed, 0) };
}
