/* The warehouse, drawn from a Fleet. The simulation decides everything; this file only looks at it. */
import type { StageApi, StageOptions } from '@/three/stage';
import { makeParcels, makePerson, makeRobots, makeShelves, makeSite } from '@/three/models/warehouse.js';
import { AISLES, AISLE_FROM, AISLE_TO, CROSSING, D, KIND, STATIONS, W, cell, slotName, stationX, xOf, zOf } from './floor.ts';
import { createFleet, type Fleet, type FleetEvent, type Robot } from './sim.ts';
import { LIFT } from './motion.ts';

const FRONT = D + 3.2, TEAL = 0x4fc1b0, SAND = 0xd9b572, RED = 0xe5614f, GREY = 0x5c6870;
export const STAGE: StageOptions = { eye: [17.9, 36, 43.4], look: [16.05, 0, 11.6], fov: 20, width: 41.5, span: 21, polar: [.2, 1.2], key: [-5, 9, 4], floor: 0 };
/* a narrow screen looks along the long side, so that the robots stay large enough to touch */
export const STAGE_TALL: StageOptions = { ...STAGE, eye: [47.4, 36, 13.2], look: [17.8, 0, 10.9], width: 25 };

export interface FleetView {
  fleet: Fleet; select(id: number | null): void; follow(id: number | null): void; routes(on: boolean): void; pause(on: boolean): void; speed(x: number): void; restart(): void;
  busy(): number; onEvent(fn: (e: FleetEvent | null) => void): void; onHover(fn: (id: number | null) => void): void;
}
export const START = 24, SEED = 5;
const fresh = () => { const f = createFleet({ robots: START, seed: SEED, stream: 30, explain: true }); f.run(2.5); f.events.length = 0; return f; };

export function doing(f: Fleet, r: Robot): string {
  const at = (c: number) => `station ${Math.floor((xOf(c) - 1) / 6) + 1}`;
  switch (r.phase) {
    case 'broken': return 'Broken down';
    case 'lost': return 'Waiting for its connection';
    case 'toShelf': return `Fetching shelf ${slotName(r.goal)}`;
    case 'lifting': return `Lifting shelf ${slotName(r.cell)}`;
    case 'toStation': return KIND[r.goal] === 4 ? `Bringing goods to ${at(r.goal)}` : 'Waiting for a free station';
    case 'atStation': return `At ${at(r.cell)}`;
    case 'returning': return KIND[r.goal] === 2 ? `Taking the shelf to ${slotName(r.goal)}` : 'Looking for a way';
    case 'lowering': return 'Setting the shelf down';
    case 'toDock': return 'Driving to its charger';
    case 'parked': return r.battery < 99 ? `Charging, ${Math.round(r.battery)}%` : 'Ready at its dock';
    default: return f.queue.length ? 'Choosing the next order' : 'Waiting for an order';
  }
}

