/* Two robots on a floor of one-meter squares. The first drives along x, the second along z, both at one meter a second, and both cross the square in the middle.
   A square is booked from the moment a robot touches it until it has left it, plus a safety margin. Constant speed: the planner of the website also counts braking and turning. */
export const FLOOR = { cells: 7, cross: 3, body: .47, speed: 1, margin: .15 };
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;
/* from when until when a robot owns the square number k of its way */
export const booking = (k, start, margin) => [start + (k - .5 - FLOOR.body) / FLOOR.speed - margin, start + (k + .5 + FLOOR.body) / FLOOR.speed + margin];

export function simModel(params = {}, variant = 'margin') {
  const wait = Number(params.wait ?? 0), margin = variant === 'bare' ? 0 : FLOOR.margin, a = booking(FLOOR.cross, 0, margin), b = booking(FLOOR.cross, wait, margin);
  const shared = Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])), near = 2 * FLOOR.body;
  /* two square robots touch when they are close along both directions at once */
  const touches = wait < 2 * near, touchAt = touches ? wait + FLOOR.cross - near : 0;
  return { wait, margin, sharedExact: shared, shared: round(shared, 1), free: shared < 1e-9, touches, touchAt: round(touchAt, 1), touchExact: touchAt, booked: round(a[1] - a[0], 1), arrives: round(wait + FLOOR.cells - 1, 2) };
}
