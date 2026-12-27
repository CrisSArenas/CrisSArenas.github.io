/* The flight, drawn from what the simulation did. Every picture is made from recorded frames, so live, slow motion, replay and the time slider are the same picture. */
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { StageApi, StageOptions } from '@/three/stage';
import { makeExhaust, makeRocket } from '@/three/models/rocket.js';
import { DT, Flight, STAGE, type Fault, type Note, type Phase } from './sim.ts';
import { U, makeWorld } from './world.ts';

export const LANDING_STAGE: StageOptions = { eye: [26, 14, 30], look: [0, 3, 0], fov: 38, span: 15, polar: [.04, 1.6], key: [-5, 8, 6] };
const PHASES: Phase[] = ['fall', 'start', 'brake', 'final', 'down'], EVERY = 2 * DT;

/* one recorded moment; the first group is blended between frames */
const BLEND = ['t', 'x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'thrust', 'gx', 'gz', 'fx', 'fz', 'twist', 'legs', 'est', 'fall', 'vx', 'vz', 'left', 'aimX', 'aimZ', 'windX', 'windZ', 'tilt'] as const;
type Frame = Record<typeof BLEND[number], number> & { alt: number; sat: number; altOk: boolean; phase: number; proven: boolean; down: boolean; gone: boolean };
const record = (f: Flight): Frame => {
  const u = f.up, p = f.pilot, w = f.airflow;
  return { t: f.t, x: (f.px - STAGE.cg * u[0]) * U, y: f.height * U, z: (f.pz - STAGE.cg * u[2]) * U, qx: f.qx, qy: f.qy, qz: f.qz, qw: f.qw, thrust: f.thrust / STAGE.thrust, gx: f.gx, gz: f.gz, fx: f.fx, fz: f.fz, twist: f.twist, legs: f.legs, est: p.height, fall: f.destroyed ? 0 : -f.vy, vx: f.vx, vz: f.vz, left: p.left, aimX: p.aim.x, aimZ: p.aim.z, windX: w[0], windZ: w[1], tilt: f.tilt, alt: f.altimeter, sat: f.satellite, altOk: f.altimeterOk, phase: PHASES.indexOf(p.phase), proven: p.proven, down: f.touched, gone: f.destroyed };
};

export interface Shown { t: number; length: number; height: number; fall: number; tilt: number; alt: number; sat: number; altOk: boolean; phase: Phase; down: boolean; note: Note }
export interface LandingView {
  readonly mode: 'ready' | 'live' | 'over' | 'replay'; readonly flight: Flight;
  /* show the stage at its starting point, for this wind; `fresh` gives new gusts and starting errors */ prepare(wind: number, fresh?: boolean): void;
  start(): void; replay(): void; seek(t: number): void; slow(on: boolean): void;
  failAltimeter(kind: Fault, by: number): void; failStart(): void;
  onFrame(fn: (s: Shown) => void): void; onMode(fn: (mode: LandingView['mode']) => void): void;
}

export function setupLanding(s: StageApi, view: (v: LandingView) => void) {
  const { THREE, scene, camera, controls } = s, calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  camera.near = 2; camera.far = 1700; camera.updateProjectionMatrix();
  const world = makeWorld(s), rocket = makeRocket({ shell: 0xe8edef, cap: 0xc8a66b, dark: 0x3b454e, legs: 0 } as object), move = rocket.userData, fire = makeExhaust(), up = new THREE.Vector3(), mid = new THREE.Vector3();
  scene.add(rocket);
  fire.flame.position.y = move.exit; move.swivel.add(fire.flame); scene.add(fire.splash);
  const glow = new THREE.PointLight(0xffab5c, 0, 60, 1.6);
  scene.add(glow);

  /* the light of the flame, as a camera sees it */
  const hc = document.createElement('canvas'); hc.width = hc.height = 128;
  const hg = hc.getContext('2d')!, hr = hg.createRadialGradient(64, 64, 0, 64, 64, 64); hr.addColorStop(0, 'rgba(255,196,120,1)'); hr.addColorStop(.25, 'rgba(255,150,70,.42)'); hr.addColorStop(1, 'rgba(255,120,40,0)'); hg.fillStyle = hr; hg.fillRect(0, 0, 128, 128);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.renderOrder = 4; scene.add(halo);

  /* what a crash leaves on the ground */
  const bc = document.createElement('canvas'); bc.width = bc.height = 256;
  const bg = bc.getContext('2d')!; for (let i = 0; i < 90; i++) { const a = i * 2.4, d = 74 * Math.sqrt(i / 90) * (.7 + .5 * Math.abs(Math.sin(i * 7.7))), x = 128 + d * Math.cos(a), y = 128 + d * Math.sin(a), q = 18 + 26 * Math.abs(Math.sin(i * 3.1)), k = bg.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, 'rgba(6,6,7,.34)'); k.addColorStop(1, 'rgba(6,6,7,0)'); bg.fillStyle = k; bg.fillRect(0, 0, 256, 256); }
  const scorch = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, depthWrite: false })); scorch.rotation.x = -Math.PI / 2; scorch.renderOrder = -6; scorch.visible = false; scene.add(scorch);

  /* the plan: a line to the point where the stage is heading, and a ring around that point */
  const PTS = 40, lineGeo = new LineGeometry(), lineArr = new Float32Array(PTS * 3), line = new Line2(lineGeo, new LineMaterial({ color: 0x4fc1b0, linewidth: 1.7, transparent: true, opacity: .9, depthWrite: false } as object)), mark = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 72), new THREE.MeshBasicMaterial({ color: 0x4fc1b0, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  lineGeo.setPositions(lineArr); line.frustumCulled = false; line.renderOrder = 4; mark.rotation.x = -Math.PI / 2; mark.renderOrder = -5;
  scene.add(line, mark);

  /* dust and smoke: each puff is computed from the frame in which it was born */
  const N = 520, dg = new THREE.BufferGeometry(), dPos = new Float32Array(N * 3), dLook = new Float32Array(N * 4), dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { px: { value: 1 }, tint: { value: new THREE.Color() }, res: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'attribute vec4 look;varying vec4 vL;uniform float px;void main(){vL=look;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(900.,look.x*px/-m.z);}',
    fragmentShader: `varying vec4 vL;uniform vec3 tint;uniform vec2 res;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),k=.6*n(p*2.4+vL.w*40.)+.4*n(p*5.+vL.w*90.),a=(1.-smoothstep(.15,1.,r+.55*(k-.42)))*vL.y;vec2 e=abs(gl_FragCoord.xy/res*2.-1.);e*=e*e;a*=1.-smoothstep(.34,1.02,e.x+e.y);if(a<.004)discard;
      float g=clamp(vL.z*(.55+.9*k),0.,1.6);vec3 c=mix(tint*(.72+.5*k),mix(vec3(.93,.34,.07),vec3(1.,.85,.52),clamp(g-.45,0.,1.)),clamp(g,0.,1.));gl_FragColor=vec4(c,a);}`
  }));
  dg.setAttribute('position', new THREE.BufferAttribute(dPos, 3)); dg.setAttribute('look', new THREE.BufferAttribute(dLook, 4)); dust.frustumCulled = false; dust.renderOrder = 7; scene.add(dust);

  let flight = new Flight(), tape: Frame[] = [record(flight)], mode: LandingView['mode'] = 'ready', now = 0, rate = 1, wind = 6, seed = 3, crash = Infinity, stale = true, tell: (s: Shown) => void = () => {}, turn: (m: LandingView['mode']) => void = () => {};
  const cur = { ...tape[0]! } as Frame;
  const at = (t: number): Frame => {
    const i = Math.min(tape.length - 1, Math.max(0, t / EVERY)), a = tape[Math.floor(i)]!, b = tape[Math.min(tape.length - 1, Math.floor(i) + 1)]!, k = i - Math.floor(i);
    Object.assign(cur, k < .5 ? a : b);
    for (const n of BLEND) cur[n] = a[n] + (b[n] - a[n]) * k;
    return cur;
  };
  const set = (m: LandingView['mode']) => { mode = m; stale = true; turn(m); };

  /* ---- dust */
  const rnd = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const LIFE = 2.8, REACH = 13, SMOKE = 7, few = window.innerWidth < 720, RATE = few ? 60 : 110;
  const drawDust = (t: number) => {
    const last = Math.floor(Math.min(t, tape.at(-1)!.t) * RATE), room = N - 120;
    for (let j = 0; j < room; j++) {
      const id = last - j, born = id / RATE, age = t - born, o = j * 4;
      dLook[o + 1] = 0;
      if (id < 0 || age > LIFE) continue;
      const f = tape[Math.min(tape.length - 1, Math.round(born / EVERY))]!, hot = f.y + .4;
      if (f.thrust < .1 || hot > REACH || f.gone) continue;
      const power = f.thrust * (1 - hot / REACH) ** 1.5, a = rnd(id, 1) * 6.283, v = (8 + 20 * rnd(id, 2)) * power, r = 1.9 + v * .62 * (1 - Math.exp(-age / .62)) + .5 * age, size = .9 + 2.3 * Math.sqrt(age) * (.6 + .8 * rnd(id, 3));
      dPos[j * 3] = f.x + r * Math.cos(a) + f.windX * U * age * .55; dPos[j * 3 + 1] = .2 + size * .24 + (.25 + .9 * rnd(id, 4)) * age * power; dPos[j * 3 + 2] = f.z + r * Math.sin(a) + f.windZ * U * age * .55;
      dLook[o] = size * 2; dLook[o + 1] = Math.min(1, power * 1.7) * (few ? .4 : .3) * Math.min(1, age / .16) * (1 - age / LIFE) ** 1.4; dLook[o + 2] = Math.max(0, 1 - r / 3.4) * cur.thrust * .9; dLook[o + 3] = rnd(id, 5);
    }
    /* a crash: fire that turns into smoke and drifts away with the wind */
    for (let j = room; j < N; j++) {
      const i = j - room, o = j * 4, age = t - crash - rnd(i, 6) * .45, f = tape.at(-1)!;
      dLook[o + 1] = 0;
      if (age < 0 || age > SMOKE) continue;
      const a = rnd(i, 1) * 6.283, v = (2 + 9 * rnd(i, 2)) * (i % 3 ? 1 : 1.7), r = v * .6 * (1 - Math.exp(-age / .6)), size = 1.1 + 1.7 * Math.sqrt(age) * (.6 + .8 * rnd(i, 3));
      dPos[j * 3] = f.x + r * Math.cos(a) + f.windX * U * age * .6; dPos[j * 3 + 1] = .3 + size * .25 + (i % 3 ? 1 + 5.5 * rnd(i, 4) : .4) * (1 - Math.exp(-age / 1.4)); dPos[j * 3 + 2] = f.z + r * Math.sin(a) + f.windZ * U * age * .6;
      dLook[o] = size * 2; dLook[o + 1] = .42 * Math.min(1, age / .06) * (1 - age / SMOKE) ** 1.6; dLook[o + 2] = Math.max(0, 1.5 - age * (.8 + rnd(i, 7))); dLook[o + 3] = rnd(i, 5);
    }
    dg.attributes.position.needsUpdate = dg.attributes.look.needsUpdate = true;
  };

  /* ---- where it is heading, from the same rule the guidance uses */
  const drawPlan = (f: Frame) => {
    const flying = f.phase < 4 && !f.gone;
    line.visible = mark.visible = flying;
    if (!flying) return;
    const T = Math.max(.6, f.left + (f.phase === 2 ? 2.8 : 0)), tx = (f.proven ? 0 : f.aimX) * U, tz = (f.proven ? 0 : f.aimZ) * U, vx = f.vx * U, vz = f.vz * U, v = f.fall * U;
    /* braking: come to rest over the target; falling: straight there */
    const a = (p: number, w: number, g: number) => [(6 * (g - p) - 4 * w * T) / (T * T), (6 * (p - g) + 2 * w * T) / (T * T)];
    const [ax, bx] = a(f.x, vx, tx), [az, bz] = a(f.z, vz, tz), drop = f.proven ? 2 * (v * T - f.y) / (T * T) : 0;
    for (let i = 0; i < PTS; i++) {
      const t = T * i / (PTS - 1), q = t * t / 2, c = t * t * t / (6 * T);
      lineArr[i * 3] = f.proven ? f.x + vx * t + ax! * q + (bx! - ax!) * c : f.x + (tx - f.x) * t / T; lineArr[i * 3 + 2] = f.proven ? f.z + vz * t + az! * q + (bz! - az!) * c : f.z + (tz - f.z) * t / T;
      lineArr[i * 3 + 1] = Math.max(.05, f.proven ? f.y - v * t + drop * q : f.y * (1 - i / (PTS - 1)));
    }
    lineGeo.setPositions(lineArr);
    mark.position.set(tx, .04, tz);
    const color = f.proven ? 0x4fc1b0 : 0xc8a66b;
    line.material.color.set(s.dark || !f.proven ? color : 0x0b6b63); mark.material.color.copy(line.material.color);
    const show = Math.min(1, f.y / 10);
    line.material.opacity = .85 * show; mark.material.opacity = .95 * Math.min(1, f.y / 4);
  };

  /* ---- the camera: over the shoulder at first, then it swings down to the ground, always with the stage and the pad in the picture */
  const C = new THREE.Vector3(), P = new THREE.Vector3(), dir = new THREE.Vector3(), target = new THREE.Vector3(), shown = new THREE.Spherical(), v3 = new THREE.Vector3(), user = { az: 0, el: 0 };
  let placed = false, side = false;
  const film = (f: Frame, t: number) => {
    /* whatever the visitor turned since the last frame stays */
    if (placed) { v3.copy(camera.position).sub(controls.target); const n = new THREE.Spherical().setFromVector3(v3); let d = n.theta - shown.theta; d -= Math.round(d / 6.2832) * 6.2832; if (Math.abs(d) > 1e-4 || Math.abs(n.phi - shown.phi) > 1e-4) { user.az += d; user.el = Math.min(.9, Math.max(-.9, user.el - (n.phi - shown.phi))); } }
    const h = Math.max(0, f.y), wide = camera.aspect, near = 1 - Math.min(1, h / 34), ease = near * near * (3 - 2 * near);
    C.set(f.x, f.y, f.z).addScaledVector(up, 6);
    /* close to the ground the camera stays with the pad, so that the last corrections can be seen */
    const gap = Math.hypot(f.x, f.z), hold = ease * Math.min(1, 7 / Math.max(gap, .01)), cx = C.x * (1 - hold), cz = C.z * (1 - hold);
    P.set(f.x * ease * (1 - Math.min(1, 7 / Math.max(gap, .01))), 0, f.z * ease * (1 - Math.min(1, 7 / Math.max(gap, .01))));
    const az = (side ? 2.5 : 1.02) - .55 * ease + user.az, far = (wide < 1 ? 28 : 26.5) + 12 * Math.exp(-(((h - 15) / 13) ** 2));
    /* the highest angle needed to keep both in the picture */
    const BETA = .45, sees = (e: number) => { const x = far * Math.cos(e), y = far * Math.sin(e), g = Math.hypot(cx - P.x, cz - P.z); return Math.atan2(C.y + y, Math.max(1, x + g * .2)) - e; };
    let lo = .085, hi = 1.1;
    if (sees(hi) < BETA) for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (sees(m) > BETA) lo = m; else hi = m; }
    const el = Math.min(1.45, Math.max(.03, hi + user.el)), ce = Math.cos(el);
    camera.position.set(cx + far * ce * Math.cos(az), Math.max(.9, C.y - 2.2 * ease + far * Math.sin(el)), cz + far * ce * Math.sin(az));
    /* look between the stage and the pad */
    const toC = Math.atan2(C.y - camera.position.y, Math.hypot(C.x - camera.position.x, C.z - camera.position.z)), toP = Math.atan2(-camera.position.y, Math.max(1, Math.hypot(P.x - camera.position.x, P.z - camera.position.z)));
    const down = Math.min(.155, Math.max(0, (toC - toP) * .4)), e = toC - down;
    dir.set(-Math.cos(az) * Math.cos(e), Math.sin(e), -Math.sin(az) * Math.cos(e));
    target.copy(camera.position).addScaledVector(dir, far);
    const shake = calm ? 0 : f.thrust * .035 * Math.max(0, 1 - h / 60);
    if (shake) { target.x += shake * Math.sin(t * 71); target.y += shake * Math.sin(t * 83 + 1); }
    const fov = wide < 1.05 ? 44 : 40;
    if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    controls.target.copy(target); camera.lookAt(target);
    shown.setFromVector3(v3.copy(camera.position).sub(target)); placed = true;
  };

  const draw = (t: number) => {
    const f = at(t), day = !s.dark;
    rocket.position.set(f.x, f.y, f.z); rocket.quaternion.set(f.qx, f.qy, f.qz, f.qw).normalize(); rocket.visible = !f.gone;
    up.set(0, 1, 0).applyQuaternion(rocket.quaternion);
    move.setLegs(f.legs); move.setSwivel(f.gx, f.gz); move.setFins([f.fz + f.twist, f.fz - f.twist, f.fx - f.twist, f.fx + f.twist]);
    const nozzle = f.y + .44 * up.y, flicker = f.thrust * (1 + (calm ? 0 : .025 * Math.sin(t * 57) + .02 * Math.sin(t * 91)));
    fire.set(flicker, t, Math.max(.02, nozzle / Math.max(.2, up.y)), day);
    fire.splash.position.set(f.x + up.x * .44 - f.gx * nozzle, 0, f.z + up.z * .44 - f.gz * nozzle);
    glow.position.set(f.x - up.x * 1.6, Math.max(.9, nozzle - 2.2), f.z - up.z * 1.6); glow.intensity = flicker * (day ? 60 : 210);
    halo.visible = !day && f.thrust > .02 && !f.gone; halo.position.set(f.x - up.x * .9, f.y - up.y * .9 + .44, f.z - up.z * .9); halo.scale.setScalar(5 + 7 * flicker); halo.material.opacity = .5 * flicker;
    scorch.visible = f.gone;
    if (f.gone) scorch.position.set(f.x, .02, f.z);
    drawPlan(f); film(f, t); drawDust(t);
    s.renderer.getDrawingBufferSize(dust.material.uniforms.res.value);
    dust.material.uniforms.px.value = s.canvas.height / 2 / Math.tan(camera.fov * Math.PI / 360); dust.material.uniforms.tint.value.set(day ? 0xc6c1b8 : 0x857f77).convertLinearToSRGB();
    line.material.resolution.set(s.canvas.clientWidth, s.canvas.clientHeight);
    world.update(mid.copy(C), mode === 'ready' ? 0 : f.fall, calm);
    let note = flight.notes[0]!;
    for (const n of flight.notes) if (n.t <= t + .001) note = n;
    tell({ t, length: tape.at(-1)!.t, height: f.est, fall: f.fall, tilt: f.tilt, alt: f.alt, sat: f.sat, altOk: f.altOk, phase: PHASES[f.phase]!, down: f.down, note });
  };

  let wasDark = s.dark, wasSize = 0;
  s.onTick(dt => {
    if (mode === 'live') {
      now += dt * rate;
      let n = 0;
      while (!flight.done && flight.t < now + EVERY && n++ < 24) { flight.step(); flight.step(); tape.push(record(flight)); if (flight.destroyed && crash === Infinity) crash = flight.t; }
      if (flight.done && now > flight.t + (crash < Infinity ? 7 : 1.6)) { set('over'); }
    } else if (mode === 'replay') {
      now += dt * rate;
      if (now > tape.at(-1)!.t + (crash < Infinity ? 7 : 1.6)) set('over');
    }
    const moving = mode === 'live' || mode === 'replay', size = s.canvas.width + s.canvas.height;
    /* at rest a new picture is only needed after a change */
    if (moving || stale || s.dark !== wasDark || size !== wasSize) { stale = false; wasDark = s.dark; wasSize = size; draw(now); s.touch(); }
    return moving;
  });

  const api: LandingView = {
    get mode() { return mode; }, get flight() { return flight; },
    prepare(w, fresh) { wind = w; if (fresh) seed++; flight = new Flight({ wind, seed }); tape = [record(flight)]; now = 0; crash = Infinity; side = false; set('ready'); },
    start() { side = false; set('live'); },
    replay() { now = 0; side = !side; user.az = user.el = 0; set('replay'); },
    seek(t) { now = t; stale = true; if (mode !== 'over') set('over'); },
    slow(on) { rate = on ? .25 : 1; },
    failAltimeter(kind, by) { flight.failAltimeter(kind, by); }, failStart() { flight.failStart(); },
    onFrame(fn) { tell = fn; }, onMode(fn) { turn = fn; }
  };
  view(api);
  return () => world.dispose();
}