/* flat bands on the floor: routes, frames and squares, rebuilt when needed and drawn in one go */
function makeBand(THREE: any, scene: any, color: number, opacity: number, through: number, max = 1600) {
  const pos = new Float32Array(max * 12), uv = new Float32Array(max * 8), idx = new Uint32Array(max * 6), geo = new THREE.BufferGeometry();
  for (let i = 0; i < max; i++) idx.set([0, 2, 1, 0, 3, 2].map(k => k + i * 4), i * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const c = document.createElement('canvas'); c.width = 64; c.height = 4;
  const g = c.getContext('2d')!, fade = g.createLinearGradient(0, 0, 64, 0);
  fade.addColorStop(0, '#6a6a6a'); fade.addColorStop(.55, '#777'); fade.addColorStop(.9, '#fff'); fade.addColorStop(1, '#6a6a6a');
  g.fillStyle = fade; g.fillRect(0, 0, 64, 4);
  const map = new THREE.CanvasTexture(c); map.wrapS = THREE.RepeatWrapping;
  const make = (o: number, depthTest: boolean, order: number) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, alphaMap: map, transparent: true, opacity: o, depthWrite: false, depthTest, toneMapped: false })); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const meshes = [make(opacity, true, 4), ...(through ? [make(through, false, 6)] : [])];
  let n = 0;
  const quad = (x0: number, z0: number, x1: number, z1: number, u0: number, u1: number, alongZ: boolean, y: number) => {
    if (n >= max) return;
    pos.set([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], n * 12);
    uv.set(alongZ ? [u0, 0, u0, 1, u1, 1, u1, 0] : [u0, 0, u1, 0, u1, 1, u0, 1], n * 8);
    n++;
  };
  return {
    clear() { n = 0; },
    /* a route from corner to corner; the bright marks run in the direction of travel */
    line(p: [number, number][], w: number, y = .02) {
      let far = 0;
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1]!, [bx, bz] = p[i]!, len = Math.abs(bx - ax) + Math.abs(bz - az), s = Math.sign(bx - ax || bz - az), h = w / 2, a = i > 1 ? h : 0, b = i < p.length - 1 ? h : 0;
        if (len < 1e-4) continue;
        if (Math.abs(bz - az) > Math.abs(bx - ax)) quad(ax - h, az + s * a, ax + h, bz + s * b, (far + a) * .8, (far + len + b) * .8, true, y);
        else quad(ax + s * a, az - h, bx + s * b, az + h, (far + a) * .8, (far + len + b) * .8, false, y);
        far += len;
      }
    },
    frame(x: number, z: number, r: number, w: number, y = .021) { for (const s of [-1, 1]) { quad(x - r, z + s * r - w / 2, x + r, z + s * r + w / 2, .9, .9, false, y); quad(x + s * r - w / 2, z - r + w / 2, x + s * r + w / 2, z + r - w / 2, .9, .9, false, y); } },
    square(x: number, z: number, r: number, y = .012) { quad(x - r, z - r, x + r, z + r, .9, .9, false, y); },
    show(time: number) { geo.setDrawRange(0, n * 6); geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true; map.offset.x = -time * 1.4 % 1; for (const m of meshes) m.visible = n > 0; },
    tint(c: number) { for (const m of meshes) m.material.color.set(c); }
  };
}

