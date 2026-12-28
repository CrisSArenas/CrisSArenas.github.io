/* Five agents at their desks, around the answer they build together. */
import type { StageApi, StageOptions } from '@/three/stage';
import { G, M, at, cyl, mat, metal, pipe, rbox, turned } from '@/three/parts.js';
import { TEAM, type Job, type Step, type Who } from './team';
import { calm, near, onPick, partOf, smooth, type Handle, type Point } from './motion';

export const TEAM_STAGE: StageOptions = { eye: [-2.2, 6.3, 11.2], look: [0, .66, -.6], fov: 27, width: 9.3, floor: 6.4, floorY: -.16, span: 7, polar: [.7, 1.4], key: [-4, 9, 7] };
export interface TeamHandle extends Handle { start(job: Job): void; skip(): void; decide(yes: boolean): void }
const PLACE: Record<Who, [number, number]> = { reader: [-3.3, .75], analyst: [-2.35, -1.75], lead: [0, -2.75], tester: [2.35, -1.75], checker: [3.3, .75] };
const MAKERS: Who[] = ['reader', 'analyst', 'tester'], MID: Point = [0, 0, .95], SLAB = .27, FIRST = .5;
/* seconds: at work, and the whole step, long enough to read it */
const WORK = 1.7, STEP = 4.1;

