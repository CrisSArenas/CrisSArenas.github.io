/* The drone in the air and the board inside it, drawn from the same Flight. */
import type { StageApi, StageOptions } from '@/three/stage';
import { makeDrone } from '@/three/models/drone.js';
import { makeBoard } from '@/three/models/board.js';
import { load, trace, type Trace } from './chip.ts';
import { DRONE, Flight, HEIGHT, MODE, ROTORS, flying, ready, type Vec } from './sim.ts';

export const PALETTE = { shell: 0xe8edef, cap: 0xc8a66b, dark: 0x46515b };
const TEAL = 0x4fc1b0, SAND = 0xd7a24a;
/* the model is drawn at 250 mm per unit */
const U = 4, LOOK = HEIGHT * U - 1.75;
export const DRONE_STAGE: StageOptions = { eye: [8.4, LOOK + 9.8, 11.4], look: [0, LOOK, 0], fov: 27, width: 10.4, span: 9, polar: [.4, 1.5], key: [2.4, 9, 3.4] };

export interface FlightView { flight: Flight; lines: Trace; restart(inAir?: boolean): void; shove(): void; slow(on: boolean): void; onBeat(fn: () => void): void }
/* where the shoves of the button land, one after the other: a corner, and a direction in newtons */
const SHOVES: [Vec, Vec][] = [[[.41, .1, -.37], [-19, -32, 13]], [[-.41, .1, .37], [20, -31, -14]], [[.41, .1, .37], [-15, -34, 9]], [[-.41, .1, -.37], [-13, -34, 11]]];

function gridPicture(T: any) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8d8d8d'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 2.5); g.fillRect(0, 0, 2.5, 256);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function fadePicture(T: any) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, '#fff'); r.addColorStop(.3, '#b4b4b4'); r.addColorStop(.62, '#333'); r.addColorStop(.86, '#080808'); r.addColorStop(1, '#000');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new T.CanvasTexture(c);
}

