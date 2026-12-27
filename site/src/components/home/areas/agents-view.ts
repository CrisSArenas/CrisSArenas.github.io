/* An agent system in layers. A document drops through a slot in each of them, unless a layer stops it. */
import type { StageApi, StageOptions } from '@/three/stage';
import { G, M, at, bake, cyl, ext, mat, metal, pipe, rbox, rod } from '@/three/parts.js';
import { LAYERS } from './layers';
import { calm, near, onPick, partOf, smooth, type Handle } from './motion';

export const AGENTS_STAGE: StageOptions = { eye: [6.6, 7.2, 10.6], look: [-.5, 2.42, 0], fov: 30, width: 7.4, floor: 4.6, floorY: -.12, span: 5.5, polar: [.6, 1.42], key: [3, 8, 6] };
export type Phase = 'idle' | 'moving' | 'blocked' | 'waiting' | 'done' | 'refused';
export interface AgentsHandle extends Handle { send(hidden: boolean): void; decide(yes: boolean): void }
const GAP = 1.04, W = 4.3, D = 2.5, SLOT: [number, number] = [1.28, .26], SW = 1.08, SD = 1.36, TOP = 6.2, level = (i: number) => (LAYERS.length - 1 - i) * GAP;

function sheet(THREE: any, bad: boolean) {
  const c = document.createElement('canvas'); c.width = 168; c.height = 224;
  const g = c.getContext('2d')!; g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, 168, 224);
  g.fillStyle = '#39434a'; g.fillRect(20, 22, 74, 11);
  for (let i = 0; i < 9; i++) { const hot = bad && (i === 4 || i === 5); g.fillStyle = hot ? '#d1402f' : '#a9b0b3'; g.fillRect(20, 54 + i * 17, hot ? 128 : 128 - (i * 37) % 46, hot ? 9 : 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function setupAgents(s: StageApi, on: { picked(id: string | null): void; phase(p: Phase, layer: number): void }): AgentsHandle {
  const { THREE, scene, controls } = s, still = calm();
  controls.minAzimuthAngle = -.1; controls.maxAzimuthAngle = 1.15;
  const steel = metal(0xaab2b8, .36), dark = mat(0x2a343b, { roughness: .6 }), teal = mat(0x43ab9d, { roughness: .45 }), gold = mat(0xc8a66b, { roughness: .45 }), red = mat(0xd4553f, { roughness: .5 }), pale = mat(0xdfe4e4, { roughness: .55 });
  const plateShape = () => {
    const p = new THREE.Shape(), r = .16, x = W / 2, z = D / 2, h = new THREE.Path(), [cx, cz] = SLOT, a = SW / 2, b = SD / 2;
    p.moveTo(-x + r, -z); p.lineTo(x - r, -z); p.quadraticCurveTo(x, -z, x, -z + r); p.lineTo(x, z - r); p.quadraticCurveTo(x, z, x - r, z); p.lineTo(-x + r, z); p.quadraticCurveTo(-x, z, -x, z - r); p.lineTo(-x, -z + r); p.quadraticCurveTo(-x, -z, -x + r, -z);
    /* the shape is drawn flat and turned over later, so its y is minus z */
    h.moveTo(cx - a, -cz - b); h.lineTo(cx - a, -cz + b); h.lineTo(cx + a, -cz + b); h.lineTo(cx + a, -cz - b); h.closePath(); p.holes.push(h);
    return p;
  };
  const geo = ext(plateShape(), .07, .018);
  /* what stands on each layer, left of the slot */
  const things: Record<string, () => any> = {
    input: () => G([0, 1, 2].map(i => M(rbox(.86, .035, 1.12, .01, 2), pale, [-1.25 + i * .05, .08 + i * .05, .04 * i], [0, .12 - i * .1, 0])), M(rbox(.86, .035, 1.12, .01, 2), pale, [-.1, .08, 0], [0, -.14, 0])),
    check: () => G(M(rbox(.12, .62, .12, .03), steel, [-1.5, .35, 0]), M(rbox(.12, .62, .12, .03), steel, [-.1, .35, 0]), M(rbox(1.52, .12, .16, .03), steel, [-.8, .68, 0]), M(rbox(1.28, .5, .025, .008, 2), mat(0x43ab9d, { transparent: true, opacity: .38, roughness: .2 }), [-.8, .36, 0]), M(rbox(.8, .03, 1.0, .01, 2), pale, [-.8, .08, .1])),
    agents: () => { const p = [[-1.5, 0, .55], [-.15, 0, .55], [-.82, 0, -.7]] as const, up = (q: readonly number[]) => [q[0], .16, q[2]]; return G(p.map((q, i) => G(M(cyl(.36, .2, .05), i === 2 ? gold : teal, [q[0], .16, q[2]]), M(new THREE.SphereGeometry(.17, 32, 20), pale, [q[0], .38, q[2]]))), rod(up(p[0]), up(p[1]), .035, steel), rod(up(p[1]), up(p[2]), .035, steel), rod(up(p[2]), up(p[0]), .035, steel)); },
    tools: () => G([0, 1, 2, 3, 4].map(i => { const ok = i < 2, x = -1.75 + i * .5; return G(M(rbox(.4, .16, .7, .04), ok ? teal : dark, [x, .12, .3]), ok ? M(cyl(.07, .05, .012, 32), pale, [x, .22, .3]) : G(M(rbox(.2, .16, .1, .02), gold, [x, .27, .3]), M(new THREE.TorusGeometry(.065, .018, 10, 24, Math.PI), steel, [x, .35, .3]))); })),
    person: () => G(M(cyl(.52, .12, .04), dark, [-.85, .1, .1]), M(pipe(.52, .43, .05, .012), steel, [-.85, .18, .1]), M(cyl(.38, .16, .07), gold, [-.85, .22, .1])),
    record: () => G([0, 1, 2, 3, 4, 5].map(i => G(M(rbox(.11, .05, .11, .015, 2), teal, [-1.7, .08, -.85 + i * .33]), M(rbox(1.5 - (i * 7 % 5) * .16, .04, .11, .015, 2), pale, [-.78 - (i * 7 % 5) * .08, .075, -.85 + i * .33]))))
  };
  const layers = LAYERS.map((l, i) => {
    const m = mat(0x39464e, { roughness: .5, emissive: 0x000000 }), g = at(G(M(geo, m, [0, 0, 0], [-Math.PI / 2, 0, 0]), bake(things[l.id]!()) ?? null), [0, level(i), 0]);
    g.userData.part = l.id; scene.add(g);
    return { l, g, m, lit: 0, tone: new THREE.Color(0x43ab9d) };
  });
  /* the check can close its slot */
  const shutter = M(rbox(SW + .1, .05, SD + .1, .012, 2), red, [0, 0, 0]); shutter.visible = false; scene.add(shutter);
  const looks = [sheet(THREE, false), sheet(THREE, true)], paper = new THREE.MeshStandardMaterial({ map: looks[0], roughness: .8, side: THREE.DoubleSide }), side = mat(0xe9e6dc, { roughness: .8 });
  const doc = new THREE.Mesh(new THREE.BoxGeometry(.82, .02, 1.1), [side, side, paper, side, side, side]); doc.castShadow = true; doc.visible = false; scene.add(doc);

  /* a flight is a list of legs: where to, how long, and what happens on arrival */
  type Leg = { to: [number, number, number]; time: number; then?: () => void };
  let legs: Leg[] = [], from: [number, number, number] = [0, 0, 0], t = 0, chosen: string | null = null, hot = -1, stopped = false, wasDark: boolean | null = null, shut = 0;
  const [sx, sz] = SLOT, over = (i: number): [number, number, number] => [sx, level(i) + .3, sz];
  const go = (list: Leg[]) => { legs = list; from = [doc.position.x, doc.position.y, doc.position.z]; t = 0; s.touch(); };
  const visit = (i: number, time = .62): Leg => ({ to: over(i), time, then: () => { hot = i; on.phase('moving', i); } });
  const wait = (time: number): Leg => ({ to: [NaN, 0, 0], time });
  s.onTick(dt => {
    let busy = false;
    if (wasDark !== s.dark) {
      wasDark = s.dark; busy = true;
      for (const x of layers) x.m.color.set(s.dark ? 0x3b4850 : 0x8d9ca1);
      dark.color.set(s.dark ? 0x232c32 : 0x47535a); pale.color.set(s.dark ? 0xd3d9d9 : 0xf4f6f6);
    }
    const leg = legs[0];
    if (leg) {
      busy = true; t += dt;
      const k = still ? (t >= leg.time ? 1 : 0) : smooth(t / leg.time), to = Number.isNaN(leg.to[0]) ? from : leg.to;
      doc.position.set(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k);
      if (t >= leg.time) { from = [...to] as typeof from; doc.position.set(...from); t = 0; legs.shift(); leg.then?.(); }
    }
    layers.forEach((x, i) => {
      const goal = i === hot ? 1 : x.l.id === chosen ? .8 : 0, lit = near(x.lit, goal, still ? 9 : dt);
      if (goal) x.tone.set(i === hot && stopped ? 0xd4553f : 0x43ab9d);
      if (lit !== x.lit || goal) { x.m.emissive.copy(x.tone).multiplyScalar(.5 * lit); busy ||= lit !== x.lit; x.lit = lit; }
    });
    const close = near(shut, stopped ? 1 : 0, still ? 9 : dt, 14);
    if (close !== shut) { shut = close; busy = true; }
    shutter.visible = shut > .01; shutter.position.set(sx + (1 - shut) * .9, level(1) + .075, sz); shutter.scale.x = Math.max(.02, shut);
    if (busy) s.touch();
    return busy;
  });
  onPick(s, () => layers.map(x => x.g), o => on.picked(partOf(o)));
  return {
    pin: id => { const i = LAYERS.findIndex(l => l.id === id); return [-W / 2, level(i), D / 2]; },
    select(id) { chosen = id; s.touch(); },
    send(hidden) {
      paper.map = looks[hidden ? 1 : 0]; paper.needsUpdate = true; stopped = false; hot = -1; doc.visible = true; doc.position.set(sx, TOP, sz);
      on.phase('moving', -1);
      const start = [visit(0, .7), wait(.35), visit(1), wait(.55)];
      if (hidden) go([...start, { to: [NaN, 0, 0], time: .05, then: () => { stopped = true; on.phase('blocked', 1); } }, wait(.5), { to: [sx + 1.75, level(1) + .42, sz + .1], time: .7 }]);
      else go([...start, visit(2), wait(.6), visit(3), wait(.45), visit(4), { to: [NaN, 0, 0], time: .2, then: () => on.phase('waiting', 4) }]);
    },
    decide(yes) {
      if (yes) go([{ ...visit(5), then: () => { hot = 5; on.phase('done', 5); } }]);
      else go([{ to: [sx + 1.75, level(4) + .42, sz + .1], time: .7, then: () => { hot = 5; on.phase('refused', 5); } }]);
    }
  };
}
