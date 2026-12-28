/* The arm, the table and everything on it, drawn from an ArmRun. */
import type { StageApi, StageOptions } from '@/three/stage';
import { makeArm } from '@/three/models/arm.js';
import { makeJoint } from '@/three/models/joint.js';
import { mat, rbox, M } from '@/three/parts.js';
import { ArmRun, ZONE, between, forward, reach, type Pose } from './sim.ts';

export const PALETTE = { shell: 0xe8edef, cap: 0xc8a66b, dark: 0x46515b };
const CUBES: Record<string, number> = { red: 0xb5483a, teal: 0x3aa593, gold: 0xc8a66b, steel: 0x8b949b };
export const ARM_STAGE: StageOptions = { eye: [8.2, 9, 20.4], look: [.2, 2.5, 1.5], fov: 27, width: 15.5, floor: 11, span: 11, polar: [.5, 1.45] };

export interface ArmView { run: ArmRun; /* the 3D model */ readonly arm: any; showReach(on: boolean): void; onChange(fn: () => void): void; reset(): void; showPath(): void }

export function setupArm(s: StageApi, view: (v: ArmView) => void) {
  const { THREE, scene } = s, arm = makeArm({ ...PALETTE, seam: 0x4fc1b0 } as object);
  scene.add(arm);
  let run = new ArmRun(), changed = () => {}, was = '';

  const objects = new Map<string, any>();
  for (const i of run.world.items) {
    const steel = i.kind === 'block', m = M(rbox(i.size[0], i.size[1], i.size[2], steel ? .05 : .045, 4), mat(CUBES[i.id]!, steel ? { roughness: .32, metalness: 1, clearcoat: 0 } : { roughness: .5 }));
    objects.set(i.id, m);
    scene.add(m);
  }
  /* the marked zone: a striped circle where a person may have their hands */
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.beginPath(); g.arc(256, 256, 250, 0, 7); g.clip();
  g.fillStyle = 'rgba(200,166,107,.16)'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(200,166,107,.5)'; g.lineWidth = 22;
  for (let i = -512; i < 1024; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 512, 512); g.stroke(); }
  g.beginPath(); g.arc(256, 256, 244, 0, 7); g.lineWidth = 14; g.strokeStyle = 'rgba(215,188,138,.95)'; g.stroke();
  const flat = (geo: any, material: any, y: number) => { const m = new THREE.Mesh(geo, material); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1; scene.add(m); return m; };
  flat(new THREE.CircleGeometry(ZONE.r, 64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }), .012).position.set(ZONE.x, .012, ZONE.z);

  const [lo, hi] = reach(), area = flat(new THREE.RingGeometry(lo, hi, 128, 1), new THREE.MeshBasicMaterial({ color: 0x4fc1b0, transparent: true, opacity: .15, depthWrite: false }), .006), rimA = flat(new THREE.RingGeometry(hi - .04, hi, 160), new THREE.MeshBasicMaterial({ color: 0x4fc1b0, transparent: true, opacity: .8, depthWrite: false }), .008), rimB = flat(new THREE.RingGeometry(lo, lo + .04, 120), rimA.material, .008);
  area.visible = rimA.visible = rimB.visible = false;

  /* the checked path, drawn before the arm sets off */
  let path: any = null;
  const clearPath = () => { if (path) { scene.remove(path); path.geometry.dispose(); path.material.dispose(); path = null; } };
  const drawPath = () => {
    clearPath();
    if (!run.plan) return;
    const pts: any[] = [];
    for (const l of run.plan.legs) for (let i = 0; i <= 24; i++) pts.push(new THREE.Vector3(...(l.joints ? forward(l.joints.from.map((v, j) => v + (l.joints!.to[j]! - v) * i / 24) as Pose).tip : between(l.from, l.to, i / 24))));
    const clean = pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > .02);
    if (clean.length < 3) return;
    path = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(clean, false, 'catmullrom', .1), 220, .028, 8), new THREE.MeshBasicMaterial({ color: 0x4fc1b0, transparent: true, opacity: .75 }));
    scene.add(path);
  };

  const place = () => {
    arm.userData.set(run.pose);
    arm.userData.setGrip(.29 + .14 * run.opening);
    for (const i of run.world.items) { const m = objects.get(i.id); m.position.set(...i.at); m.rotation.y = 0; }
  };
  place();
  s.onTick(dt => {
    const moving = run.status === 'moving';
    /* two small steps for each frame keep the watchdog timing honest */
    run.update(dt / 2); run.update(dt / 2);
    const now = `${run.status}|${run.note}`;
    if (now !== was) { was = now; if (run.status !== 'moving') clearPath(); changed(); }
    if (moving) place();
    return moving;
  });
  const api: ArmView = {
    get run() { return run; }, arm,
    showReach(on) { area.visible = rimA.visible = rimB.visible = on; s.touch(); },
    onChange(fn) { changed = fn; },
    showPath: drawPath,
    reset() { run = new ArmRun(); clearPath(); place(); s.touch(); changed(); }
  };
  view(api);
}