export function setupFlight(s: StageApi, source: string, calm: boolean, give: (v: FlightView) => void) {
  const { THREE, scene, camera, controls } = s, drone = makeDrone(PALETTE as object), lines = trace(source);
  scene.add(drone);
  const make = (air: boolean) => (air ? flying : ready)(load(source, lines), 1);
  let flight = make(calm), beat = () => {}, since = 0, total = 0, turn = 0, pace = 1, dark: boolean | null = null;
  if (!calm) flight.takeOff();

  /* the ground: a grid of half meters that travels with the drone, so that one can see it move */
  const R = 10.5, grid = gridPicture(THREE), floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshStandardMaterial({ map: grid, alphaMap: fadePicture(THREE), transparent: true, roughness: .75, depthWrite: false }));
  grid.repeat.set(R, R); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -2; scene.add(floor);
  const flat = (geo: any, color: number, opacity: number, y: number) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = -1; scene.add(m); return m; };
  flat(new THREE.RingGeometry(2.5, 2.58, 96), TEAL, .8, .01); flat(new THREE.CircleGeometry(.09, 32), TEAL, .8, .01);

  /* one line over every motor: as long as its pull */
  const good = new THREE.MeshBasicMaterial({ color: TEAL }), bad = new THREE.MeshBasicMaterial({ color: SAND }), pull = ROTORS.map(([x, z]) => {
    const g = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, 1, 10), good), tip = new THREE.Mesh(new THREE.ConeGeometry(.095, .24, 20), good);
    shaft.geometry.translate(0, .5, 0); g.add(shaft, tip); g.position.set(x * DRONE.arm[0] * U, .62, z * DRONE.arm[1] * U); drone.add(g);
    return { g, shaft, tip, long: 0 };
  });

  /* the hand that pushes */
  const hand = new THREE.Group(), skin = new THREE.MeshBasicMaterial({ color: 0xf0b95a, transparent: true, opacity: 0, toneMapped: false }); let shown = 0;
  { const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 1.5, 14), skin), tip = new THREE.Mesh(new THREE.ConeGeometry(.2, .5, 28), skin); shaft.position.y = -1.25; tip.position.y = -.25; hand.add(shaft, tip); hand.visible = false; scene.add(hand); }
  const v = new THREE.Vector3(), aim = new THREE.Vector3(), q = new THREE.Quaternion();
  const shoveAt = (at: Vec, force: Vec) => {
    if (!flight.on) return;
    flight.push(at, force);
    v.set(...at).multiplyScalar(U).applyQuaternion(drone.quaternion).add(drone.position); aim.set(...force).normalize();
    hand.position.copy(v).addScaledVector(aim, -.12); hand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim); hand.userData.at = at; shown = 1;
  };
  let down = [0, 0];
  s.canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  s.canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons) s.canvas.style.cursor = s.pick(e, [drone]) ? 'pointer' : ''; });
  s.canvas.addEventListener('pointerup', e => {
    if (Math.hypot(e.clientX - down[0]!, e.clientY - down[1]!) > 6) return;
    const hit = s.pick(e, [drone]);
    if (!hit) return;
    v.copy(hit.point); drone.worldToLocal(v);
    /* away from the viewer, and downward */
    camera.getWorldDirection(aim); aim.y = 0; aim.normalize().multiplyScalar(20);
    shoveAt([v.x / U, Math.min(.15, v.y / U), v.z / U], [aim.x, -28, aim.z]);
  });

  const eye = new THREE.Vector3(0, HEIGHT * U, 0);
  const place = (dt: number) => {
    const { p, q: o, omega } = flight;
    drone.position.set(p[0] * U, p[1] * U, p[2] * U); drone.quaternion.set(o[1], o[2], o[3], o[0]);
    drone.userData.spin(omega, dt); drone.userData.lights(flight.time, flight.on ? 1 : .15);
    const weak = flight.chip.read('weak_motor') - 1;
    pull.forEach((l, i) => { const goal = flight.thrust(i) * .125; l.long += (goal - l.long) * Math.min(1, dt * 30); const on = l.long > .03; l.g.visible = on; if (!on) return; l.shaft.scale.y = l.long; l.tip.position.y = l.long + .1; l.shaft.material = l.tip.material = i === weak || flight.strength[i]! < 1 ? bad : good; });
    floor.position.set(drone.position.x, 0, drone.position.z); grid.offset.set((drone.position.x / 2) % 1 - (R / 2) % 1, -(drone.position.z / 2) % 1 - (R / 2) % 1);
  };
  /* the camera follows without hurry, so that a shove is seen as a shove */
  const follow = (dt: number, now = false) => {
    const k = now ? 1 : Math.min(1, dt * 1.9), high = Math.max(HEIGHT * U * .62, drone.position.y);
    v.set(drone.position.x, high, drone.position.z).sub(eye).multiplyScalar(k); eye.add(v); camera.position.add(v); controls.target.add(v);
  };
  place(.016); follow(0, true);

  s.onTick(dt => {
    if (s.dark !== dark) { dark = s.dark; floor.material.color.set(dark ? 0x4a5862 : 0xf4f7f8); }
    /* lines are marked with a clock in milliseconds that never goes back */
    lines.run[0] = 1 + Math.round((total += dt) * 1000);
    flight.update(dt * pace);
    place(dt * pace); follow(dt * pace);
    if (shown > 0) { shown = Math.max(0, shown - dt * pace * 1.3); hand.visible = shown > 0; skin.opacity = Math.min(1, shown * 2.2); if (flight.shove) { v.set(...(hand.userData.at as Vec)).multiplyScalar(U).applyQuaternion(q.copy(drone.quaternion)).add(drone.position); hand.position.copy(v); } }
    if ((since += dt) > .11) { since = 0; beat(); }
    return flight.on || flight.time < 4 || flight.v[1] ** 2 > 1e-4 || shown > 0;
  });
  give({
    get flight() { return flight; }, lines,
    restart(inAir = false) { flight = make(inAir); if (!inAir) flight.takeOff(); beat(); s.touch(); },
    shove() { const [at, force] = SHOVES[turn++ % SHOVES.length]!; shoveAt(at, force); },
    slow(on) { pace = on ? .2 : 1; },
    onBeat(fn) { beat = fn; }
  });
}

