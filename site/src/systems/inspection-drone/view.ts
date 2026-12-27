/* The turbine, the drone and everything around them, drawn from a Flight. The same scene is rendered twice: for the visitor, and for the drone's own camera. */
import type { StageApi, StageOptions } from '@/three/stage';
import { makeDrone } from '@/three/models/drone.js';
import { makeTurbine } from '@/three/models/turbine.js';
import * as SPEC from './turbine.ts';
import { Flight, LENS, facing, project, shear, type Photo } from './sim.ts';
import { PAD, SHOTS } from './plan.ts';
import { HORIZON, makeGround, makePad, makeSky, makeSock, makeStation, makeVan } from './site.ts';
import type { Damage, Vec } from './turbine.ts';

const COLORS = { shell: 0xe8edef, cap: 0xc8a66b, dark: 0x46515b, seam: 0x4fc1b0 };
export const STAGE: StageOptions = { eye: [9, 1.2, 50], look: [9, .8, 46], fov: 70, span: 10, polar: [.12, 2.6], key: [6.4, 5.4, 3.7] };
export type Look = 'follow' | 'whole' | 'drone';
export interface Picture { n: number; url: string; close?: string; blade: number; side: 1 | -1; r: number; found: Damage[] }
export interface DroneView {
  run: Flight; start(): boolean; reset(): void; look(mode: Look): void; pace(k: number): void; screen(c: HTMLCanvasElement | null): void;
  onChange(fn: () => void): void; onPicture(fn: (p: Picture) => void): void;
}
/* where the camera stands: the point it looks at, the direction and distance from there, and how far it sees below and above its axis */
interface Rig { at: Vec; turn: number; rise: number; far: number; low: number; high: number }

