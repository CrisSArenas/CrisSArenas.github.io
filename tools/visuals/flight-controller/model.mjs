/* The function mix() of the flight controller firmware, line by line: four wishes become four motors.
   All values are shares of the most that a motor can give. Motors: front right, front left, back right, back left. */
export const IDLE = .02, ROLL = [-1, 1, -1, 1], PITCH = [-1, -1, 1, 1], YAW = [1, -1, -1, 1];
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d, limit = (v, most) => Math.max(-most, Math.min(most, v));

export function mix(thrust, roll, pitch, yaw) {
  const part = ROLL.map((r, m) => roll * r + pitch * PITCH[m]), low = Math.min(0, ...part), high = Math.max(0, ...part), room = 1 - IDLE, scale = high - low > room ? room / (high - low) : 1;
  const turn = limit(yaw, (room - (high - low) * scale) * .5), spare = Math.abs(turn);
  let lift = thrust; if (lift < IDLE - low * scale + spare) lift = IDLE - low * scale + spare; if (lift > 1 - high * scale - spare) lift = 1 - high * scale - spare;
  return part.map((p, m) => lift + p * scale + turn * YAW[m]);
}
/* without the rule: every motor is simply cut off at its limit */
export const cut = (thrust, roll, pitch, yaw) => ROLL.map((r, m) => Math.max(0, Math.min(1, thrust + roll * r + pitch * PITCH[m] + yaw * YAW[m])));

export function simModel(params = {}, variant = 'firmware') {
  const lift = Number(params.lift ?? 40), roll = Number(params.roll ?? 0), pitch = Number(params.pitch ?? 0), yaw = Number(params.yaw ?? 0), wish = [lift, roll, pitch, yaw].map(v => v / 100), motors = (variant === 'naive' ? cut : mix)(...wish);
  const got = signs => motors.reduce((a, m, i) => a + m * signs[i], 0) / 4, gotRoll = got(ROLL), gotPitch = got(PITCH), gotYaw = got(YAW), gotLift = motors.reduce((a, m) => a + m, 0) / 4;
  const asked = Math.hypot(wish[1], wish[2]), most = Math.max(...motors.keys().map(m => wish[0] + wish[1] * ROLL[m] + wish[2] * PITCH[m] + wish[3] * YAW[m]));
  return { rule: variant === 'naive' ? 'It is cut off' : 'Lift gives way', lift, roll, pitch, yaw, motors, frontRight: round(motors[0] * 100), frontLeft: round(motors[1] * 100), backRight: round(motors[2] * 100), backLeft: round(motors[3] * 100), gotLift: round(gotLift * 100), gotRoll, gotPitch, gotYaw, turns: round(gotYaw * 100), turning: Math.abs(gotYaw) > 1e-9, balance: asked ? round(100 * (gotRoll * wish[1] + gotPitch * wish[2]) / asked ** 2) : 100, wantedMost: round(most * 100), full: Math.max(...motors) >= .9995 };
}
