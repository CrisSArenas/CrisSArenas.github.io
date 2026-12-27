/* One leg: two hip motors and one knee motor. Meters and radians. In the body frame x points forward, y up and z to the right.
   Joint 0 moves the leg sideways (positive is outward), joint 1 swings the thigh (positive is forward), joint 2 bends the knee. */

export type V3 = [number, number, number];

/* an illustrative machine of about 30 kg */
export const ROBOT = {
  mass: 30, /* effective mass at the end of each leg */ foot: .8, /* the body about its own center: roll, yaw, pitch */ inertia: [.5, 1.8, 1.6] as V3,
  hipX: .31, hipZ: .09, side: .12, thigh: .31, shank: .32, radius: .028, height: .47,
  /* strongest torque of each motor in N m, its fastest speed in rad/s, and the spinning mass of the motor felt at the joint */
  torque: [60, 60, 90] as V3, speed: 16, armature: .08
};
/* front left, front right, rear left, rear right */
export const LEGS = ['Front left', 'Front right', 'Rear left', 'Rear right'] as const;
export const HIPS: V3[] = [[ROBOT.hipX, 0, -ROBOT.hipZ], [ROBOT.hipX, 0, ROBOT.hipZ], [-ROBOT.hipX, 0, -ROBOT.hipZ], [-ROBOT.hipX, 0, ROBOT.hipZ]];
export const SIDE = [-1, 1, -1, 1];
export const LIMITS: [number, number][] = [[-.8, 1.35], [-3, 3], [.3, 2.75]];

const { thigh: L1, shank: L2, side: D } = ROBOT;

/* where the knee and the foot are, measured from the hip */
export function forward(leg: number, q: ArrayLike<number>): { knee: V3; foot: V3 } {
  const s = SIDE[leg]!, f = -s * q[0]!, c = Math.cos(f), n = Math.sin(f), a = q[1]!, b = a + q[2]!;
  const kx = L1 * Math.sin(a), ky = -L1 * Math.cos(a), x = kx + L2 * Math.sin(b), y = ky - L2 * Math.cos(b), z = s * D;
  return { knee: [kx, ky * c - z * n, ky * n + z * c], foot: [x, y * c - z * n, y * n + z * c] };
}

const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const wrap = (a: number) => a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a;

/* the exact joint angles that put the foot at a point measured from the hip. A point that is too far or too close is answered with the nearest
   one the leg can reach. There are two mirrored answers: the leg hangs below the hip, or (`up`) reaches over the back. */
const MIN = Math.hypot(L1 + L2 * Math.cos(LIMITS[2]![1]), L2 * Math.sin(LIMITS[2]![1])), MAX = Math.hypot(L1 + L2 * Math.cos(LIMITS[2]![0]), L2 * Math.sin(LIMITS[2]![0]));
export function inverse(leg: number, [x, y, z]: V3, up = false): V3 {
  const s = SIDE[leg]!, flat = Math.sqrt(Math.max(0, y * y + z * z - D * D)), Y = up ? flat : -flat;
  /* turn the leg's own plane until it holds the foot, then solve the triangle of thigh and shank */
  const f = wrap(Math.atan2(z, y) - Math.atan2(s * D, Y)), d = clamp(Math.hypot(x, Y), MIN, MAX);
  const k = Math.acos(clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1)), h = wrap(Math.atan2(x, -Y) - Math.atan2(L2 * Math.sin(k), L1 + L2 * Math.cos(k)));
  return [clamp(-s * f, ...LIMITS[0]!), clamp(h, ...LIMITS[1]!), clamp(k, ...LIMITS[2]!)];
}