export function setupDrone(s: StageApi, view: (v: DroneView) => void) {
  const { THREE, scene, camera, controls, renderer: gl, canvas } = s, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const drone = makeDrone({ ...COLORS, dark: 0x5c6973 }), turbine = makeTurbine(SPEC, COLORS), ground = makeGround(), sky = makeSky(), sock = makeSock(), site = [makePad(), makeVan(), makeStation(), sock];
  drone.scale.setScalar(.25);
  scene.add(ground, sky, turbine, drone, ...site);
  let run = new Flight({ wind: 6, seed: 1 }), seed = 1, pace = 2, mode: Look = still ? 'whole' : 'follow', changed = () => {}, taken: (p: Picture) => void = () => {}, clock = 0, screen: HTMLCanvasElement | null = null, frames = 0;

  /* ---- light that follows the drone, so that its shadow stays sharp */
  const sun = scene.children.find((o: any) => o.isDirectionalLight && o.castShadow), from = sun.position.clone().sub(sun.target.position).normalize(), side = new THREE.Vector3(0, 1, 0).cross(from).normalize(), top = from.clone().cross(side);
  const shine = (c: Vec, half: number) => {
    const cam = sun.shadow.camera, grid = 2 * half / sun.shadow.mapSize.x, v = new THREE.Vector3(...c), a = v.dot(side), b = v.dot(top);
    v.addScaledVector(side, Math.round(a / grid) * grid - a).addScaledVector(top, Math.round(b / grid) * grid - b);
    sun.target.position.copy(v); sun.position.copy(v).addScaledVector(from, half > 20 ? 130 : 70);
    if (cam.right !== half) { Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half > 20 ? 280 : 160 }); cam.updateProjectionMatrix(); sun.shadow.normalBias = half > 20 ? .12 : .03; }
  };

  /* ---- lines: the planned path, the wind, and the view of the camera at the moment of a picture */
  const lineMat = (opacity: number) => new THREE.LineBasicMaterial({ color: 0x4fc1b0, transparent: true, opacity, depthWrite: false }), pathGeo = new THREE.BufferGeometry(), ahead = new THREE.Line(pathGeo, lineMat(.6)), behind = new THREE.Line(pathGeo.clone(), lineMat(.2));
  let drawn: unknown = null;
  ahead.frustumCulled = behind.frustumCulled = false;
  const N = 110, dust = Array.from({ length: N }, () => [Math.random() - .5, Math.random() - .5, Math.random() - .5] as Vec), dustGeo = new THREE.BufferGeometry(), dustMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false });
  dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); dustGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 8), 4));
  const wind = new THREE.LineSegments(dustGeo, dustMat); wind.frustumCulled = false; wind.visible = !still;
  const flashGeo = new THREE.BufferGeometry(); flashGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
  /* the outline on the blade is clear, the four edges that lead to it are faint */
  flashGeo.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: 64 }, (_, i) => i % 4 < 3 ? 1 : i % 16 < 8 ? .22 : 1), 4));
  const flash = new THREE.LineSegments(flashGeo, new THREE.LineBasicMaterial({ color: 0x4fc1b0, vertexColors: true, transparent: true, depthWrite: false })); flash.frustumCulled = false; flash.visible = false;
  let flashT = 0;

  /* ---- signs with a constant size on screen: damage that was found, and where the drone is when it looks small */
  const ringPicture = (color: string) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.strokeStyle = color; g.lineWidth = 11; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const sign = (map: any, size: number) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false, toneMapped: false })); m.scale.setScalar(size); m.renderOrder = 5; m.userData.size = size; return m; };
  const gold = ringPicture('#c8a66b'), here = sign(ringPicture('#4fc1b0'), .042), signs = new THREE.Group();
  scene.add(ahead, behind, wind, flash, signs, here);

  /* ---- both themes */
  const page = new THREE.Color(), fog = scene.fog = new THREE.Fog(0, 40, 190), haze = new THREE.Fog(HORIZON, 50, 260);
  let dark: boolean | null = null;
  const theme = () => {
    dark = s.dark; page.set(dark ? 0x0a0d10 : 0xffffff); fog.color.copy(page);
    ground.material.color.set(dark ? 0x4a5661 : 0xf3f6f7); turbine.userData.shade(dark ? .9 : .66); sun.intensity = dark ? 2.5 : 2;
    ahead.material.color.set(dark ? 0x4fc1b0 : 0x0b6b63); behind.material.color.copy(ahead.material.color); flash.material.color.copy(ahead.material.color);
  };

  /* ---- the drone's own camera, drawn on a corner of the canvas and copied from there before the visitor's picture covers it */
  const eye = new THREE.PerspectiveCamera(2 * Math.atan(LENS.up) * 180 / Math.PI, 1.5, .35, 400), extras = [drone, ahead, behind, wind, flash, signs, here];
  eye.rotation.order = 'YXZ';
  const look = (p: Vec, yaw: number, pitch: number) => { eye.position.set(...p); eye.rotation.set(pitch, yaw - Math.PI / 2, 0); };
  const snap = (out: HTMLCanvasElement) => {
    const k = Math.min(1, canvas.width / out.width, canvas.height / out.height), w = Math.floor(out.width * k), h = Math.floor(out.height * k), pr = gl.getPixelRatio(), was = extras.map(o => o.visible), tint = turbine.userData.tint.value, tone = ground.material.color.getHex();
    extras.forEach(o => { o.visible = false; });
    sky.visible = true; sky.position.set(eye.position.x, 0, eye.position.z); scene.fog = haze; turbine.userData.tint.value = 0; ground.material.color.set(0x8b9489);
    gl.shadowMap.autoUpdate = false;
    gl.setViewport(0, 0, w / pr, h / pr); gl.setScissor(0, 0, w / pr, h / pr); gl.setScissorTest(true);
    gl.render(scene, eye);
    out.getContext('2d')!.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, out.width, out.height);
    gl.setScissorTest(false); gl.setViewport(0, 0, canvas.width / pr, canvas.height / pr);
    gl.shadowMap.autoUpdate = true;
    sky.visible = false; scene.fog = fog; turbine.userData.tint.value = tint; ground.material.color.set(tone);
    extras.forEach((o, i) => { o.visible = was[i]!; });
  };

  /* ---- a picture: rendered from where it was taken, damage marked, and the skin it shows turned teal */
  const queue: Photo[] = [], urls: string[] = [], closed = new Set<number>();
  let skins: { at: Vec[]; face: Vec[]; seen: any }[] = [];
  const develop = (p: Photo, last: boolean) => {
    const c = document.createElement('canvas'), shot = SHOTS[p.shot]!, my = run; c.width = 720; c.height = 480;
    look(p.eye, p.yaw, p.pitch); eye.updateMatrixWorld();
    snap(c);
    const g = c.getContext('2d')!, f = facing(p.yaw, p.pitch).ahead;
    for (const d of p.found) {
      const q = project(p.eye, p.yaw, p.pitch, d.at, undefined, 1.2);
      if (!q) continue;
      const z = (d.at[0] - p.eye[0]) * f[0] + (d.at[1] - p.eye[1]) * f[1] + (d.at[2] - p.eye[2]) * f[2], h = Math.max(38, d.size * .72 / z / LENS.up * 240), x = 360 + 360 * q[0], y = 240 - 240 * q[1], e = h * .42;
      g.strokeStyle = '#d7bc8a'; g.lineWidth = 6; g.lineJoin = 'miter';
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { g.beginPath(); g.moveTo(x + a * h, y + b * (h - e)); g.lineTo(x + a * h, y + b * h); g.lineTo(x + a * (h - e), y + b * h); g.stroke(); }
      if (!signs.children.some((o: any) => o.userData.id === d.id)) { const m = sign(gold, .036); m.position.set(d.at[0] + d.normal[0] * .2, d.at[1] + d.normal[1] * .2, d.at[2] + d.normal[2] * .2); Object.assign(m.userData, { id: d.id, face: d.normal }); signs.add(m); }
    }
    for (const b of skins) { let hit = false; b.at.forEach((q, i) => { const w = project(p.eye, p.yaw, p.pitch, q, b.face[i], 1.12), a = b.seen.array, k = w ? Math.min(1, (1.12 - Math.max(Math.abs(w[0]), Math.abs(w[1]))) * 2.4) : 0; if (k > a[i * 2 + 1]) { if (a[i * 2] > 1e8) a[i * 2] = clock; a[i * 2 + 1] = k; hit = true; } }); if (hit) b.seen.needsUpdate = true; }
    /* the long lens of the same camera, for the first damage it had not seen before */
    const file = (x: HTMLCanvasElement) => new Promise<string>(ok => x.toBlob(b => { const url = b ? URL.createObjectURL(b) : ''; urls.push(url); ok(url); }, 'image/jpeg', .86)), first = p.found.find(d => !closed.has(d.id)), near = first && document.createElement('canvas');
    if (first && near) {
      closed.add(first.id); near.width = 720; near.height = 480;
      const d = [0, 1, 2].map(i => first.at[i]! - p.eye[i]!) as Vec, was = eye.fov, n = Math.hypot(...d);
      look(p.eye, Math.atan2(-d[2], d[0]), Math.asin(d[1] / n)); eye.fov = 2 * Math.atan(first.size * .95 / n) * 180 / Math.PI; eye.updateProjectionMatrix(); snap(near);
      eye.fov = was; eye.updateProjectionMatrix();
    }
    void Promise.all([file(c), near ? file(near) : undefined]).then(([url, close]) => { if (my === run) taken({ n: p.n, url, close, blade: shot.blade, side: shot.side, r: shot.r, found: p.found }); });
    if (!last) return;
    /* the four edges of the view, down to the blade */
    const { ahead: A, right: R, up: U } = facing(p.yaw, p.pitch), d = 5.9, a = flashGeo.getAttribute('position'), corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [0, 1, 2].map(i => p.eye[i]! + d * (A[i]! + x! * LENS.across * R[i]! + y! * LENS.up * U[i]!)) as Vec);
    corner.forEach((q, i) => { a.setXYZ(i * 4, ...p.eye); a.setXYZ(i * 4 + 1, ...q); a.setXYZ(i * 4 + 2, ...q); a.setXYZ(i * 4 + 3, ...corner[(i + 1) % 4]!); });
    a.needsUpdate = true; flashT = 1;
  };

  /* ---- the visitor's camera */
  const rig: Rig = { at: [...PAD], turn: -Math.PI / 2, rise: .1, far: 4, low: -.3, high: 1.4 }, mine = { turn: 0, rise: 0 };
  let set = { turn: 0, rise: 0 }, fresh = true, chase = Math.PI / 2;
  /* on the ground it looks past the drone, at the whole turbine */
  const SEAT = -Math.PI / 2 - .06, spot: Vec = [...PAD];
  const wanted = (dt: number): Rig => {
    const { p, ref, phase } = run, low = p[1] < 7 && Math.hypot(p[0] - PAD[0], p[2] - PAD[2]) < 5, lag = 1 - Math.exp(-dt / .12), mix = phase === 'inspect' || phase === 'home' ? .55 : 0;
    for (let i = 0; i < 3; i++) spot[i]! += ((p[i]! + (ref[i]! - p[i]!) * mix) - spot[i]!) * lag;
    chase += wrap((run.flying ? run.yawGoal : run.heading()) - chase) * (1 - Math.exp(-dt * pace / 1.1));
    if (mode === 'whole') return { at: [6, 37, 6], turn: -1.12, rise: .02, far: 230, low: -.235, high: .172 };
    if (!run.flying || (low && phase === 'home')) return { at: [spot[0], spot[1] + .34, spot[2]], turn: SEAT, rise: .025, far: 1.9, low: -.56, high: 1.62 };
    if (low) return { at: [spot[0], spot[1] + .4, spot[2]], turn: SEAT, rise: .03, far: 3.4, low: -.46, high: 1.4 };
    /* a little toward what the drone looks at, so that both stay in the picture */
    const f = facing(chase, run.camPitch).ahead, near = 1.3;
    return { at: [spot[0] + f[0] * near, spot[1] + .3 + f[1] * near, spot[2] + f[2] * near], turn: chase + Math.PI - .52, rise: Math.max(-.12, Math.min(.95, .26 - .6 * run.camPitch)), far: 5.4, low: -.54, high: .54 };
  };
  const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / 2 / Math.PI);
  const off = new THREE.Vector3(), aim = new THREE.Vector3();
  const film = (dt: number) => {
    if (mode === 'drone') {
      const { p, camYaw, camPitch } = run, f = facing(camYaw, camPitch).ahead;
      look([p[0], p[1], p[2]], camYaw, camPitch);
      camera.position.copy(eye.position); aim.set(...f).multiplyScalar(6).add(camera.position); controls.target.copy(aim); controls.enabled = false;
      frame(-Math.max(LENS.up, LENS.across / camera.aspect), Math.max(LENS.up, LENS.across / camera.aspect), 0);
      fresh = true;
      return;
    }
    controls.enabled = true;
    /* what the visitor turned since the last frame is kept, on top of the planned position */
    off.copy(camera.position).sub(controls.target);
    if (!fresh) { mine.turn += wrap(Math.atan2(-off.z, off.x) - set.turn); mine.rise += Math.atan2(off.y, Math.hypot(off.x, off.z)) - set.rise; }
    const w = wanted(dt), k = fresh || still ? 1 : 1 - Math.exp(-dt / .85), hold = fresh || still || mode === 'follow' && rig.far < 12 ? 1 : k;
    for (let i = 0; i < 3; i++) rig.at[i]! += (w.at[i]! - rig.at[i]!) * hold;
    rig.turn += wrap(w.turn - rig.turn) * (!fresh && rig.far < 12 && mode === 'follow' ? 1 - Math.exp(-dt / .5) : k); rig.rise += (w.rise - rig.rise) * k; rig.far += (w.far - rig.far) * k; rig.low += (w.low - rig.low) * k; rig.high += (w.high - rig.high) * k;
    mine.rise = Math.max(-.9 - rig.rise, Math.min(1.35 - rig.rise, mine.rise));
    let far = rig.far; const turn = rig.turn + mine.turn, rise = rig.rise + mine.rise, place = () => { off.set(Math.cos(rise) * Math.cos(turn), Math.sin(rise), -Math.cos(rise) * Math.sin(turn)).multiplyScalar(far); aim.set(...rig.at); camera.position.copy(aim).add(off); };
    place();
    /* never inside the turbine */
    for (let i = 0; i < 6 && far < 20 && SPEC.clearance(camera.position.x, camera.position.y, camera.position.z) < .9; i++) { far *= .82; place(); }
    if (camera.position.y < .32) camera.position.y = .32;
    controls.target.copy(aim); camera.lookAt(aim);
    off.copy(camera.position).sub(aim); set = { turn: Math.atan2(-off.z, off.x), rise: Math.atan2(off.y, Math.hypot(off.x, off.z)) }; fresh = false;
    frame(rig.low, rig.high, mode === 'whole' ? .125 : .42);
  };
  /* A lens that can look up without tilting, as in architectural photography: the tower stays straight */
  const frame = (low: number, high: number, wide: number) => {
    const grow = Math.max(1, 2 * wide / ((high - low) * camera.aspect)), a = low * grow, b = high * grow, mid = (a + b) / 2, span = b - a;
    camera.fov = 2 * Math.atan(span / 2) * 180 / Math.PI;
    camera.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: -mid / span, width: 1, height: 1 };
    camera.near = .12; camera.updateProjectionMatrix();
    for (const m of [here, ...signs.children]) m.scale.setScalar(m.userData.size * span);
  };

  /* ---- one frame */
  const q = new THREE.Quaternion(), qc = new THREE.Quaternion(), e = new THREE.Euler(), omega = [0, 0, 0, 0];
  const place = (dt: number) => {
    const left = run.time - run.ticks / 250, p = run.p.map((x, i) => x + (run.flying ? run.v[i]! * left : 0)) as Vec, [w, x, y, z] = run.q as [number, number, number, number];
    drone.position.set(...p); q.set(x, y, z, w); drone.quaternion.copy(q);
    qc.setFromEuler(e.set(0, run.camYaw, run.camPitch, 'YZX')); drone.userData.look(q.invert().multiply(qc));
    for (let i = 0; i < 4; i++) omega[i]! += (run.omega[i]! - omega[i]!) * Math.min(1, dt * (run.flying ? 12 : 1.6));
    drone.userData.spin(omega, dt); drone.userData.lights(clock, run.flying ? 1 : .4);
    const b = Math.atan2(-run.wind.now[2], run.wind.now[0]), near = Math.max(0, (run.wind.mean + run.wind.extra) * shear(3.5));
    sock.userData.blow(near, run.wind.mean < .3 ? 1.3 : b, clock);
    turbine.userData.cups.rotation.y -= dt * run.wind.mean * 1.6;
  };
  const breeze = (dt: number) => {
    const big = mode === 'whole', box = big ? [130, 90, 80] : [22, 13, 22], c = big ? [0, 45, 10] : rig.at, a = dustGeo.getAttribute('position'), k = dustGeo.getAttribute('color'), v = run.wind.now, tone = dark ? [.72, .84, .86] : [.3, .42, .46];
    dust.forEach((d, i) => {
      const y = Math.max(.3, c[1]! + d[1] * box[1]!), g = run.p[1] > 1 ? shear(y) / shear(run.p[1]) : shear(y), u = run.flying ? v : [.3 * run.wind.mean, 0, -.95 * run.wind.mean], speed = Math.hypot(u[0]!, u[2]!) * g, len = big ? .55 : .085;
      for (const j of [0, 2]) { d[j]! += u[j]! * g * dt * (big ? 1.6 : 1) / box[j]!; }
      /* the box moves with the camera, so the wind passes by and not along with it */
      const at = [0, 1, 2].map(j => { let t = j === 1 ? d[1] : d[j]! - (big ? 0 : (c[j]! / box[j]!) % 1); t -= Math.round(t); return c[j]! + t * box[j]!; }), edge = Math.min(1, 3.2 * (.5 - Math.max(Math.abs((at[0]! - c[0]!) / box[0]!), Math.abs((at[2]! - c[2]!) / box[2]!)))), alpha = Math.max(0, edge) * Math.min(.55, speed * .045) * (at[1]! < .35 ? 0 : 1);
      a.setXYZ(i * 2, at[0], at[1], at[2]); a.setXYZ(i * 2 + 1, at[0]! + u[0]! * g * len, at[1], at[2]! + u[2]! * g * len);
      k.setXYZW(i * 2, ...tone, 0); k.setXYZW(i * 2 + 1, ...tone, alpha);
    });
    a.needsUpdate = k.needsUpdate = true;
  };

  let was = '', since = 0;
  const load = () => {
    turbine.userData.damage(run.damage, SPEC.random(run.damage.length * 31 + seed)); turbine.userData.clean(); signs.clear(); closed.clear(); turbine.updateMatrixWorld(true);
    skins = turbine.userData.blades.map((b: any) => { const m = b.userData.mesh, pos = m.geometry.getAttribute('position'), nor = m.geometry.getAttribute('normal'), v = new THREE.Vector3(), at: Vec[] = [], face: Vec[] = []; for (let i = 0; i < pos.count; i++) { at.push(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).toArray()); face.push(v.fromBufferAttribute(nor, i).transformDirection(m.matrixWorld).toArray()); } return { at, face, seen: m.geometry.getAttribute('seen') }; });
    run.onPhoto = p => queue.push(p);
  };
  load();
  s.onTick(dt => {
    if (dark !== s.dark) theme();
    clock += dt; run.update(dt * pace);
    /* with reduced motion the picture rests while nothing flies */
    const live = !still || run.flying || frames < 9;
    turbine.userData.now.value = clock; turbine.userData.tint.value = mode === 'drone' ? 0 : dark ? .3 : .34;
    place(dt); film(dt); if (!still) breeze(dt * pace);
    const follow = mode !== 'whole', a = rig.at, small = mode === 'whole' && rig.far > 40;
    shine(small ? [0, 36, 6] : mode === 'drone' ? run.p : a, small ? 52 : 9.5);
    fog.near = follow ? dark ? 38 : 70 : 235; fog.far = follow ? 165 : 400;
    if (run.path !== drawn) { drawn = run.path; const src = run.path!, n = Math.floor(src.n / 3), pts = new Float32Array(n * 3); for (let i = 0; i < n; i++) pts.set(src.pts.subarray(i * 9, i * 9 + 3), i * 3); for (const l of [ahead, behind]) { l.geometry.dispose(); l.geometry = new THREE.BufferGeometry(); l.geometry.setAttribute('position', new THREE.BufferAttribute(pts, 3)); } }
    const i = Math.round(run.s / .3); ahead.visible = behind.visible = run.flying && mode !== 'drone'; ahead.geometry.setDrawRange(i, Infinity); behind.geometry.setDrawRange(0, i + 1);
    drone.visible = mode !== 'drone'; wind.visible = !still && mode !== 'drone'; signs.visible = mode !== 'drone'; here.visible = small && run.flying; here.position.set(...run.p); sky.visible = false;
    for (const m of signs.children) { off.copy(camera.position).sub(m.position); m.material.opacity = off.dot(aim.set(...(m.userData.face as Vec))) > 0 ? 1 : .4; }
    flashT = Math.max(0, flashT - dt * 1.5); flash.visible = flashT > 0 && mode !== 'drone'; flash.material.opacity = .85 * flashT;
    while (queue.length) develop(queue.shift()!, queue.length === 0);
    frames++;
    if (screen && live && mode !== 'drone' && frames % (run.flying ? 2 : 8) === 1) { look(run.p, run.camYaw, run.camPitch); snap(screen); }
    if (mode === 'drone') { sky.visible = true; sky.position.set(run.p[0], 0, run.p[2]); scene.fog = haze; ground.material.color.set(0x8b9489); dark = null; } else scene.fog = fog;
    const now = `${run.phase}|${run.reason}|${run.next}|${run.guard.pushing}|${run.wind.gustT >= 0}`;
    since += dt;
    if (now !== was || since > .2) { was = now; since = 0; changed(); }
    return live;
  });

  const api: DroneView = {
    get run() { return run; },
    start() {
      /* after a complete inspection, or on a new day: a turbine with other damage */
      if (run.next >= SHOTS.length) api.reset();
      const ok = run.start(); s.touch(); changed();
      return ok;
    },
    reset() { const w = run.wind.target; urls.splice(0).forEach(u => URL.revokeObjectURL(u)); run = new Flight({ wind: w, seed: ++seed }); queue.length = 0; load(); drawn = null; frames = 0; s.touch(); changed(); },
    look(m) { mode = m; mine.turn = mine.rise = 0; frames = 0; if (m === 'drone') fresh = true; s.touch(); changed(); },
    pace(k) { pace = k; },
    screen(c) { screen = c; },
    onChange(fn) { changed = fn; },
    onPicture(fn) { taken = fn; }
  };
  if (import.meta.env.DEV) Object.assign(window, { __drone: api });
  view(api);
  return () => { urls.forEach(u => URL.revokeObjectURL(u)); };
}