export function setupFleet(s: StageApi, ready: (v: FleetView) => void) {
  const { THREE, scene, canvas } = s;
  let f = fresh(), paused = false, rate = 2, every = false, hover: number | null = null, picked: number | null = null, tail: number | null = null, dark: boolean | null = null, clock = 0;
  let onEvent: (e: FleetEvent | null) => void = () => {}, onHover: (id: number | null) => void = () => {};

  const site: any = makeSite({ W, D, kind: (x: number, z: number) => KIND[cell(x, z)], stations: Array.from({ length: STATIONS }, (_, i) => stationX(i)), aisles: AISLES, crossing: CROSSING, front: FRONT } as any);
  const robots: any = makeRobots(f.robots.length), shelves: any = makeShelves(f.shelves.length, window.innerWidth < 720), parcels: any = makeParcels(70);
  scene.add(site, robots, shelves, parcels);
  const looks = [{ skin: 0xc49a78 }, { skin: 0x8a5f44, hair: 0x15110f }, { skin: 0xe0b896, hair: 0x6b4a2f }, { skin: 0xa87850, hair: 0x15110f }, { skin: 0xd3a583, hair: 0x3a2a1e }];
  const people: any[] = looks.map((l, i) => { const p: any = makePerson(l as any); p.position.set(stationX(i), 0, D + .5); p.rotation.y = Math.PI; scene.add(p); return p; });
  const walkers: any[] = AISLES.map((x, i) => { const p: any = makePerson({ ...looks[(i * 2 + 1) % 5], cloth: 0x2f3a42 } as any); p.position.set(x, 0, D); p.visible = false; scene.add(p); return p; });

  /* a closed aisle: striped floor, from the first moment on */
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 15;
  for (let i = -64; i <= 128; i += 45.25) { g.beginPath(); g.moveTo(i - 8, 72); g.lineTo(i + 72, -8); g.stroke(); }
  const zones = AISLES.map(x => {
    const n = AISLE_TO - AISLE_FROM + 1, map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1, n);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.98, n), new THREE.MeshBasicMaterial({ color: SAND, map, transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, .014, (AISLE_FROM + AISLE_TO) / 2); m.renderOrder = 3; scene.add(m);
    return m;
  });

  const routes = makeBand(THREE, scene, TEAL, .95, .22), others = makeBand(THREE, scene, TEAL, .85, .22), floors = makeBand(THREE, scene, TEAL, .3, 0, 400), alarm = makeBand(THREE, scene, RED, .95, .5, 200);

  /* short labels next to robots; plain HTML, so the text stays sharp */
  const layer = document.createElement('div');
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
  canvas.parentElement!.appendChild(layer);
  const tags: HTMLDivElement[] = [];
  const v = new THREE.Vector3(), screen = (x: number, y: number, z: number): [number, number] => { v.set(x, y, z).project(s.camera); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight]; };
  let used = 0;
  const tag = (id: number, title: string, line: string, tone: 'teal' | 'red') => {
    let t = tags[used];
    if (!t) { t = document.createElement('div'); t.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;border-radius:8px;padding:5px 9px;font-size:12.5px;line-height:1.35;background:var(--c-card);color:var(--c-text);box-shadow:inset 0 0 0 1px var(--c-chip-border);will-change:transform'; t.innerHTML = '<b style="font-weight:600"></b><span style="display:block;color:var(--c-text-2)"></span>'; layer.appendChild(t); tags.push(t); }
    used++;
    const p = f.pose(id), [x, y] = screen(p.x, p.loaded ? 1.45 : .4, p.z), b = t.firstChild as HTMLElement, l = t.lastChild as HTMLElement;
    if (b.textContent !== title) b.textContent = title;
    if (l.textContent !== line) { l.textContent = line; l.style.display = line ? 'block' : 'none'; }
    b.style.color = tone === 'red' ? 'var(--c-negative)' : 'var(--c-green)';
    const w = t.offsetWidth, left = Math.max(4, Math.min(canvas.clientWidth - w - 4, x - w / 2)), top = y - t.offsetHeight - 10;
    t.style.transform = `translate(${left.toFixed(1)}px,${Math.max(4, top).toFixed(1)}px)`; t.style.display = 'block';
  };

  /* the parcels that leave: from the bench to the belt, then along it */
  let sent: { x: number; t0: number; turn: number }[] = [], counted = f.stations.map(st => st.picked);
  const SLIDE = 1.3, BELT = .75, onBelt = (p: { x: number; t0: number }, t: number) => p.x + .3 + Math.max(0, t - p.t0 - SLIDE) * BELT;
  const drawParcels = () => {
    f.stations.forEach((st, i) => {
      if (st.picked === counted[i]) return;
      counted[i] = st.picked;
      const p = { x: stationX(i), t0: f.now, turn: (st.picked * 37 % 10 - 5) * .03 };
      /* wait for a gap on the belt */
      for (let k = 0; k < 20 && sent.some(q => Math.abs(onBelt(q, p.t0 + SLIDE) - onBelt(p, p.t0 + SLIDE)) < .5); k++) p.t0 += .3;
      sent.push(p);
    });
    const end = site.userData.end;
    sent = sent.filter(p => onBelt(p, f.now) < end + .3).slice(-70);
    let n = 0;
    for (const p of sent) {
      const t = f.now - p.t0;
      if (t < 0) continue;
      const k = Math.min(1, t / SLIDE), e = k * k * (3 - 2 * k);
      parcels.userData.set(n++, onBelt(p, f.now), .885 - .22 * Math.max(0, e * 2 - 1), site.userData.bench + (site.userData.belt - site.userData.bench) * e, p.turn);
    }
    parcels.count = n;
    parcels.instanceMatrix.needsUpdate = true;
  };

  const ease = (k: number) => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k), spin = (from: number, to: number, k: number) => from + (to - from) * k;
  const stand = people.map((_, i) => stationX(i));
  const drawPeople = (dt: number) => {
    f.stations.forEach((st, i) => {
      const p = people[i]!, busy = st.robot >= 0, k = busy ? (f.now - st.from) / (st.until - st.from) : 0, want = busy ? xOf(f.robots[st.robot]!.cell) : stand[i]!, was = stand[i]!, home = stationX(i) - .35;
      const half = k * 2 % 1, atBench = ease((half - .42) / .16) * (1 - ease((half - .88) / .12)), x = spin(want, home, atBench);
      stand[i] = was + Math.max(-dt * 1.6, Math.min(dt * 1.6, x - was));
      const v = Math.abs(stand[i]! - was) / Math.max(1e-4, dt), reach = busy ? Math.max(ease((half - .08) / .14) * (1 - atBench * .2), .0) * (1 - ease((half - .86) / .1)) : 0;
      p.position.set(stand[i]!, 0, D + .45 + atBench * .22);
      p.rotation.y = Math.PI * (1 - atBench);
      p.userData.pose({ reach, lean: reach * .12, holding: busy && half > .3 && half < .8, stride: f.now * 8, amount: Math.min(1, v) * .7 });
    });
    f.aisles.forEach((a, i) => {
      const w = walkers[i]!, z = a.stage === 'open' ? null : a.stage === 'clearing' ? D - .3 : f.personAt(i), m = zones[i]!.material, goal = a.stage === 'open' ? 0 : a.stage === 'clearing' ? .28 : .62;
      m.opacity += (goal - m.opacity) * Math.min(1, dt * 3);
      zones[i]!.visible = m.opacity > .01;
      if (z === null) { w.scale.setScalar(Math.max(.001, w.scale.x - dt * 3)); w.visible = w.scale.x > .02; return; }
      if (!w.visible) { w.visible = true; w.scale.setScalar(.02); w.position.z = z; w.rotation.y = Math.PI; }
      w.scale.setScalar(Math.min(1, w.scale.x + dt * 3));
      const step = z - w.position.z, going = Math.abs(step) > 1e-4, dir = step < 0 ? Math.PI : 0;
      if (going) w.rotation.y += (dir - w.rotation.y) * Math.min(1, dt * 6);
      w.position.z = z;
      w.userData.pose({ stride: z * 4.4, amount: going ? 1 : 0, reach: going ? 0 : .35 });
    });
  };

  const slotSeen = new Int16Array(f.shelves.length).fill(-2);
  const draw = (dt: number) => {
    if (dark !== s.dark) { dark = s.dark; site.userData.theme(dark); for (const b of [routes, others, floors]) b.tint(dark ? TEAL : 0x0b8a7d); s.renderer.toneMappingExposure = dark ? 1 : 1.05; }
    routes.clear(); others.clear(); floors.clear(); alarm.clear(); used = 0;
    for (const r of f.robots) {
      const p = f.pose(r.id), broken = r.phase === 'broken', noticed = f.now - r.rerouted < 7, mine = r.id === hover || r.id === picked || r.id === tail;
      robots.userData.set(r.id, p.x, p.z, p.yaw, p.lift);
      if (r.shelf >= 0) { shelves.userData.set(r.shelf, p.x, p.z, p.lift); slotSeen[r.shelf] = -1; }
      else if (r.phase === 'lifting' || (broken && KIND[r.cell] === 2)) { const id = f.shelves.findIndex(q => q.slot === r.cell); if (id >= 0) { shelves.userData.set(id, xOf(r.cell), zOf(r.cell), p.lift); slotSeen[id] = -1; } }
      robots.userData.color(r.id, broken ? RED : noticed || r.held ? SAND : r.on || r.phase !== 'parked' ? TEAL : GREY);
      const way = !broken && r.segs.length && (mine || noticed || every) ? f.path(r.id) : null;
      if (way && way.length > 1) { const b = mine || noticed ? routes : others, end = way[way.length - 1]!; b.line(way, mine ? .17 : noticed ? .13 : .09); if (mine || noticed) b.frame(end[0], end[1], .5, mine ? .07 : .05); }
      if (moving(r) && !r.held) for (const q of f.owns(r.id)) floors.square(xOf(q), zOf(q), .5);
      if (broken) { const pulse = .62 + .06 * Math.sin(clock * 4); alarm.frame(p.x, p.z, pulse, .08); }
    }
    f.shelves.forEach((q, i) => { if (q.slot >= 0 && slotSeen[i] !== q.slot) { shelves.userData.set(i, xOf(q.slot), zOf(q.slot), 0); slotSeen[i] = q.slot; } });
    robots.userData.done();
    for (const b of [routes, others, floors, alarm]) b.show(clock);
    for (const r of f.robots) if (r.phase === 'broken' && r.id !== hover && used < 8) tag(r.id, `Robot ${r.id + 1}`, 'Broken down', 'red');
    const one = hover ?? picked ?? tail;
    if (one !== null) { const r = f.robots[one]!, b = r.phase === 'broken'; tag(one, `Robot ${one + 1}`, b ? 'Broken down. Click to repair it' : doing(f, r), b ? 'red' : 'teal'); }
    for (let i = used; i < tags.length; i++) tags[i]!.style.display = 'none';
    drawParcels(); drawPeople(dt);
  };
  const moving = (r: Robot) => r.segs.some(q => q.t1 > f.now);

  /* the camera rides along with one robot, and comes back */
  const home = { eye: s.camera.position.clone(), look: s.controls.target.clone() }, move = { k: 1, eye: new THREE.Vector3(), look: new THREE.Vector3() }, look = new THREE.Vector3(), eye = new THREE.Vector3();
  const near = window.innerWidth < 720 ? new THREE.Vector3(9.5, 6.4, 3.6) : new THREE.Vector3(3.6, 3.9, 9.4), startMove = () => { move.k = 0; move.eye.copy(s.camera.position); move.look.copy(s.controls.target); s.touch(); };
  const camera = (dt: number) => {
    if (move.k < 1) {
      move.k = Math.min(1, move.k + dt / 1.5);
      const e = ease(move.k);
      if (tail !== null) { const p = f.pose(tail); look.set(p.x, .5, p.z); eye.copy(look).add(near); } else { look.copy(home.look); eye.copy(home.eye); }
      s.controls.target.lerpVectors(move.look, look, e); s.camera.position.lerpVectors(move.eye, eye, e);
    } else if (tail !== null) { const p = f.pose(tail); look.set(p.x, .5, p.z).sub(s.controls.target); s.controls.target.add(look); s.camera.position.add(look); }
  };

  s.onTick(dt => {
    const run = !paused, t = run ? dt * rate : 0;
    clock += dt;
    if (run) { const n = f.events.length; f.advance(f.now + t); for (let i = n; i < f.events.length; i++) onEvent(f.events[i]!); }
    camera(dt);
    draw(Math.max(t, 1e-5));
    return run || hover !== null || move.k < 1 || every;
  });

  /* the robot nearest to the pointer, measured on the screen: easy to hit, also with a finger */
  const nearest = (e: PointerEvent, reach: number) => {
    const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best: number | null = null, d = reach;
    s.camera.updateMatrixWorld();
    for (const r of f.robots) { const p = f.pose(r.id), [sx, sy] = screen(p.x, p.loaded ? .7 : .2, p.z), k = Math.hypot(sx - x, sy - y) + (r.phase === 'parked' ? 8 : 0); if (k < d) { d = k; best = r.id; } }
    return best;
  };
  const say = (n: number) => { for (let i = n; i < f.events.length; i++) onEvent(f.events[i]!); s.touch(); };
  let down: [number, number] = [0, 0];
  const press = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
  const release = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7) return;
    const id = nearest(e, e.pointerType === 'mouse' ? 30 : 38);
    if (id === null) return;
    const n = f.events.length;
    if (f.robots[id]!.phase === 'broken') f.repair(id); else f.break(id);
    say(n);
  };
  const point = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const id = nearest(e, 30);
    if (id === hover) return;
    hover = id; canvas.style.cursor = id === null ? '' : 'pointer'; onHover(id); s.touch();
  };
  const leave = () => { hover = null; onHover(null); s.touch(); };
  canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointerup', release); canvas.addEventListener('pointermove', point); canvas.addEventListener('pointerleave', leave);

  ready({
    get fleet() { return f; },
    select(id) { picked = id; s.touch(); },
    follow(id) { tail = id; s.controls.minPolarAngle = id === null ? .2 : .5; s.controls.maxPolarAngle = id === null ? 1.2 : 1.45; startMove(); },
    routes(on) { every = on; s.touch(); },
    pause(on) { paused = on; s.touch(); },
    speed(x) { rate = x; },
    restart() { f = fresh(); sent = []; counted = f.stations.map(st => st.picked); slotSeen.fill(-2); hover = picked = null; if (tail !== null) { tail = null; startMove(); } onEvent(null); s.touch(); },
    /* a robot in the middle of the floor that is carrying something: the most useful one to stop */
    busy() { const score = (r: Robot) => { const p = f.pose(r.id); return (r.phase === 'broken' || r.phase === 'parked' ? 1000 : 0) + (r.phase === 'toStation' ? 0 : 20) + (Math.abs(p.speed) > .4 ? 0 : 30) + Math.abs(p.x - 16) + Math.abs(p.z - 15.5) * 2; }; return [...f.robots].sort((a, b) => score(a) - score(b))[0]!.id; },
    onEvent(fn) { onEvent = fn; }, onHover(fn) { onHover = fn; }
  });
  return () => { layer.remove(); };
}
export { LIFT };
