/* The robot, the ground and the push, drawn from a running Robot. One unit in the picture is 100 mm. */
import type { StageApi, StageOptions } from '@/three/stage';
import { makeDog } from '@/three/models/dog.js';
import { Robot, STEP, type Ground } from './sim.ts';

export const DOG_STAGE: StageOptions = { eye: [8.6, 7.6, 18.5], look: [.2, 2.55, 0], fov: 24, width: 15, floor: 15, span: 9, polar: [.5, 1.5], key: [3, 8, 5] };
/* the strongest push the controls allow, in newton seconds */
export const MAX_PUSH = 120;
const TEAL = 0x4fc1b0, SAND = 0xc8a66b, U = 10;

export interface Aim { angle: number; strength: number }
export interface DogView {
  robot: Robot; push(angle: number, strength: number): void; setGround(g: Ground): void; walk(forward: number, right: number): void;
  slow(on: boolean): void; forces(on: boolean): void; reset(): void; onChange(fn: () => void): void;
  /* while a visitor pulls on the body: where to and how hard, null when let go */ onAim(fn: (a: Aim | null, x: number, y: number) => void): void;
  /* strength of a tap */ strength: number;
}

export function setupDog(s: StageApi, view: (v: DogView) => void) {
  const { THREE, scene, canvas } = s, dog = makeDog(), world = new THREE.Group();
  scene.add(dog, world);
  let robot = new Robot(), pace = 1, showForces = false, changed = () => {}, aimed: (a: Aim | null, x: number, y: number) => void = () => {}, was = '';
  const flat = (geo: any, material: any, y: number, parent = world) => { const m = new THREE.Mesh(geo, material); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1; parent.add(m); return m; };
  const see = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

  /* thin lines on the ground every half meter: they show how far it moves */
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256);
  const tile = new THREE.CanvasTexture(c), FLOOR = 15;
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(FLOOR * 2 / 5, FLOOR * 2 / 5); tile.anisotropy = 8;
  const f = document.createElement('canvas'); f.width = f.height = 256;
  const fg = f.getContext('2d')!, fade = fg.createRadialGradient(128, 128, 0, 128, 128, 128);
  fade.addColorStop(0, '#fff'); fade.addColorStop(.35, '#999'); fade.addColorStop(.8, '#000'); fg.fillStyle = fade; fg.fillRect(0, 0, 256, 256);
  const lines = flat(new THREE.CircleGeometry(FLOOR, 96), new THREE.MeshBasicMaterial({ map: tile, alphaMap: new THREE.CanvasTexture(f), transparent: true, opacity: .3, depthWrite: false }), .004, scene);
  /* on ice the robot is mirrored in the ground: a second one, upside down, seen through a floor that is slightly clear */
  let ghost: any = null;
  const floor = scene.children.find((o: any) => o.geometry?.type === 'CircleGeometry' && o !== lines);

  /* where the feet are told to go, and where they have been */
  const RING = new THREE.RingGeometry(.3, .4, 48), DOT = new THREE.CircleGeometry(.09, 24);
  const goals = [0, 1, 2, 3].map(() => { const m = flat(RING, see(TEAL, 0), .012); m.add(new THREE.Mesh(DOT, m.material)); return m; });
  /* forces under the feet, and the push */
  const arrow = (color: number, r: number) => {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true }), a = new THREE.Group(), rod = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 16), m), tip = new THREE.Mesh(new THREE.ConeGeometry(r * 2.7, r * 6, 24), m);
    a.add(rod, tip); a.visible = false; a.renderOrder = 3; world.add(a);
    const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
    return { a, m, set(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
      const l = d.set(dx, dy, dz).length(), shaft = Math.max(.01, l - r * 6);
      a.visible = l > r * 6; a.position.set(x, y, z); a.quaternion.setFromUnitVectors(up, d.normalize());
      rod.scale.y = shaft; rod.position.y = shaft / 2; tip.position.y = shaft + r * 3;
    } };
  };
  const loads = [0, 1, 2, 3].map(() => arrow(TEAL, .055)), shove = arrow(SAND, .1), smooth = new Float64Array(12);
  shove.m.depthTest = false; shove.a.children.forEach((o: any) => { o.renderOrder = 5; });
  let shoveLeft = 0, shoveFrom: [number, number, number] = [0, 0, 0], shoveDir: [number, number] = [0, 0];

  /* the picture runs between two physics steps, so that motion stays even at any screen rate */
  const old = { p: [0, 0, 0], q: new Float64Array(12), Q: new Float64Array(4) }, now = new Float64Array(12), follow = new THREE.Vector3(), speed = new THREE.Vector3();
  let rest = 0, idle = 0;
  const keep = () => { const m = robot.m; old.p = [...m.p]; old.q.set(m.q); old.Q.set(m.Q); };
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const draw = (k: number) => {
    const m = robot.m, mix = (a: number, b: number) => a + (b - a) * k;
    for (let i = 0; i < 12; i++) now[i] = mix(old.q[i]!, m.q[i]!);
    const x = mix(old.p[0]!, m.p[0]) * U, y = mix(old.p[1]!, m.p[1]) * U, z = mix(old.p[2]!, m.p[2]) * U;
    qa.set(old.Q[1], old.Q[2], old.Q[3], old.Q[0]); qb.set(m.Q[1], m.Q[2], m.Q[3], m.Q[0]);
    qa.slerp(qb, k);
    for (const d of [dog, ghost]) if (d?.visible) { d.userData.set(now); d.userData.body.quaternion.copy(qa); d.userData.body.position.set(x - follow.x, y, z - follow.z); }
    world.position.set(-follow.x, 0, -follow.z);
    /* the ground is one large sheet: only its pattern moves */
    tile.offset.set((follow.x / 5) % 1, (-follow.z / 5) % 1);
    return [x, z] as const;
  };
  keep(); draw(1);

  const api: DogView = {
    get robot() { return robot; }, strength: 30,
    push(angle, strength) {
      const at: [number, number, number] = [0, .02, 0];
      if (robot.hit(angle, strength, at)) mark(angle, strength, at);
    },
    setGround(gr) { robot.setGround(gr); look(); idle = 0; s.touch(); },
    walk(forward, right) { robot.wish = [forward, right]; idle = 0; s.touch(); },
    slow(on) { pace = on ? .2 : 1; },
    forces(on) { showForces = on; if (!on) loads.forEach(l => { l.a.visible = false; }); idle = 0; s.touch(); },
    reset() { const w = robot.wish, gr = robot.surface; robot = new Robot(gr); robot.wish = w; follow.set(0, 0, 0); speed.set(0, 0, 0); keep(); draw(1); idle = 0; s.touch(); changed(); },
    onChange(fn) { changed = fn; }, onAim(fn) { aimed = fn; }
  };
  /* show the push for a moment, at the place where it pressed */
  const mark = (angle: number, strength: number, at: [number, number, number]) => {
    const m = robot.m, R = m.R;
    shoveFrom = [m.p[0] + R[0]! * at[0] + R[1]! * at[1] + R[2]! * at[2], m.p[1] + R[3]! * at[0] + R[4]! * at[1] + R[5]! * at[2], m.p[2] + R[6]! * at[0] + R[7]! * at[1] + R[8]! * at[2]];
    shoveDir = [Math.cos(angle) * strength, Math.sin(angle) * strength]; shoveLeft = .5; idle = 0; s.touch(); changed();
  };

  /* ice is lighter and shines */
  const look = () => {
    if (!floor) return;
    const ice = robot.surface === 'ice', m = floor.material;
    if (ice && !ghost) { ghost = makeDog(); ghost.scale.y = -1; ghost.traverse((o: any) => { o.castShadow = o.receiveShadow = false; }); scene.add(ghost); }
    if (ghost) ghost.visible = ice;
    m.roughness = ice ? .2 : .6; m.opacity = ice ? .74 : 1; m.color.set(ice ? (s.dark ? 0x5b7580 : 0xd3e6ec) : s.dark ? 0x2b343c : 0xffffff);
    lines.material.color.set(s.dark ? 0xffffff : 0x0f151a); lines.material.opacity = ice ? .08 : s.dark ? .16 : .2;
    draw(rest / STEP); s.touch();
  };
  look();
  const theme = () => setTimeout(look);
  window.addEventListener('themechange', theme);

  /* ---- press on the body and pull */
  let drag: { x: number; y: number; at: [number, number, number]; hit: any; id: number } | null = null;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ray = new THREE.Raycaster(), point = new THREE.Vector3();
  /* a little larger than the body, so that a finger finds it */
  const near = new THREE.Mesh(new THREE.BoxGeometry(9.8, 2.8, 5));
  near.visible = false;
  dog.userData.body.add(near);
  const over = (e: PointerEvent) => s.pick(e, [dog]);
  const heading = (e: PointerEvent): Aim | null => {
    if (!drag) return null;
    const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    if (far < 9) return null;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), s.camera);
    plane.constant = -drag.hit.y;
    /* above the horizon there is no crossing: use the direction away from the viewer */
    if (!ray.ray.intersectPlane(plane, point)) ray.ray.at(60, point);
    return { angle: Math.atan2(point.z - drag.hit.z, point.x - drag.hit.x), strength: Math.min(MAX_PUSH, Math.max(5, Math.round((far - 9) / Math.min(320, r.width * .6) * MAX_PUSH))) };
  };
  const down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button || (robot.mode !== 'standing' && robot.mode !== 'stepping')) return;
    const h = over(e);
    if (!h) return;
    const m = robot.m, x = (h.point.x + follow.x) / U - m.p[0], y = h.point.y / U - m.p[1], z = (h.point.z + follow.z) / U - m.p[2], R = m.R, lim = (v: number, a: number) => Math.max(-a, Math.min(a, v));
    /* legs count as the nearest part of the body */
    drag = { x: e.clientX, y: e.clientY, hit: h.point.clone(), id: e.pointerId, at: [lim(R[0]! * x + R[3]! * y + R[6]! * z, .36), lim(R[1]! * x + R[4]! * y + R[7]! * z, .06), lim(R[2]! * x + R[5]! * y + R[8]! * z, .1)] };
    s.controls.enabled = false;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag) { if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = over(e) ? 'pointer' : ''; return; }
    const a = heading(e);
    if (a) { const l = .8 + a.strength * .036; shove.m.opacity = 1; shove.set(drag.hit.x + follow.x, drag.hit.y, drag.hit.z + follow.z, Math.cos(a.angle) * l, 0, Math.sin(a.angle) * l); } else shove.a.visible = false;
    const r = canvas.getBoundingClientRect();
    aimed(a, Math.min(e.clientX - r.left, r.width - 84), Math.max(44, e.clientY - r.top));
    idle = 0; s.touch();
  };
  const up = (e: PointerEvent) => {
    if (!drag) return;
    const d = drag, a = heading(e) ?? { angle: Math.atan2(d.hit.z - s.camera.position.z, d.hit.x - s.camera.position.x), strength: api.strength };
    drag = null; s.controls.enabled = true; shove.a.visible = false; aimed(null, 0, 0);
    if (e.type === 'pointercancel') { s.touch(); return; }
    if (robot.hit(a.angle, a.strength, d.at)) mark(a.angle, a.strength, d.at);
  };
  /* a finger on the robot pushes; a finger beside it scrolls the page as usual */
  const touch = (e: TouchEvent) => { if (drag) e.preventDefault(); };
  /* on the parent, so that it runs before the camera controls */
  const box = canvas.parentElement!;
  box.addEventListener('pointerdown', down, true);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('touchstart', touch, { passive: false });
  canvas.addEventListener('touchmove', touch, { passive: false });

  s.onTick(dt => {
    const quiet = robot.mode === 'standing' && !robot.wish[0] && !robot.wish[1] && robot.shove?.result !== 'open';
    idle = quiet ? idle + dt : 0;
    if (idle > 2.5 && !drag) return false;
    rest += dt * pace;
    while (rest >= STEP) { keep(); robot.step(); rest -= STEP; }
    const m = robot.m, [x, z] = draw(rest / STEP);
    /* the camera walks along, softly, and never loses the robot */
    for (const [k, v] of [['x', x], ['z', z]] as const) {
      const w = 3.6, a = w * w * (v - follow[k]) - 2 * w * speed[k];
      speed[k] += a * dt; follow[k] += speed[k] * dt;
      const off = v - follow[k], most = 2;
      if (Math.abs(off) > most) { follow[k] = v - Math.sign(off) * most; speed[k] = Math.max(-30, Math.min(30, m.u[k === 'x' ? 0 : 2]! * U)); }
    }
    draw(rest / STEP);
    for (let i = 0; i < 4; i++) {
      const l = robot.legs[i]!, o = goals[i], on = l.swing && robot.mode === 'stepping';
      if (on) o.position.set(l.aim[0] * U, .012, l.aim[2] * U);
      o.material.opacity += ((on ? .95 : 0) - o.material.opacity) * Math.min(1, dt * pace * (on ? 40 : 3.5));
      o.visible = o.material.opacity > .01;
      if (!showForces) continue;
      const k = 3 * i, e = Math.min(1, dt * 30);
      for (let j = 0; j < 3; j++) smooth[k + j]! += (m.force[k + j]! - smooth[k + j]!) * e;
      const n = smooth[k + 1]!, side = Math.hypot(smooth[k]!, smooth[k + 2]!), a = loads[i]!;
      a.set((m.p[0] + m.r[k]!) * U, .05, (m.p[2] + m.r[k + 2]!) * U, smooth[k]! / 65, n / 65, smooth[k + 2]! / 65);
      a.m.color.set(side > .93 * m.mu * n ? SAND : TEAL);
      if (n < 6) a.a.visible = false;
    }
    if (shoveLeft > 0) {
      shoveLeft -= dt * pace;
      const str = Math.hypot(...shoveDir), l = .8 + str * .036, a = shoveDir[0] / str, b = shoveDir[1] / str;
      /* it ends where it pressed */
      shove.m.opacity = Math.min(1, Math.max(0, shoveLeft / .3));
      shove.set(shoveFrom[0] * U - a * (l + .9), shoveFrom[1] * U, shoveFrom[2] * U - b * (l + .9), a * l, 0, b * l);
      if (shoveLeft <= 0) shove.a.visible = false;
    }
    const sh = robot.shove, next = `${robot.mode}|${sh?.result}|${sh?.steps}|${sh?.angle}`;
    if (next !== was) { was = next; changed(); }
    return true;
  });
  view(api);
  return () => { window.removeEventListener('themechange', theme); box.removeEventListener('pointerdown', down, true); };
}
