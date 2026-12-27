/* One joint of the arm: a motor, a strain-wave gear with 100 teeth in a ring of 102, a brake, and a load at the end of a lever.
   A teaching model: torque and speed only, no heat, no bending, no weight of the arm itself. */
export const JOINT = { cup: 100, ring: 102, kept: .8, motorLimit: .5, brake: .6, reach: .7, g: 9.81 };
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

export function simModel(params = {}, variant = 'on') {
  const loadKg = Number(params.loadKg ?? 2), motorRpm = Number(params.motorRpm ?? 750), slow = Number(params.slow ?? 1), apart = Number(params.apart ?? 0), power = variant !== 'off';
  /* one turn of the oval moves the cup back by the missing teeth */
  const ratio = JOINT.cup / (JOINT.ring - JOINT.cup), armNm = loadKg * JOINT.g * JOINT.reach;
  /* lifting: friction in the gear eats a fifth. Holding with the brake: the plain share of the load */
  const motorNm = armNm / (ratio * JOINT.kept), brakeNm = armNm / ratio, lifts = power && motorNm <= JOINT.motorLimit, moving = lifts && motorRpm > 0;
  return { power, loadKg, motorRpm: moving ? motorRpm : 0, slow, apart, ratio, armNm: round(armNm, 1), motorNm: round(motorNm, 2), brakeNm: round(brakeNm, 2), effortPct: round(motorNm / JOINT.motorLimit * 100), lifts, held: !power && brakeNm <= JOINT.brake,
    armDegPerSec: moving ? round(motorRpm / ratio * 6, 1) : 0 };
}
