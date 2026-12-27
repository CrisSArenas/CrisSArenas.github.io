/* A rocket stage falls at a steady 200 meters a second and has to stop at the ground. Straight down, no wind, constant mass, no air drag while
   it brakes. Thrust, lowest power, fuel use and speed are those of the stage in the simulation of the website; its mass is a middle value. */
export const STAGE = { thrust: 800e3, low: .38, isp: 285, mass: 30e3, speed: 200, g: 9.80665, fuel: 6000 };
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

export function simModel(params = {}, variant = 'corrected') {
  const startAt = Number(params.startAt ?? 2000), set = Number(params.power ?? 75), { thrust, low, isp, mass, speed, g, fuel } = STAGE, weight = mass * g;
  /* the power that stops the stage exactly at the ground, if the engine can give it */
  const exact = mass * (g + speed * speed / (2 * startAt)) / thrust, power = variant === 'corrected' ? Math.min(1, Math.max(low, exact)) : set / 100;
  const brake = power * thrust / mass - g, distance = speed * speed / (2 * brake), over = startAt - distance, atGround = over < -.5 ? Math.sqrt(speed * speed - 2 * brake * startAt) : 0;
  const lands = Math.abs(over) <= .5, seconds = atGround ? (speed - atGround) / brake : speed / brake, used = power * thrust / (isp * g) * seconds;
  return { startAt, power, powerPct: round(power * 100), brake, distance: round(distance), stopsAt: atGround || lands ? 0 : round(over), hitsAt: round(atGround), lands, seconds: round(seconds, 1), fuelKg: round(used / 10) * 10, fuelLeftKg: round((fuel - used) / 10) * 10, lowestPushTonnes: round(low * thrust / g / 1000, 1), weightTonnes: mass / 1000, state: lands ? 'lands' : atGround ? 'late' : 'early', weight };
}