/* ---- one joint, opened with a slider */
export const JOINT_STAGE: StageOptions = { eye: [-6.2, 4.2, 14], look: [0, 0, 0], fov: 12, width: 8.2, span: 6, polar: [.3, 2.2], key: [-3, 7, 6] };
export const PARTS: [string, string][] = [
  ['Cap', 'Keeps dust out, and holds the status light.'],
  ['Encoder', 'Measures the angle of the joint, so that the controller knows where it really is.'],
  ['Brake', 'Locks the joint when the power goes out, so that the arm cannot fall.'],
  ['Rotor', 'A ring of magnets. It is the part of the motor that turns.'],
  ['Copper windings', 'Current in these coils pulls the magnets around.'],
  ['Housing', 'Carries the load, and takes the heat away from the motor.'],
  ['Wave generator', 'An oval on the motor shaft. It presses the flexible gear outward at two points.'],
  ['Flexible gear', 'Thin steel with 100 teeth. It bends into an oval, and turns slowly.'],
  ['Ring gear', '102 teeth, two more than the flexible gear. That small difference makes fifty turns become one.'],
  ['Bearing', 'Crossed rollers that take force from every direction.'],
  ['Output', 'The next part of the arm is bolted here.']
];
export interface JointView { open(k: number): void; focus(i: number | null): void; onPick(fn: (i: number | null) => void): void }
export function setupJoint(s: StageApi, view: (v: JointView) => void) {
  const { THREE, scene } = s, joint = makeJoint({ ...PALETTE, gap: .42, cut: true } as object), parts: any[] = joint.userData.parts;
  joint.scale.setScalar(.92);
  scene.add(joint);
  let k = 0, target = 1, angle = 0, picked: number | null = null, pick: (i: number | null) => void = () => {};
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.24, .022, 12, 96), new THREE.MeshBasicMaterial({ color: 0x4fc1b0 }));
  halo.rotation.y = Math.PI / 2;
  halo.visible = false;
  joint.add(halo);
  const hit = (e: PointerEvent) => { let o = s.pick(e, parts)?.object; while (o && o.userData.part === undefined) o = o.parent; return (o?.userData.part ?? null) as number | null; };
  let down = [0, 0];
  s.canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  s.canvas.addEventListener('pointerup', e => { if (Math.hypot(e.clientX - down[0]!, e.clientY - down[1]!) < 6) pick(hit(e)); });
  s.canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons) s.canvas.style.cursor = hit(e) === null ? '' : 'pointer'; });
  s.onTick(dt => {
    k += (target - k) * Math.min(1, dt * 5);
    angle += dt * 2.4;
    joint.userData.setOpen(k);
    joint.userData.spin(angle);
    if (picked !== null) halo.position.x = parts[picked].position.x;
    return true;
  });
  view({ open(v) { target = v; }, focus(i) { picked = i; halo.visible = i !== null; }, onPick(fn) { pick = fn; } });
}