export function setupTeam(s: StageApi, on: { picked(id: string | null): void; step(i: number): void; /* the work of this step has just left the desk */ sent(): void; ready(): void }): TeamHandle {
  const { THREE, scene, controls } = s, still = calm();
  controls.minAzimuthAngle = -.75; controls.maxAzimuthAngle = .75;
  const shell = mat(0xe8edef, { roughness: .36 }), dark = mat(0x161c21, { roughness: .16, clearcoat: 1 }), gold = mat(0xc8a66b, { roughness: .4 }), steel = metal(0xa9b1b7, .36), wood = mat(0x2b353c, { roughness: .55 }), deck = mat(0x182027, { roughness: .7 }), pale = mat(0xdfe5e5, { roughness: .6 }), teal = mat(0x43ab9d, { roughness: .45 });
  const light = (o = 0) => new THREE.MeshBasicMaterial({ color: 0x4fc1b0, transparent: true, opacity: o, depthWrite: false });
  scene.add(M(cyl(4.5, .16, .05, 128), deck, [0, -.08, -.55]), M(pipe(4.36, 4.31, .012, .003, 128), new THREE.MeshBasicMaterial({ color: 0x2f7f75 }), [0, .006, -.55]));

  /* ---- what each agent works with, on its desk */
  const props: Record<Who, () => { g: any; run(a: number, t: number): void }> = {
    reader: () => { const page = M(rbox(.36, .02, .48, .008, 2), pale, [.18, .1, 0]), g = G([0, 1, 2, 3].map(i => M(rbox(.38, .035, .5, .008, 2), i % 2 ? pale : gold, [-.3, .03 + i * .04, 0], [0, .1 * (i % 3 - 1), 0])), page); return { g, run(a, t) { page.position.y = .04 + .3 * a * (.6 + .4 * Math.sin(t * 2.4)); page.rotation.set(.75 * a, .35 * a * Math.sin(t * 1.3), 0); } }; },
    analyst: () => { const bars = [0, 1, 2, 3, 4].map(i => M(rbox(.14, 1, .14, .02, 2), i === 3 ? gold : teal, [-.42 + i * .21, 0, 0])), g = G(bars); const run = (a: number, t: number) => bars.forEach((b, i) => { const h = .16 + .09 * i + a * .2 * (1 + Math.sin(t * 3.1 + i * 1.9)); b.scale.y = h; b.position.y = h / 2; }); return { g, run }; },
    lead: () => { const g = G(M(rbox(1.02, .05, .16, .02), steel, [0, .03, 0]), [0, 1, 2].map(i => M(rbox(.27, .34, .04, .02), mat(0xdfe5e5, { roughness: .5, emissive: 0x000000 }), [-.33 + i * .33, .22, 0], [-.22, 0, 0]))); return { g, run(a, t) { g.children.slice(1).forEach((c: any, i: number) => { c.position.y = .22 + .08 * a * Math.max(0, Math.sin(t * 3 - i * .9)); }); } }; },
    tester: () => { const needle = at(G(M(rbox(.03, .3, .03, .01, 2), gold, [0, .14, 0])), [0, .1, .05]), g = G(M(new THREE.TorusGeometry(.36, .045, 14, 40, Math.PI), steel, [0, .08, 0]), M(rbox(.86, .08, .2, .03), steel, [0, .04, 0]), needle, M(cyl(.05, .06, .015, 24), gold, [0, .1, .06], [Math.PI / 2, 0, 0])); return { g, run(a, t) { needle.rotation.z = 1.05 - (1.05 + .85 * Math.sin(t * 2.2) + .2 * Math.sin(t * 7)) * a; } }; },
    checker: () => { const glass = at(G(M(new THREE.TorusGeometry(.23, .035, 14, 48), gold), M(new THREE.CircleGeometry(.215, 40), new THREE.MeshPhysicalMaterial({ color: 0x9fe0d6, transparent: true, opacity: .32, roughness: .05, side: THREE.DoubleSide })), M(cyl(.032, .3, .01, 20), dark, [0, -.38, 0])), [0, .56, 0]), g = G(glass, M(rbox(.4, .03, .3, .01, 2), pale, [0, .02, 0])); return { g, run(a, t) { glass.position.x = .32 * a * Math.sin(t * 2.1); glass.rotation.z = -.35 - .25 * a * Math.sin(t * 2.1); } }; }
  };

  /* ---- one agent: a body that floats, a face, two hands, a desk and a ring of light on the floor */
  const bots = TEAM.map((a, i) => {
    const [x, z] = PLACE[a.id], yaw = Math.atan2(-x, 3.6 - z), eyes = new THREE.MeshBasicMaterial({ color: 0x7fe6d6 }), ring = light(.12), beam = light(.1);
    const head = at(G(M(rbox(.84, .62, .66, .27, 8), shell), M(rbox(.66, .38, .2, .1, 6), dark, [0, 0, .25]), [-1, 1].map(k => { const e = M(new THREE.CapsuleGeometry(.04, .075, 6, 14), eyes, [k * .135, .01, .352]); e.castShadow = false; return e; }), a.id === 'lead' ? M(new THREE.TorusGeometry(.2, .03, 12, 40), gold, [0, .36, 0], [Math.PI / 2, 0, 0]) : null), [0, 1.52, 0]);
    const body = G(M(turned([[0, 0], [.16, 0, .05], [.36, .22, .14], [.38, .52, .14], [.24, .78, .08], [0, .8]], 56), shell, [0, .36, 0]), M(pipe(.262, .2, .05, .01, 48), a.id === 'lead' ? gold : teal, [0, 1.13, 0]), M(pipe(.384, .3, .035, .006, 56), dark, [0, .74, 0]), head);
    const hands = [-1, 1].map(k => M(new THREE.SphereGeometry(.115, 24, 18), shell, [k * .5, .86, .42])), prop = props[a.id]();
    prop.g.position.set(0, .66, .92);
    const g = at(G(body, hands, M(rbox(1.42, .07, .62, .03), wood, [0, .62, .92]), M(rbox(.12, .56, .34, .03), wood, [0, .3, .92]), M(rbox(.7, .05, .5, .02), wood, [0, .025, .92]), prop.g), [x, 0, z], [0, yaw, 0]);
    const spot = new THREE.Mesh(new THREE.RingGeometry(.5, .62, 56), ring); spot.rotation.x = -Math.PI / 2; spot.position.set(x, .012, z);
    /* the way from this desk to the middle, drawn on the floor */
    const d = new THREE.Vector3(MID[0] - x, 0, MID[2] - z), n = d.length(), from = 1.3, len = Math.max(.1, n - from - 1.12), path = new THREE.Mesh(new THREE.PlaneGeometry(.05, len), beam); d.normalize();
    path.rotation.set(-Math.PI / 2, 0, Math.atan2(d.x, d.z)); path.position.set(x + d.x * (from + len / 2), .014, z + d.z * (from + len / 2));
    g.userData.part = a.id; scene.add(g, spot, path);
    return { a, g, body, head, hands, prop, ring, beam, eyes, yaw, x, z, on: 0, turn: 0, seed: i * 1.7 };
  });
  const bot = (w: Who) => bots.find(b => b.a.id === w)!, desk = (w: Who): Point => { const b = bot(w); return [b.x + Math.sin(b.yaw) * .92, 1.05, b.z + Math.cos(b.yaw) * .92]; };

  /* ---- the answer: one slab for each part, on a round table */
  const table = G(M(cyl(1.12, .34, .06, 96), wood, [0, .17, 0]), M(pipe(1.02, .96, .02, .004, 96), gold, [0, .345, 0])); table.position.set(...MID); table.userData.part = 'answer'; scene.add(table);
  const wave = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 96), light(0)); wave.rotation.x = -Math.PI / 2; wave.position.set(MID[0], .03, MID[2]); scene.add(wave);
  const TONE = { new: 0xd9dfdf, good: 0x43ab9d, bad: 0xb8301f, off: 0x6d787e };
  const parts = MAKERS.map(who => {
    const m = mat(TONE.new, { roughness: .42, emissive: 0x000000 }), mesh = M(rbox(1.24, .22, 1.24, .06), m); mesh.visible = false; mesh.userData.part = 'answer'; scene.add(mesh);
    return { who, m, mesh, tone: new THREE.Color(TONE.new), from: [0, 0, 0] as Point, k: 1, home: false, small: 1, there: false };
  });
  const stack: Who[] = [], part = (w: Who) => parts.find(p => p.who === w)!, seat = (w: Who): Point => [MID[0], FIRST + stack.indexOf(w) * SLAB, MID[2]];
  /* the three questions the lead hands out */
  const notes = MAKERS.map(who => { const n = M(rbox(.28, .28, .28, .06), gold); n.visible = false; scene.add(n); return { who, n, k: 1 }; });

  let job: Job | null = null, i = -1, t = 0, sent = false, clock = 0, chosen: string | null = null, happy = 0, ripple = 1, spin = 0, wasDark: boolean | null = null, over = false;
  const show = (w: Who, tone: number) => part(w).tone.set(tone);
  const put = (w: Who) => { const p = part(w); p.from = desk(w); p.k = 0; p.home = false; p.small = .35; p.there = true; p.mesh.visible = true; p.m.color.set(TONE.new); show(w, TONE.new); stack.push(w); };
  const back = (w: Who) => { const p = part(w); p.from = seat(w); p.k = 0; p.home = true; show(w, TONE.bad); stack.splice(stack.indexOf(w), 1); };
  const act = (x: Step) => { if (x.does === 'split') for (const n of notes) { n.k = 0; n.n.visible = true; } else if (x.does === 'add') put(x.who); else if (x.does === 'reject') x.back!.forEach(back); else for (const w of MAKERS) show(w, TONE.good); };
  const clear = () => { stack.length = 0; for (const p of parts) { p.mesh.visible = false; p.there = false; p.k = 1; } for (const n of notes) { n.k = 1; n.n.visible = false; } happy = 0; ripple = 1; over = false; };
  const goTo = (n: number) => { i = n; t = 0; sent = false; if (job && i < job.steps.length) on.step(i); else { over = true; on.ready(); } };

  const c = new THREE.Color();
  s.onTick(dt => {
    clock += dt;
    if (wasDark !== s.dark) { wasDark = s.dark; deck.color.set(s.dark ? 0x182027 : 0xcfd7d7); wood.color.set(s.dark ? 0x2b353c : 0x7e8b91); }
    const step = job && !over ? job.steps[i] : undefined;
    if (step) { t += dt; if (!sent && t > WORK) { sent = true; act(step); on.sent(); } if (t > STEP) goTo(i + 1); }
    happy = Math.max(0, happy - dt * .55);
    const busy = step?.who ?? null, eye: Who | null = busy ?? (chosen && chosen !== 'answer' ? chosen as Who : null);
    for (const b of bots) {
      const here = b.a.id === busy, a = b.on = near(b.on, here && t < WORK + .5 ? 1 : 0, dt, 6), lit = Math.max(a, b.a.id === chosen ? .8 : 0), q = clock + b.seed, bob = still ? 0 : .025 * Math.sin(q * 1.6), hop = still ? 0 : .22 * Math.abs(Math.sin(clock * 7 + b.seed)) * Math.min(1, happy * 1.6);
      b.body.position.y = bob + hop;
      b.hands.forEach((h: any, k: number) => { h.position.y = .86 + bob * .6 + hop * 1.4 + (still ? 0 : a * .09 * Math.sin(q * 9 + k * Math.PI)); h.position.z = .42 + a * .16; h.position.x = (k ? 1 : -1) * (.5 - .14 * a); });
      /* everybody looks at the one who is working, and that one looks at its desk */
      const o = eye && eye !== b.a.id ? bot(eye) : null; let turn = o ? Math.atan2(o.x - b.x, o.z - b.z) - b.yaw : 0; turn = Math.max(-.75, Math.min(.75, Math.atan2(Math.sin(turn), Math.cos(turn))));
      b.turn = near(b.turn, turn, dt, 5);
      const no = here && step!.does === 'reject' && t > WORK * .7 && !still ? .32 * Math.sin(t * 8) * Math.max(0, 1 - (t - WORK * .7) / 1.5) : 0;
      b.head.rotation.set(.24 * a + (still ? 0 : a * .06 * Math.sin(q * 3)), b.turn + no, 0);
      b.prop.run(still ? 0 : a, q); b.ring.opacity = .12 + .75 * lit; b.beam.opacity = .1 + .7 * (here ? 1 : 0) * a; b.eyes.color.set(0x7fe6d6).lerp(c.set(0xffffff), .5 * lit);
    }
    /* the tiles on the lead's desk turn teal when their part is on the table */
    MAKERS.forEach((w, k) => { const m = bot('lead').prop.g.children[k + 1].material; m.color.lerp(c.set(stack.includes(w) ? 0x43ab9d : s.dark ? 0xaab4b6 : 0xf2f5f5), Math.min(1, dt * 6)); });
    for (const p of parts) {
      if (!p.there) continue;
      p.k = Math.min(1, p.k + dt / (still ? .01 : .95));
      const to = p.home ? desk(p.who) : seat(p.who), e = smooth(p.k), arc = 1.15 * Math.sin(Math.PI * e);
      /* settle when a part below has been taken away */
      const y = p.k < 1 ? p.from[1] + (to[1] - p.from[1]) * e + arc : near(p.mesh.position.y, to[1], dt, 8);
      p.mesh.position.set(p.from[0] + (to[0] - p.from[0]) * e, y, p.from[2] + (to[2] - p.from[2]) * e);
      p.small = p.home ? 1 - .72 * e : .28 + .72 * e; p.mesh.scale.setScalar(p.small);
      p.mesh.rotation.y = (p.home ? 1 - e : e) * Math.PI + (over && !p.home ? spin : 0);
      if (p.home && p.k === 1) { p.there = false; p.mesh.visible = false; }
      p.m.color.lerp(p.tone, Math.min(1, dt * 7)); p.m.emissive.copy(p.m.color).multiplyScalar(over ? .07 + .05 * Math.sin(clock * 2.4) : p.home ? .4 : .05);
    }
    for (const n of notes) { if (n.k >= 1) continue; n.k = Math.min(1, n.k + dt / (still ? .01 : 1.1)); const a = desk('lead'), b = desk(n.who), e = smooth(n.k); n.n.position.set(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e + 1.1 * Math.sin(Math.PI * e), a[2] + (b[2] - a[2]) * e); n.n.rotation.set(e * 4, e * 5, 0); n.n.scale.setScalar(n.k > .9 ? (1 - n.k) * 10 : 1); if (n.k === 1) n.n.visible = false; }
    if (over && !still) spin += dt * .35; else if (!over) spin = 0;
    if (ripple < 1) { ripple = Math.min(1, ripple + dt / 1.5); wave.scale.setScalar(1.1 + 4.2 * smooth(ripple)); wave.material.opacity = .8 * (1 - ripple); }
    s.touch();
    return !still || !!step || parts.some(p => p.k < 1);
  });
  onPick(s, () => [...bots.map(b => b.g), table, ...parts.map(p => p.mesh)], o => on.picked(partOf(o)));
  return {
    pin(id) { if (id === 'answer') return [MID[0], -.05, MID[2] + 1.35]; const b = bot(id as Who); return [b.x, 2.22, b.z]; },
    select(id) { chosen = id; s.touch(); },
    start(j) { clear(); job = j; goTo(0); s.touch(); },
    skip() { if (!job || over) return; clear(); for (const w of MAKERS) { put(w); const p = part(w); p.k = .999; p.m.color.set(TONE.good); show(w, TONE.good); p.mesh.position.set(...seat(w)); } goTo(job.steps.length); s.touch(); },
    decide(yes) { for (const w of MAKERS) show(w, yes ? TONE.good : TONE.off); if (yes) { happy = 1; ripple = 0; } s.touch(); }
  };
}