/* ---- the board */
export const BOARD_STAGE: StageOptions = { eye: [3.6, 9.8, 8.8], look: [0, .1, .15], fov: 24, width: 8.9, span: 5, polar: [.12, 1.45], key: [-4, 9, 4] };
export type Part = 'cpu' | 'gyro' | 'spare' | 'baro' | 'radio' | 'motors' | 'led' | 'power' | 'usb';
export const PARTS: [Part, string, string][] = [
  ['cpu', 'Processor', 'Runs the C code 500 times a second: read the sensors, find out which way is up, set the four motors.'],
  ['gyro', 'Gyro 1', 'Feels how fast the drone turns around three axes. The accelerometer that feels gravity sits in the same housing.'],
  ['spare', 'Gyro 2', 'The same part again. It is compared with what is physically possible, and takes over when the first one fails.'],
  ['baro', 'Air pressure', 'Air gets thinner with height. This part measures it well enough to notice a few centimeters.'],
  ['radio', 'Radio', 'The receiver is connected here. Fifty messages a second. After 0.3 seconds of silence the code acts on its own.'],
  ['motors', 'Motor outputs', 'One pair for each motor. The lines show how fast each one is told to turn at this moment.'],
  ['led', 'Status light', 'Teal when everything is in order, gold when it is not.']
];
export interface BoardView { focus(p: Part | null): void; onPick(fn: (p: Part) => void): void }
export function setupBoard(s: StageApi, flight: () => Flight | null, give: (v: BoardView) => void) {
  const { THREE, scene } = s, board = makeBoard(), marks = board.userData.marks as Record<Part, [number, number, number, number]>, lamp = board.userData.lamp;
  scene.add(board); board.position.y = .4;
  const teal = new THREE.MeshBasicMaterial({ color: TEAL }), sand = new THREE.MeshBasicMaterial({ color: SAND });
  const ring = (p: Part) => { const [x, y, z, r] = marks[p], m = new THREE.Mesh(new THREE.TorusGeometry(r, .022, 12, 72), teal); m.rotation.x = Math.PI / 2; m.position.set(x, y + .03, z); board.add(m); m.visible = false; return m; };
  const halo = Object.fromEntries(PARTS.map(([p]) => [p, ring(p)])) as Record<Part, any>, fault = { gyro: ring('gyro'), spare: ring('spare'), radio: ring('radio') };
  Object.values(fault).forEach(m => { m.material = sand; m.scale.setScalar(1.12); });
  const bars = (board.userData.pads as Vec[]).map(([x, , z]) => { const g = new THREE.CylinderGeometry(.045, .045, 1, 12); g.translate(0, .5, 0); const m = new THREE.Mesh(g, teal); m.position.set(x, .02, z); board.add(m); return m; });
  let picked: Part | null = null, tell: (p: Part) => void = () => {}, down = [0, 0], t = 0;
  const near = (e: PointerEvent): Part | null => { const hit = s.pick(e, [board]); if (!hit) return null; const v = board.worldToLocal(hit.point.clone()); let best: Part | null = null, d = 1; for (const [p] of PARTS) { const [x, , z, r] = marks[p], k = Math.hypot(v.x - x, v.z - z) / (r * (p === 'motors' ? 3 : 1.15)); if (k < d) { d = k; best = p; } } return best; };
  s.canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  s.canvas.addEventListener('pointerup', e => { if (Math.hypot(e.clientX - down[0]!, e.clientY - down[1]!) < 6) { const p = near(e); if (p) tell(p); } });
  s.canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons) s.canvas.style.cursor = near(e) ? 'pointer' : ''; });
  s.onTick(dt => {
    const f = flight(); if (!f) return false;
    t += dt;
    const c = f.chip, ok = [c.read('gyro_ok', 0) === 1, c.read('gyro_ok', 1) === 1], silent = c.read('radio_silent_us') > 3e5, wrong = !ok[0] || !ok[1] || silent || c.read('weak_motor') > 0 || (c.read('mode') === MODE.off && c.read('reason') > 0);
    fault.gyro.visible = !ok[0]; fault.spare.visible = !ok[1]; fault.radio.visible = silent;
    lamp.color.set(wrong ? SAND : TEAL); lamp.emissive.set(wrong ? SAND : TEAL); lamp.emissiveIntensity = t % 1 < .5 ? 2.4 : .3;
    const weak = c.read('weak_motor') - 1;
    bars.forEach((b, i) => { const goal = c.read('motor', i) * .0016; b.scale.y = Math.max(.001, b.scale.y + (goal - b.scale.y) * Math.min(1, dt * 14)); b.visible = b.scale.y > .01; b.material = i === weak ? sand : teal; });
    for (const n of ['gyro', 'spare', 'radio'] as const) halo[n].visible = picked === n && !fault[n].visible;
    return true;
  });
  give({ focus(p) { picked = p; for (const [n] of PARTS) halo[n].visible = n === p && n !== 'motors'; s.touch(); }, onPick(fn) { tell = fn; } });
}
